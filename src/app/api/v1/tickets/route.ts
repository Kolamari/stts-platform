import { and, desc, eq, gt } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { bookings, routes, stations, tickets, trips, users } from "@/db/schema";
import { data, run } from "@/lib/api";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return run(async () => {
    const user = await requireUser(["PASSENGER", "ADMIN"]);
    const query = new URL(request.url).searchParams;
    const origin = alias(stations, "ticket_origin");
    const destination = alias(stations, "ticket_destination");
    const conditions = [];
    if (user.role === "PASSENGER") conditions.push(eq(bookings.passengerId, user.id));
    if (query.get("upcoming") === "true") conditions.push(gt(trips.departureAt, new Date()), eq(tickets.status, "ACTIVE"));
    if (query.get("history") === "true") conditions.push(eq(tickets.status, "USED"));
    const rows = await db.select({ ticket: tickets, booking: bookings, trip: trips, route: routes, origin, destination, passenger: users }).from(tickets)
      .innerJoin(bookings, eq(bookings.id, tickets.bookingId)).innerJoin(trips, eq(trips.id, tickets.tripId)).innerJoin(routes, eq(routes.id, trips.routeId))
      .innerJoin(origin, eq(origin.id, bookings.originStationId)).innerJoin(destination, eq(destination.id, bookings.destinationStationId)).innerJoin(users, eq(users.id, bookings.passengerId))
      .where(conditions.length ? and(...conditions) : undefined).orderBy(desc(tickets.createdAt)).limit(250);
    return data({ tickets: rows.map(({ ticket, booking, trip, route, origin: from, destination: to, passenger }) => {
      const { qrNonce: _qrNonce, qrTokenHash: _qrTokenHash, ...safeTicket } = ticket;
      return { ...safeTicket, bookingReference: booking.reference, passengerAccount: `${passenger.firstName} ${passenger.lastName}`, origin: from.name, destination: to.name, route: route.name, travelDate: trip.travelDate, tripDepartureAt: trip.departureAt };
    }) });
  });
}
