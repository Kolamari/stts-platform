import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { bookings, payments, routes, trips } from "@/db/schema";
import { data, run } from "@/lib/api";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export async function GET() {
  return run(async () => {
    const user = await requireUser(["PASSENGER", "ADMIN"]);
    const rows = await db.select({ payment: payments, booking: bookings, route: routes }).from(payments).innerJoin(bookings, eq(bookings.id, payments.bookingId)).innerJoin(trips, eq(trips.id, bookings.tripId)).innerJoin(routes, eq(routes.id, trips.routeId)).where(user.role === "PASSENGER" ? eq(bookings.passengerId, user.id) : undefined).orderBy(desc(payments.createdAt)).limit(200);
    return data({ payments: rows.map(({ payment, booking, route }) => ({ id: payment.id, bookingId: payment.bookingId, reference: payment.reference, amount: payment.amount, currency: payment.currency, status: payment.status, gateway: payment.gateway, channel: payment.channel, paidAt: payment.paidAt, createdAt: payment.createdAt, bookingReference: booking.reference, route: route.name })) });
  });
}
