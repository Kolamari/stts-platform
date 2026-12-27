import { and, desc, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { routes, schedules, stations, transportTypes, trips, vehicles } from "@/db/schema";
import { data, run } from "@/lib/api";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export async function GET() {
  return run(async () => {
    const user = await requireUser(["OPERATOR"]);
    const assignedVehicles = await db.select({ vehicle: vehicles, transport: transportTypes }).from(vehicles).innerJoin(transportTypes, eq(transportTypes.id, vehicles.transportTypeId)).where(eq(vehicles.operatorId, user.id));
    const vehicleIds = assignedVehicles.map((row) => row.vehicle.id);
    const assignedTrips = vehicleIds.length ? await db.select({ trip: trips, route: routes, vehicle: vehicles, schedule: schedules }).from(trips)
      .innerJoin(routes, eq(routes.id, trips.routeId)).innerJoin(vehicles, eq(vehicles.id, trips.vehicleId)).innerJoin(schedules, eq(schedules.id, trips.scheduleId))
      .where(and(eq(vehicles.operatorId, user.id), gte(trips.travelDate, new Date().toISOString().slice(0, 10)))).orderBy(trips.departureAt).limit(100) : [];
    return data({ vehicles: assignedVehicles.map((row) => ({ ...row.vehicle, transport: row.transport.name })), trips: assignedTrips.map((row) => ({ ...row.trip, route: row.route.name, vehicle: row.vehicle.identifier, departureTime: row.schedule.departureTime, availableSeats: row.vehicle.capacity - row.trip.soldSeats - row.trip.reservedSeats })) });
  });
}
