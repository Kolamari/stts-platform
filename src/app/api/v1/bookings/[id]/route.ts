import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { bookingPassengers, bookings, payments, routes, stations, tickets, trips } from "@/db/schema";
import { data, run } from "@/lib/api";
import { HttpError, requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  return run(async () => {
    const { id } = await context.params;
    const user = await requireUser(["PASSENGER", "ADMIN"]);
    const rows = await db.select({ booking: bookings, trip: trips, route: routes, origin: stations }).from(bookings)
      .innerJoin(trips, eq(trips.id, bookings.tripId)).innerJoin(routes, eq(routes.id, trips.routeId)).innerJoin(stations, eq(stations.id, bookings.originStationId))
      .where(eq(bookings.id, id)).limit(1);
    const row = rows[0];
    if (!row) throw new HttpError(404, "BOOKING_NOT_FOUND", "Booking not found.");
    if (user.role === "PASSENGER" && row.booking.passengerId !== user.id) throw new HttpError(403, "FORBIDDEN", "You can only view your own bookings.");
    const [travellers, paymentRows, ticketRows] = await Promise.all([
      db.select().from(bookingPassengers).where(eq(bookingPassengers.bookingId, id)),
      db.select().from(payments).where(eq(payments.bookingId, id)),
      db.select().from(tickets).where(eq(tickets.bookingId, id)),
    ]);
    return data({ booking: row.booking, trip: row.trip, route: row.route, travellers, payments: paymentRows.map(({ gatewayResponse: _gatewayResponse, accessCode: _accessCode, ...payment }) => payment), tickets: ticketRows.map(({ qrNonce: _qrNonce, qrTokenHash: _qrTokenHash, ...ticket }) => ticket) });
  });
}
