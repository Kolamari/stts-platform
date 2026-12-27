import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export type ReportFilters = { from: string; to: string; category?: "BUS" | "TRAIN" };

const paidCte = (filters: ReportFilters, category: string | null) => sql`with paid as (
  select p.id,p.amount,p.paid_at,b.id as booking_id,b.passenger_id,tt.code as category,tt.name as transport_name,r.id as route_id,r.name as route_name
  from payments p join bookings b on b.id=p.booking_id join trips tr on tr.id=b.trip_id join routes r on r.id=tr.route_id join transport_types tt on tt.id=r.transport_type_id
  where p.status='SUCCESS' and b.status='CONFIRMED' and p.paid_at >= ${filters.from}::date and p.paid_at < (${filters.to}::date + interval '1 day') and (${category}::text is null or tt.code=${category})
), ticket_counts as (select booking_id,count(*)::int as tickets from tickets group by booking_id) `;

export async function getReportData(filters: ReportFilters) {
  const category = filters.category ?? null;
  const cte = paidCte(filters, category);
  const [summary, daily, transport, routePerformance, paymentOutcomes, validationOutcomes, recentPayments, passengers] = await Promise.all([
    db.execute(sql`${cte}select coalesce(sum(p.amount),0)::float8 as revenue,count(distinct p.booking_id)::int as bookings,coalesce(sum(tc.tickets),0)::int as tickets from paid p left join ticket_counts tc on tc.booking_id=p.booking_id`),
    db.execute(sql`select to_char(p.paid_at,'YYYY-MM-DD') as day, tt.code as category, sum(p.amount)::float8 as revenue, count(distinct b.id)::int as bookings
      from payments p join bookings b on b.id=p.booking_id join trips tr on tr.id=b.trip_id join routes r on r.id=tr.route_id join transport_types tt on tt.id=r.transport_type_id
      where p.status='SUCCESS' and b.status='CONFIRMED' and p.paid_at >= ${filters.from}::date and p.paid_at < (${filters.to}::date + interval '1 day') and (${category}::text is null or tt.code=${category}) group by 1,2 order by 1`),
    db.execute(sql`${cte}select p.category,p.transport_name as name,coalesce(sum(p.amount),0)::float8 as revenue,coalesce(sum(tc.tickets),0)::int as tickets,count(distinct p.passenger_id)::int as passengers from paid p left join ticket_counts tc on tc.booking_id=p.booking_id group by p.category,p.transport_name order by revenue desc`),
    db.execute(sql`${cte}select p.route_id as id,p.route_name as name,p.category,coalesce(sum(p.amount),0)::float8 as revenue,coalesce(sum(tc.tickets),0)::int as tickets,count(distinct p.booking_id)::int as bookings from paid p left join ticket_counts tc on tc.booking_id=p.booking_id group by p.route_id,p.route_name,p.category order by revenue desc limit 12`),
    db.execute(sql`select p.status, count(*)::int as count, coalesce(sum(p.amount),0)::float8 as amount from payments p join bookings b on b.id=p.booking_id join trips tr on tr.id=b.trip_id join routes r on r.id=tr.route_id join transport_types tt on tt.id=r.transport_type_id
      where p.created_at >= ${filters.from}::date and p.created_at < (${filters.to}::date + interval '1 day') and (${category}::text is null or tt.code=${category}) group by p.status order by count desc`),
    db.execute(sql`select v.result, count(*)::int as count from ticket_validations v left join tickets t on t.id=v.ticket_id left join trips tr on tr.id=t.trip_id left join routes r on r.id=tr.route_id left join transport_types tt on tt.id=r.transport_type_id
      where v.scanned_at >= ${filters.from}::date and v.scanned_at < (${filters.to}::date + interval '1 day') and (${category}::text is null or tt.code=${category}) group by v.result order by count desc`),
    db.execute(sql`select p.reference,p.amount::float8,p.currency,p.status,p.channel,p.paid_at,b.reference as booking_reference,u.first_name,u.last_name,tt.code as category
      from payments p join bookings b on b.id=p.booking_id join users u on u.id=b.passenger_id join trips tr on tr.id=b.trip_id join routes r on r.id=tr.route_id join transport_types tt on tt.id=r.transport_type_id
      where p.created_at >= ${filters.from}::date and p.created_at < (${filters.to}::date + interval '1 day') and (${category}::text is null or tt.code=${category}) order by p.created_at desc limit 15`),
    db.execute(sql`select count(*)::int as total, count(*) filter (where created_at >= ${filters.from}::date and created_at < (${filters.to}::date + interval '1 day'))::int as new_passengers from users where role='PASSENGER'`),
  ]);
  const totals = { revenue: Number(summary.rows[0]?.revenue ?? 0), bookings: Number(summary.rows[0]?.bookings ?? 0), tickets: Number(summary.rows[0]?.tickets ?? 0) };
  const successful = paymentOutcomes.rows.find((row) => row.status === "SUCCESS");
  const paymentCount = paymentOutcomes.rows.reduce((sum, row) => sum + Number(row.count), 0);
  return {
    filters,
    summary: { ...totals, passengers: Number(passengers.rows[0]?.total ?? 0), newPassengers: Number(passengers.rows[0]?.new_passengers ?? 0), paymentSuccessRate: paymentCount ? Math.round((Number(successful?.count ?? 0) / paymentCount) * 1000) / 10 : 0 },
    daily: daily.rows, transport: transport.rows, routes: routePerformance.rows, payments: paymentOutcomes.rows, validations: validationOutcomes.rows, recentPayments: recentPayments.rows, generatedAt: new Date(),
  };
}

export type ReportData = Awaited<ReturnType<typeof getReportData>>;
