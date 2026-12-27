import "server-only";
import { and, asc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookings, fareRules, routeStops, routes, stations, transportTypes, trips, vehicles } from "@/db/schema";
import { HttpError } from "@/lib/auth";
import { money } from "@/lib/api";
import { seatAvailability } from "@/lib/rules";

export async function releaseExpiredReservations() {
  const expired = await db
    .select({ id: bookings.id, tripId: bookings.tripId, quantity: bookings.quantity })
    .from(bookings)
    .where(and(eq(bookings.status, "PENDING"), sql`${bookings.expiresAt} is not null`, lte(bookings.expiresAt, new Date())));
  for (const booking of expired) {
    await db.transaction(async (tx) => {
      const locked = await tx.select().from(bookings).where(eq(bookings.id, booking.id)).for("update");
      if (!locked[0] || locked[0].status !== "PENDING") return;
      await tx.update(bookings).set({ status: "EXPIRED", paymentStatus: "UNPAID", updatedAt: new Date() }).where(eq(bookings.id, booking.id));
      await tx.update(trips).set({ reservedSeats: sql`greatest(0, ${trips.reservedSeats} - ${booking.quantity})`, updatedAt: new Date() }).where(eq(trips.id, booking.tripId));
    });
  }
}

export async function getJourney(tripId: string, originId: string, destinationId: string) {
  const rows = await db
    .select({ trip: trips, route: routes, vehicle: vehicles, transport: transportTypes })
    .from(trips)
    .innerJoin(routes, eq(routes.id, trips.routeId))
    .innerJoin(vehicles, eq(vehicles.id, trips.vehicleId))
    .innerJoin(transportTypes, eq(transportTypes.id, routes.transportTypeId))
    .where(eq(trips.id, tripId))
    .limit(1);
  const row = rows[0];
  if (!row) throw new HttpError(404, "TRIP_NOT_FOUND", "The selected trip no longer exists.");
  if (row.trip.status === "CANCELLED" || row.route.status !== "ACTIVE" || row.vehicle.status !== "ACTIVE") {
    throw new HttpError(409, "TRIP_UNAVAILABLE", "This journey is not available for booking.");
  }
  const stopRows = await db
    .select({ stop: routeStops, station: stations })
    .from(routeStops)
    .innerJoin(stations, eq(stations.id, routeStops.stationId))
    .where(eq(routeStops.routeId, row.route.id))
    .orderBy(asc(routeStops.sequence));
  const originIndex = stopRows.findIndex((item) => item.station.id === originId);
  const destinationIndex = stopRows.findIndex((item) => item.station.id === destinationId);
  if (originIndex < 0 || destinationIndex < 0 || originIndex >= destinationIndex) {
    throw new HttpError(422, "INVALID_SEGMENT", "Origin and destination must be active stops in forward route order.");
  }
  const origin = stopRows[originIndex];
  const destination = stopRows[destinationIndex];
  if (origin.station.status !== "ACTIVE" || destination.station.status !== "ACTIVE") {
    throw new HttpError(409, "STATION_UNAVAILABLE", "One of the selected stops is not active.");
  }
  const fares = await db
    .select()
    .from(fareRules)
    .where(
      and(
        eq(fareRules.routeId, row.route.id),
        eq(fareRules.originStationId, originId),
        eq(fareRules.destinationStationId, destinationId),
        eq(fareRules.active, true),
        lte(fareRules.effectiveFrom, row.trip.travelDate),
        or(isNull(fareRules.effectiveTo), gte(fareRules.effectiveTo, row.trip.travelDate)),
      ),
    )
    .orderBy(sql`${fareRules.createdAt} desc`)
    .limit(1);
  if (!fares[0]) throw new HttpError(404, "FARE_NOT_CONFIGURED", "No active fare rule covers this journey segment.");
  const fare = money(fares[0].amount);
  if (!(fare > 0)) throw new HttpError(409, "INVALID_FARE", "The configured fare is not valid.");
  const departureAt = new Date(row.trip.departureAt.getTime() + origin.stop.offsetMinutes * 60_000);
  const arrivalAt = new Date(row.trip.departureAt.getTime() + destination.stop.offsetMinutes * 60_000);
  return {
    ...row,
    origin: origin.station,
    destination: destination.station,
    stops: stopRows,
    fare,
    departureAt,
    arrivalAt,
    availableSeats: seatAvailability(row.vehicle.capacity, row.trip.soldSeats, row.trip.reservedSeats),
  };
}

export async function searchJourneys(category: "BUS" | "TRAIN", originId: string, destinationId: string, date: string) {
  await releaseExpiredReservations();
  const candidates = await db
    .select({ id: trips.id })
    .from(trips)
    .innerJoin(routes, eq(routes.id, trips.routeId))
    .innerJoin(transportTypes, eq(transportTypes.id, routes.transportTypeId))
    .innerJoin(routeStops, eq(routeStops.routeId, routes.id))
    .where(
      and(
        eq(transportTypes.code, category),
        eq(trips.travelDate, date),
        inArray(trips.status, ["SCHEDULED", "BOARDING"]),
        eq(routes.status, "ACTIVE"),
        inArray(routeStops.stationId, [originId, destinationId]),
      ),
    )
    .groupBy(trips.id)
    .having(sql`count(distinct ${routeStops.stationId}) = 2`);
  const results = [];
  for (const candidate of candidates) {
    try {
      const journey = await getJourney(candidate.id, originId, destinationId);
      if (journey.availableSeats > 0 && journey.departureAt > new Date()) results.push(journey);
    } catch (error) {
      if (!(error instanceof HttpError) || !["INVALID_SEGMENT", "FARE_NOT_CONFIGURED", "TRIP_UNAVAILABLE"].includes(error.code)) throw error;
    }
  }
  return results.sort((a, b) => a.departureAt.getTime() - b.departureAt.getTime());
}
