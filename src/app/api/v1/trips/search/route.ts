import { z } from "zod";
import { data, run } from "@/lib/api";
import { searchJourneys } from "@/lib/journey";
import { ensureSeeded } from "@/db/seed";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return run(async () => {
    await ensureSeeded();
    const query = new URL(request.url).searchParams;
    const input = z.object({ category: z.enum(["BUS", "TRAIN"]), origin: z.string().uuid(), destination: z.string().uuid(), date: z.string().date() }).parse({ category: query.get("category"), origin: query.get("origin"), destination: query.get("destination"), date: query.get("date") });
    if (input.origin === input.destination) return data({ results: [], message: "Origin and destination must be different." });
    const journeys = await searchJourneys(input.category, input.origin, input.destination, input.date);
    return data({ results: journeys.map((journey) => ({ tripId: journey.trip.id, category: journey.transport.code, route: journey.route.name, vehicle: journey.vehicle.identifier, origin: journey.origin, destination: journey.destination, departureAt: journey.departureAt, arrivalAt: journey.arrivalAt, availableSeats: journey.availableSeats, capacity: journey.vehicle.capacity, fare: journey.fare, travelDate: journey.trip.travelDate, stops: journey.stops.map((stop) => ({ id: stop.station.id, name: stop.station.name, sequence: stop.stop.sequence })) })) });
  });
}
