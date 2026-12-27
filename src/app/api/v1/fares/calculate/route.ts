import { z } from "zod";
import { body, data, money, run } from "@/lib/api";
import { getJourney } from "@/lib/journey";

export async function POST(request: Request) {
  return run(async () => {
    const input = await body(request, z.object({ tripId: z.string().uuid(), originId: z.string().uuid(), destinationId: z.string().uuid(), quantity: z.number().int().min(1).max(10) }));
    const journey = await getJourney(input.tripId, input.originId, input.destinationId);
    return data({ currency: "NGN", unitFare: journey.fare, quantity: input.quantity, total: money(journey.fare * input.quantity), route: journey.route.name, departureAt: journey.departureAt, arrivalAt: journey.arrivalAt });
  });
}
