import "server-only";
import { and, eq, lt, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { fareRules, routeStops, routes, schedules, staffProfiles, stations, tickets, transportTypes, trips, users, vehicles } from "@/db/schema";
import { HttpError, hashPassword } from "@/lib/auth";
import { schedulesOverlap } from "@/lib/rules";

export type AdminResource = keyof typeof resourceConfig;
const userColumns = ["id", "email", "first_name", "last_name", "phone", "role", "status", "last_login_at", "created_at", "updated_at"];
const base = { created_at: "created_at", updated_at: "updated_at" };
export const resourceConfig = {
  passengers: { table: "users", columns: userColumns, search: ["email", "first_name", "last_name"], role: "PASSENGER", editable: { firstName: "first_name", lastName: "last_name", phone: "phone", status: "status" } },
  staff: { table: "users", columns: userColumns, search: ["email", "first_name", "last_name"], notPassenger: true, editable: { firstName: "first_name", lastName: "last_name", phone: "phone", status: "status" } },
  inspectors: { table: "users", columns: userColumns, search: ["email", "first_name", "last_name"], role: "INSPECTOR", editable: { firstName: "first_name", lastName: "last_name", phone: "phone", status: "status" } },
  operators: { table: "users", columns: userColumns, search: ["email", "first_name", "last_name"], role: "OPERATOR", editable: { firstName: "first_name", lastName: "last_name", phone: "phone", status: "status" } },
  management: { table: "users", columns: userColumns, search: ["email", "first_name", "last_name"], role: "MANAGEMENT", editable: { firstName: "first_name", lastName: "last_name", phone: "phone", status: "status" } },
  "transport-types": { table: "transport_types", columns: ["id", "code", "name", "description", "active"], search: ["code", "name"], editable: { name: "name", description: "description", active: "active" }, id: "id" },
  vehicles: { table: "vehicles", columns: ["id", "transport_type_id", "identifier", "registration_number", "capacity", "status", "operator_id", "created_at", "updated_at"], search: ["identifier", "registration_number"], editable: { identifier: "identifier", registrationNumber: "registration_number", capacity: "capacity", status: "status", operatorId: "operator_id" } },
  stations: { table: "stations", columns: ["id", "code", "name", "kind", "city", "address", "status", "created_at", "updated_at"], search: ["code", "name", "city"], editable: { name: "name", kind: "kind", city: "city", address: "address", status: "status" } },
  routes: { table: "routes", columns: ["id", "transport_type_id", "name", "origin_station_id", "destination_station_id", "distance_km", "estimated_minutes", "status", "created_at", "updated_at"], search: ["name"], editable: { name: "name", distanceKm: "distance_km", estimatedMinutes: "estimated_minutes", status: "status" } },
  "route-stops": { table: "route_stops", columns: ["id", "route_id", "station_id", "sequence", "offset_minutes", "dwell_minutes"], search: [], editable: { sequence: "sequence", offsetMinutes: "offset_minutes", dwellMinutes: "dwell_minutes" }, order: "sequence" },
  schedules: { table: "schedules", columns: ["id", "route_id", "vehicle_id", "departure_time", "arrival_time", "operating_days", "effective_from", "effective_to", "status", "created_at", "updated_at"], search: ["departure_time"], editable: { departureTime: "departure_time", arrivalTime: "arrival_time", operatingDays: "operating_days", effectiveFrom: "effective_from", effectiveTo: "effective_to", status: "status" } },
  trips: { table: "trips", columns: ["id", "schedule_id", "route_id", "vehicle_id", "travel_date", "departure_at", "arrival_at", "status", "reserved_seats", "sold_seats", "created_at", "updated_at"], search: ["travel_date"], editable: { status: "status" } },
  fares: { table: "fare_rules", columns: ["id", "route_id", "transport_type_id", "origin_station_id", "destination_station_id", "amount", "effective_from", "effective_to", "active", "created_at", "updated_at"], search: [], editable: { amount: "amount", effectiveFrom: "effective_from", effectiveTo: "effective_to", active: "active" } },
  bookings: { table: "bookings", columns: ["id", "reference", "passenger_id", "trip_id", "origin_station_id", "destination_station_id", "quantity", "total_amount", "status", "payment_status", "expires_at", "confirmed_at", "cancelled_at", "created_at", "updated_at"], search: ["reference"], editable: {} },
  tickets: { table: "tickets", columns: ["id", "reference", "booking_id", "trip_id", "passenger_name", "fare", "status", "departure_at", "valid_until", "used_at", "created_at", "updated_at"], search: ["reference", "passenger_name"], editable: { status: "status" } },
  payments: { table: "payments", columns: ["id", "booking_id", "reference", "amount", "currency", "status", "gateway", "channel", "paid_at", "verified_at", "created_at", "updated_at"], search: ["reference", "status", "gateway"], editable: {} },
  refunds: { table: "refunds", columns: ["id", "payment_id", "booking_id", "reference", "amount", "reason", "status", "processed_at", "created_at", "updated_at"], search: ["reference", "reason", "status"], editable: {} },
  validations: { table: "ticket_validations", columns: ["id", "ticket_id", "inspector_id", "result", "reason", "location", "scanned_at"], search: ["result", "reason", "location"], editable: {}, order: "scanned_at" },
  audit: { table: "audit_logs", columns: ["id", "user_id", "action", "entity", "entity_id", "metadata", "ip_address", "created_at"], search: ["action", "entity", "entity_id"], editable: {} },
  settings: { table: "system_settings", columns: ["key", "value", "description", "updated_at"], search: ["key", "description"], editable: { value: "value" }, id: "key", order: "key" },
} as const;

const camel = (key: string) => key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
function output(row: Record<string, unknown>) { return Object.fromEntries(Object.entries(row).map(([key, value]) => [camel(key), value])); }

export async function listAdminRecords(resource: AdminResource, url: URL) {
  const config = resourceConfig[resource];
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
  const pageSize = Math.min(50, Math.max(5, Number(url.searchParams.get("pageSize") ?? 12) || 12));
  const search = url.searchParams.get("search")?.trim();
  const status = url.searchParams.get("status")?.trim();
  const conditions = [];
  if ("role" in config && config.role) conditions.push(sql`${sql.identifier("role")} = ${config.role}`);
  if ("notPassenger" in config && config.notPassenger) conditions.push(sql`${sql.identifier("role")} <> 'PASSENGER'`);
  if (search && config.search.length) conditions.push(sql`(${sql.join(config.search.map((column) => sql`${sql.identifier(column)} ilike ${`%${search}%`}`), sql` or `)})`);
  if (status && config.columns.includes("status" as never)) conditions.push(sql`${sql.identifier("status")} = ${status}`);
  const where = conditions.length ? sql`where ${sql.join(conditions, sql` and `)}` : sql``;
  const table = sql.identifier(config.table);
  const count = await db.execute(sql`select count(*)::int as count from ${table} ${where}`);
  const requestedSortRaw = url.searchParams.get("sort");
  const requestedSort = requestedSortRaw ? requestedSortRaw.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`) : ("order" in config ? config.order : config.columns.includes("created_at" as never) ? "created_at" : config.columns[0]);
  const sort = config.columns.includes(requestedSort as never) ? requestedSort : config.columns[0];
  const direction = url.searchParams.get("direction") === "asc" ? sql`asc` : sql`desc`;
  const selected = sql.join(config.columns.map((column) => sql.identifier(column)), sql`, `);
  const rows = await db.execute(sql`select ${selected} from ${table} ${where} order by ${sql.identifier(sort)} ${direction} limit ${pageSize} offset ${(page - 1) * pageSize}`);
  return { records: rows.rows.map((row) => output(row)), pagination: { page, pageSize, total: Number(count.rows[0]?.count ?? 0), pages: Math.ceil(Number(count.rows[0]?.count ?? 0) / pageSize) }, sort, direction: url.searchParams.get("direction") === "asc" ? "asc" : "desc" };
}

const userCreate = z.object({ email: z.string().email().transform((v) => v.toLowerCase()), firstName: z.string().min(2), lastName: z.string().min(2), phone: z.string().min(7), temporaryPassword: z.string().min(8) });
const timeRule = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export async function createAdminRecord(resource: AdminResource, input: unknown) {
  if (["passengers", "staff", "inspectors", "operators", "management"].includes(resource)) {
    const value = userCreate.parse(input);
    const role = resource === "passengers" ? "PASSENGER" : resource === "inspectors" ? "INSPECTOR" : resource === "operators" ? "OPERATOR" : resource === "management" ? "MANAGEMENT" : z.enum(["ADMIN", "INSPECTOR", "OPERATOR", "MANAGEMENT"]).parse((input as Record<string, unknown>).role);
    const created = await db.insert(users).values({ email: value.email, firstName: value.firstName, lastName: value.lastName, phone: value.phone, passwordHash: await hashPassword(value.temporaryPassword), role }).returning();
    if (role !== "PASSENGER") await db.insert(staffProfiles).values({ userId: created[0].id, staffNumber: `STTS-STF-${Date.now().toString().slice(-7)}`, department: role === "INSPECTOR" ? "Revenue Protection" : role === "OPERATOR" ? "Network Operations" : role === "MANAGEMENT" ? "Executive & Finance" : "Transport Administration" });
    return { id: created[0].id, email: created[0].email, role };
  }
  if (resource === "transport-types") {
    const value = z.object({ code: z.enum(["BUS", "TRAIN"]), name: z.string().min(3), description: z.string().min(10) }).parse(input);
    return (await db.insert(transportTypes).values(value).returning())[0];
  }
  if (resource === "vehicles") {
    const value = z.object({ transportTypeId: z.string().uuid(), identifier: z.string().min(3), registrationNumber: z.string().min(3), capacity: z.number().int().min(1).max(1000), operatorId: z.string().uuid().nullable().optional(), status: z.enum(["ACTIVE", "MAINTENANCE", "DEACTIVATED"]).default("ACTIVE") }).parse(input);
    const operator = value.operatorId ? await db.select().from(users).where(and(eq(users.id, value.operatorId), eq(users.role, "OPERATOR"))).limit(1) : [];
    if (value.operatorId && !operator.length) throw new HttpError(422, "INVALID_OPERATOR", "The assigned user is not an operator.");
    return (await db.insert(vehicles).values(value).returning())[0];
  }
  if (resource === "stations") {
    const value = z.object({ code: z.string().trim().min(2).max(8).transform((v) => v.toUpperCase()), name: z.string().min(3), kind: z.enum(["BUS_TERMINAL", "TRAIN_STATION", "INTERCHANGE"]), city: z.string().min(2), address: z.string().optional(), status: z.enum(["ACTIVE", "DEACTIVATED"]).default("ACTIVE") }).parse(input);
    return (await db.insert(stations).values(value).returning())[0];
  }
  if (resource === "routes") {
    const value = z.object({ transportTypeId: z.string().uuid(), name: z.string().min(4), originStationId: z.string().uuid(), destinationStationId: z.string().uuid(), distanceKm: z.number().positive(), estimatedMinutes: z.number().int().positive(), stops: z.array(z.string().uuid()).min(2).max(20) }).parse(input);
    if (new Set(value.stops).size !== value.stops.length || value.stops[0] !== value.originStationId || value.stops.at(-1) !== value.destinationStationId) throw new HttpError(422, "INVALID_ROUTE_STOPS", "Stops must be unique, ordered, and begin and end at the selected origin and destination.");
    return db.transaction(async (tx) => {
      const { stops, ...route } = value;
      const created = await tx.insert(routes).values({ ...route, distanceKm: value.distanceKm.toFixed(2) }).returning();
      await tx.insert(routeStops).values(stops.map((stationId, index) => ({ routeId: created[0].id, stationId, sequence: index + 1, offsetMinutes: Math.round(index * value.estimatedMinutes / (stops.length - 1)) })));
      return created[0];
    });
  }
  if (resource === "route-stops") {
    const value = z.object({ routeId: z.string().uuid(), stationId: z.string().uuid(), sequence: z.number().int().positive(), offsetMinutes: z.number().int().min(0), dwellMinutes: z.number().int().min(0).max(60).default(2) }).parse(input);
    return (await db.insert(routeStops).values(value).returning())[0];
  }
  if (resource === "schedules") {
    const value = z.object({ routeId: z.string().uuid(), vehicleId: z.string().uuid(), departureTime: timeRule, arrivalTime: timeRule, operatingDays: z.array(z.number().int().min(0).max(6)).min(1), effectiveFrom: z.string().date(), effectiveTo: z.string().date().nullable().optional() }).parse(input);
    const route = await db.select().from(routes).where(eq(routes.id, value.routeId)).limit(1);
    const vehicle = await db.select().from(vehicles).where(eq(vehicles.id, value.vehicleId)).limit(1);
    if (!route[0] || !vehicle[0] || route[0].transportTypeId !== vehicle[0].transportTypeId) throw new HttpError(422, "VEHICLE_ROUTE_MISMATCH", "Vehicle and route must be valid and share a transport category.");
    const existing = await db.select().from(schedules).where(and(eq(schedules.vehicleId, value.vehicleId), eq(schedules.status, "ACTIVE")));
    const overlap = existing.some((schedule) => schedulesOverlap({ days: value.operatingDays, departure: value.departureTime, arrival: value.arrivalTime }, { days: schedule.operatingDays, departure: schedule.departureTime, arrival: schedule.arrivalTime }));
    if (overlap) throw new HttpError(409, "SCHEDULE_OVERLAP", "This vehicle already has an overlapping recurring assignment.");
    return (await db.insert(schedules).values(value).returning())[0];
  }
  if (resource === "trips") {
    const value = z.object({ scheduleId: z.string().uuid(), travelDate: z.string().date() }).parse(input);
    const scheduleRows = await db.select().from(schedules).where(eq(schedules.id, value.scheduleId)).limit(1);
    const schedule = scheduleRows[0];
    if (!schedule || schedule.status !== "ACTIVE") throw new HttpError(422, "INVALID_SCHEDULE", "An active schedule is required.");
    const day = new Date(`${value.travelDate}T12:00:00`).getDay();
    if (!schedule.operatingDays.includes(day) || value.travelDate < schedule.effectiveFrom || (schedule.effectiveTo && value.travelDate > schedule.effectiveTo)) throw new HttpError(422, "DATE_NOT_OPERATED", "The selected date is outside the schedule operating rule.");
    const departureAt = new Date(`${value.travelDate}T${schedule.departureTime}:00`);
    const arrivalAt = new Date(`${value.travelDate}T${schedule.arrivalTime}:00`);
    if (arrivalAt <= departureAt) arrivalAt.setDate(arrivalAt.getDate() + 1);
    const conflicts = await db.select({ id: trips.id }).from(trips).where(and(eq(trips.vehicleId, schedule.vehicleId), ne(trips.status, "CANCELLED"), lt(trips.departureAt, arrivalAt), sql`${trips.arrivalAt} > ${departureAt}`)).limit(1);
    if (conflicts.length) throw new HttpError(409, "VEHICLE_OVERLAP", "The vehicle has an overlapping dated trip assignment.");
    return (await db.insert(trips).values({ scheduleId: schedule.id, routeId: schedule.routeId, vehicleId: schedule.vehicleId, travelDate: value.travelDate, departureAt, arrivalAt }).returning())[0];
  }
  if (resource === "fares") {
    const value = z.object({ routeId: z.string().uuid(), originStationId: z.string().uuid(), destinationStationId: z.string().uuid(), amount: z.number().positive(), effectiveFrom: z.string().date(), effectiveTo: z.string().date().nullable().optional(), active: z.boolean().default(true) }).parse(input);
    const route = await db.select().from(routes).where(eq(routes.id, value.routeId)).limit(1);
    if (!route[0]) throw new HttpError(422, "INVALID_ROUTE", "Route not found.");
    const stops = await db.select().from(routeStops).where(eq(routeStops.routeId, value.routeId)).orderBy(routeStops.sequence);
    const from = stops.findIndex((stop) => stop.stationId === value.originStationId);
    const to = stops.findIndex((stop) => stop.stationId === value.destinationStationId);
    if (from < 0 || to <= from) throw new HttpError(422, "INVALID_FARE_SEGMENT", "Fare stops must belong to the route in forward order.");
    if (value.effectiveTo && value.effectiveTo < value.effectiveFrom) throw new HttpError(422, "INVALID_DATES", "Effective end date must follow the start date.");
    return (await db.insert(fareRules).values({ ...value, transportTypeId: route[0].transportTypeId, amount: value.amount.toFixed(2) }).returning())[0];
  }
  throw new HttpError(405, "READ_ONLY_RESOURCE", "This resource does not accept direct creation through this endpoint.");
}

const numericFields = new Set(["capacity", "estimatedMinutes", "sequence", "offsetMinutes", "dwellMinutes", "amount", "distanceKm"]);
const booleanFields = new Set(["active"]);
const allowedStatuses = new Set(["ACTIVE", "SUSPENDED", "DEACTIVATED", "MAINTENANCE", "SCHEDULED", "BOARDING", "DEPARTED", "COMPLETED", "CANCELLED", "USED", "EXPIRED", "REFUNDED"]);

export async function updateAdminRecord(resource: AdminResource, id: string, input: unknown) {
  const config = resourceConfig[resource];
  const value = z.record(z.string(), z.unknown()).parse(input);
  const entries = Object.entries(value).filter(([key]) => key in config.editable);
  if (!entries.length) throw new HttpError(422, "NO_EDITABLE_FIELDS", "No authorised editable fields were supplied.");
  const sets = entries.map(([key, raw]) => {
    let parsed: unknown = raw;
    if (numericFields.has(key)) { parsed = Number(raw); if (!Number.isFinite(parsed) || Number(parsed) < 0) throw new HttpError(422, "INVALID_NUMBER", `${key} must be a valid non-negative number.`); }
    if (booleanFields.has(key)) parsed = z.boolean().parse(raw);
    if (key === "status") { const status = z.string().parse(raw); if (!allowedStatuses.has(status)) throw new HttpError(422, "INVALID_STATUS", "Unsupported status transition."); parsed = status; }
    const column = config.editable[key as keyof typeof config.editable] as string;
    return sql`${sql.identifier(column)} = ${key === "operatingDays" ? sql`${JSON.stringify(raw)}::jsonb` : sql`${parsed}`}`;
  });
  if (config.columns.includes("updated_at" as never)) sets.push(sql`${sql.identifier("updated_at")} = now()`);
  const idColumn = "id" in config ? config.id : "id";
  const result = await db.execute(sql`update ${sql.identifier(config.table)} set ${sql.join(sets, sql`, `)} where ${sql.identifier(idColumn)} = ${id} returning ${sql.identifier(idColumn)} as id`);
  if (!result.rows.length) throw new HttpError(404, "RECORD_NOT_FOUND", "Record not found.");
  if (resource === "trips" && value.status === "CANCELLED") {
    await db.transaction(async (tx) => {
      await tx.update(tickets).set({ status: "CANCELLED", updatedAt: new Date() }).where(and(eq(tickets.tripId, id), ne(tickets.status, "USED")));
      await tx.execute(sql`update bookings set status='CANCELLED',cancelled_at=now(),updated_at=now() where trip_id=${id} and status in ('PENDING','CONFIRMED')`);
      await tx.execute(sql`insert into refunds (payment_id,booking_id,reference,amount,reason,status) select p.id,p.booking_id,${`RF-${Date.now()}-`} || upper(substr(md5(p.id::text),1,8)),p.amount,'Trip cancelled by administrator; refund awaiting gateway processing.','PENDING' from payments p where p.booking_id in (select id from bookings where trip_id=${id}) and p.status='SUCCESS' and not exists (select 1 from refunds r where r.payment_id=p.id)`);
      await tx.update(trips).set({ reservedSeats: 0, soldSeats: 0, updatedAt: new Date() }).where(eq(trips.id, id));
    });
  }
  return { id: result.rows[0].id, updated: true };
}

export async function deactivateAdminRecord(resource: AdminResource, id: string) {
  const config = resourceConfig[resource];
  if (config.columns.includes("status" as never)) return updateAdminRecord(resource, id, { status: resource === "vehicles" ? "DEACTIVATED" : resource === "trips" ? "CANCELLED" : "DEACTIVATED" });
  if (config.columns.includes("active" as never)) return updateAdminRecord(resource, id, { active: false });
  throw new HttpError(405, "DELETE_NOT_PERMITTED", "This historical record cannot be deactivated.");
}
