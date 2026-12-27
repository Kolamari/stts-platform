import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { routeStops, routes, stations, transportTypes } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { data, run } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  return run(async () => {
    await ensureSeeded();
    const [types, stationRows, routeRows, stopRows] = await Promise.all([
      db.select().from(transportTypes).where(eq(transportTypes.active, true)),
      db.select().from(stations).where(eq(stations.status, "ACTIVE")).orderBy(asc(stations.name)),
      db.select({ route: routes, transport: transportTypes, origin: stations }).from(routes).innerJoin(transportTypes, eq(transportTypes.id, routes.transportTypeId)).innerJoin(stations, eq(stations.id, routes.originStationId)).where(eq(routes.status, "ACTIVE")),
      db.select({ stop: routeStops, station: stations }).from(routeStops).innerJoin(stations, eq(stations.id, routeStops.stationId)).orderBy(asc(routeStops.sequence)),
    ]);
    return data({
      types,
      stations: stationRows,
      routes: routeRows.map(({ route, transport, origin }) => ({ ...route, transport, originName: origin.name, stops: stopRows.filter((item) => item.stop.routeId === route.id).map((item) => ({ ...item.stop, station: item.station })) })),
    });
  });
}
