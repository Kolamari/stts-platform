import { eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { bookings, payments, routes, stations, tickets, trips, users } from "@/db/schema";
import { data, run } from "@/lib/api";
import { HttpError, requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  return run(async () => {
    const { id } = await context.params;
    const user = await requireUser(["PASSENGER", "ADMIN"]);
    const origin = alias(stations, "detail_origin");
    const destination = alias(stations, "detail_destination");
    const rows = await db.select({ ticket: tickets, booking: bookings, trip: trips, route: routes, origin, destination, owner: users }).from(tickets)
      .innerJoin(bookings, eq(bookings.id, tickets.bookingId)).innerJoin(trips, eq(trips.id, tickets.tripId)).innerJoin(routes, eq(routes.id, trips.routeId))
      .innerJoin(origin, eq(origin.id, bookings.originStationId)).innerJoin(destination, eq(destination.id, bookings.destinationStationId)).innerJoin(users, eq(users.id, bookings.passengerId)).where(eq(tickets.id, id)).limit(1);
    const row = rows[0];
    if (!row) throw new HttpError(404, "TICKET_NOT_FOUND", "Ticket not found.");
    if (user.role === "PASSENGER" && row.booking.passengerId !== user.id) throw new HttpError(403, "FORBIDDEN", "You can only view your own tickets.");
    const paymentRows = await db.select().from(payments).where(eq(payments.bookingId, row.booking.id));
    const { qrNonce: _qrNonce, qrTokenHash: _qrTokenHash, ...safeTicket } = row.ticket;
    return data({ ticket: safeTicket, booking: row.booking, trip: row.trip, route: row.route, origin: row.origin, destination: row.destination, paymentStatus: row.booking.paymentStatus, paymentReference: paymentRows.find((payment) => payment.status === "SUCCESS")?.reference ?? null });
  });
}
