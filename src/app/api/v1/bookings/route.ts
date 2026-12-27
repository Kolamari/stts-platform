import { alias } from "drizzle-orm/pg-core";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { bookingPassengers, bookings, payments, routes, tickets, trips, users, vehicles } from "@/db/schema";
import { stations } from "@/db/schema";
import { audit, body, data, money, run } from "@/lib/api";
import { HttpError, requireUser } from "@/lib/auth";
import { getJourney, releaseExpiredReservations } from "@/lib/journey";
import { reference } from "@/lib/ticket";
import { fareTotal, seatAvailability } from "@/lib/rules";
import { numericSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  return run(async () => {
    const user = await requireUser(["PASSENGER", "ADMIN"]);
    await releaseExpiredReservations();
    const origin = alias(stations, "origin_station");
    const destination = alias(stations, "destination_station");
    const condition = user.role === "PASSENGER" ? eq(bookings.passengerId, user.id) : undefined;
    const rows = await db.select({ booking: bookings, trip: trips, route: routes, origin, destination, passenger: users }).from(bookings)
      .innerJoin(trips, eq(trips.id, bookings.tripId)).innerJoin(routes, eq(routes.id, trips.routeId))
      .innerJoin(origin, eq(origin.id, bookings.originStationId)).innerJoin(destination, eq(destination.id, bookings.destinationStationId))
      .innerJoin(users, eq(users.id, bookings.passengerId)).where(condition).orderBy(desc(bookings.createdAt)).limit(200);
    return data({ bookings: rows.map((row) => ({ ...row.booking, trip: row.trip, route: row.route.name, origin: row.origin.name, destination: row.destination.name, passengerName: `${row.passenger.firstName} ${row.passenger.lastName}` })) });
  });
}

export async function POST(request: Request) {
  return run(async () => {
    const user = await requireUser(["PASSENGER"]);
    const input = await body(request, z.object({
      tripId: z.string().uuid(), originId: z.string().uuid(), destinationId: z.string().uuid(),
      travellers: z.array(z.object({ fullName: z.string().trim().min(3).max(100) })).min(1).max(10),
    }));
    await releaseExpiredReservations();
    const journey = await getJourney(input.tripId, input.originId, input.destinationId);
    const quantity = input.travellers.length;
    const total = fareTotal(journey.fare, quantity);
    const reservationMinutes = await numericSetting("reservation_minutes", 15, 5, 60);
    const created = await db.transaction(async (tx) => {
      const tripRows = await tx.select().from(trips).where(eq(trips.id, input.tripId)).for("update");
      const trip = tripRows[0];
      if (!trip || !["SCHEDULED", "BOARDING"].includes(trip.status)) throw new HttpError(409, "TRIP_UNAVAILABLE", "This trip cannot accept bookings.");
      const vehicleRows = await tx.select().from(vehicles).where(eq(vehicles.id, trip.vehicleId));
      const vehicle = vehicleRows[0];
      if (!vehicle || vehicle.status !== "ACTIVE") throw new HttpError(409, "VEHICLE_UNAVAILABLE", "The assigned vehicle is unavailable.");
      const available = seatAvailability(vehicle.capacity, trip.soldSeats, trip.reservedSeats);
      if (quantity > available) throw new HttpError(409, "INSUFFICIENT_CAPACITY", `Only ${Math.max(0, available)} seat(s) remain on this journey.`);
      const bookingRows = await tx.insert(bookings).values({
        reference: reference("BK"), passengerId: user.id, tripId: trip.id, originStationId: input.originId, destinationStationId: input.destinationId,
        quantity, totalAmount: total.toFixed(2), status: "PENDING", paymentStatus: "UNPAID", expiresAt: new Date(Date.now() + reservationMinutes * 60_000),
      }).returning();
      const booking = bookingRows[0];
      await tx.update(trips).set({ reservedSeats: sql`${trips.reservedSeats} + ${quantity}`, updatedAt: new Date() }).where(eq(trips.id, trip.id));
      await tx.insert(bookingPassengers).values(input.travellers.map((traveller, index) => ({ bookingId: booking.id, fullName: traveller.fullName, seatLabel: `R${trip.reservedSeats + index + 1}` })));
      return booking;
    });
    await audit(user.id, "CREATE_BOOKING", "BOOKING", created.id, { tripId: input.tripId, quantity, total }, request);
    return data({ booking: created, fare: { unit: journey.fare, total, currency: "NGN" }, reservationMinutes }, 201);
  });
}
