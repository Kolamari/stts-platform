import { and, desc, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { bookings, routes, stations, ticketValidations, tickets, trips, users } from "@/db/schema";
import { audit, body, data, run } from "@/lib/api";
import { HttpError, requireUser } from "@/lib/auth";
import { hashQrToken, normalizeScannedToken } from "@/lib/ticket";
import { evaluateTicket } from "@/lib/rules";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ action: string }> };
type Verdict = "VALID" | "INVALID" | "ALREADY_USED" | "EXPIRED" | "UNPAID" | "CANCELLED" | "REFUNDED";

export async function POST(request: Request, context: Context) {
  const { action } = await context.params;
  return run(async () => {
    if (action !== "scan") throw new HttpError(404, "UNKNOWN_ACTION", "Validation action not found.");
    const inspector = await requireUser(["INSPECTOR", "ADMIN"]);
    const input = await body(request, z.object({ token: z.string().min(10).max(2500), location: z.string().trim().max(120).optional() }));
    const token = normalizeScannedToken(input.token);
    const tokenHash = hashQrToken(token);
    const outcome = await db.transaction(async (tx) => {
      const found = await tx.select().from(tickets).where(eq(tickets.qrTokenHash, tokenHash)).for("update").limit(1);
      const ticket = found[0];
      let result: Verdict = "INVALID";
      let reason = "No authentic STTS ticket matches this QR token.";
      if (ticket) {
        const bookingRows = await tx.select().from(bookings).where(eq(bookings.id, ticket.bookingId));
        const booking = bookingRows[0];
        const prior = await tx.select({ id: ticketValidations.id }).from(ticketValidations).where(and(eq(ticketValidations.ticketId, ticket.id), eq(ticketValidations.result, "VALID"))).limit(1);
        const decision = evaluateTicket({ status: ticket.status, paymentStatus: booking?.paymentStatus ?? "UNPAID", bookingStatus: booking?.status ?? "CANCELLED", usedAt: ticket.usedAt, validUntil: ticket.validUntil, departureAt: ticket.departureAt, hasSuccessfulValidation: prior.length > 0 });
        result = decision.result;
        reason = decision.reason;
        if (result === "EXPIRED" && ticket.status !== "EXPIRED") await tx.update(tickets).set({ status: "EXPIRED", updatedAt: new Date() }).where(eq(tickets.id, ticket.id));
        if (result === "VALID") {
          const updated = await tx.update(tickets).set({ status: "USED", usedAt: new Date(), updatedAt: new Date() }).where(and(eq(tickets.id, ticket.id), eq(tickets.status, "ACTIVE"), sql`${tickets.usedAt} is null`)).returning();
          if (!updated.length) { result = "ALREADY_USED"; reason = "This ticket was validated by another inspection request."; }
        }
      }
      const log = await tx.insert(ticketValidations).values({ ticketId: ticket?.id ?? null, inspectorId: inspector.id, result, reason, location: input.location || null }).returning();
      return { result, reason, log: log[0], ticket };
    });
    let journey = null;
    if (outcome.ticket) {
      const rows = await db.select({ trip: trips, route: routes, booking: bookings, origin: stations, owner: users }).from(trips)
        .innerJoin(routes, eq(routes.id, trips.routeId)).innerJoin(bookings, eq(bookings.id, outcome.ticket.bookingId)).innerJoin(stations, eq(stations.id, bookings.originStationId)).innerJoin(users, eq(users.id, bookings.passengerId)).where(eq(trips.id, outcome.ticket.tripId)).limit(1);
      if (rows[0]) journey = { ticketReference: outcome.ticket.reference, passengerName: outcome.ticket.passengerName, accountName: `${rows[0].owner.firstName} ${rows[0].owner.lastName}`, bookingReference: rows[0].booking.reference, route: rows[0].route.name, origin: rows[0].origin.name, travelDate: rows[0].trip.travelDate, departureAt: rows[0].trip.departureAt, fare: outcome.ticket.fare };
    }
    await audit(inspector.id, "SCAN_TICKET", "TICKET_VALIDATION", outcome.log.id, { result: outcome.result, ticketId: outcome.ticket?.id ?? null }, request);
    return data({ result: outcome.result, reason: outcome.reason, scannedAt: outcome.log.scannedAt, journey });
  });
}

export async function GET(request: Request, context: Context) {
  const { action } = await context.params;
  return run(async () => {
    const user = await requireUser(["INSPECTOR", "ADMIN", "MANAGEMENT"]);
    if (action === "history") {
      if (user.role === "MANAGEMENT") throw new HttpError(403, "FORBIDDEN", "Management access is limited to aggregated validation statistics.");
      const rows = await db.select({ validation: ticketValidations, ticket: tickets, inspector: users }).from(ticketValidations)
        .leftJoin(tickets, eq(tickets.id, ticketValidations.ticketId)).innerJoin(users, eq(users.id, ticketValidations.inspectorId))
        .where(user.role === "INSPECTOR" ? eq(ticketValidations.inspectorId, user.id) : undefined).orderBy(desc(ticketValidations.scannedAt)).limit(200);
      return data({ history: rows.map(({ validation, ticket, inspector }) => ({ ...validation, ticketReference: ticket?.reference ?? "Unmatched token", passengerName: ticket?.passengerName ?? null, inspectorName: `${inspector.firstName} ${inspector.lastName}` })) });
    }
    if (action === "statistics") {
      const start = new Date(); start.setHours(0, 0, 0, 0);
      const condition = user.role === "INSPECTOR" ? eq(ticketValidations.inspectorId, user.id) : undefined;
      const rows = await db.select({ result: ticketValidations.result, count: sql<number>`count(*)::int`, today: sql<number>`count(*) filter (where ${ticketValidations.scannedAt} >= ${start})::int` }).from(ticketValidations).where(condition).groupBy(ticketValidations.result);
      return data({ statistics: rows, total: rows.reduce((sum, row) => sum + row.count, 0), today: rows.reduce((sum, row) => sum + row.today, 0) });
    }
    throw new HttpError(404, "UNKNOWN_ACTION", "Validation action not found.");
  });
}
