import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    phone: text("phone"),
    role: text("role", { enum: ["PASSENGER", "INSPECTOR", "OPERATOR", "ADMIN", "MANAGEMENT"] })
      .notNull()
      .default("PASSENGER"),
    status: text("status", { enum: ["ACTIVE", "SUSPENDED", "DEACTIVATED"] }).notNull().default("ACTIVE"),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [uniqueIndex("users_email_unique").on(table.email), index("users_role_idx").on(table.role)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("sessions_token_unique").on(table.tokenHash), index("sessions_user_idx").on(table.userId)],
);

export const passwordResets = pgTable("password_resets", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const passengerProfiles = pgTable("passenger_profiles", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  address: text("address"),
  dateOfBirth: date("date_of_birth"),
  preferredCategory: text("preferred_category", { enum: ["BUS", "TRAIN"] }),
});

export const staffProfiles = pgTable("staff_profiles", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  staffNumber: text("staff_number").notNull().unique(),
  department: text("department").notNull(),
  position: text("position"),
});

export const transportTypes = pgTable("transport_types", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code", { enum: ["BUS", "TRAIN"] }).notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  active: boolean("active").notNull().default(true),
});

export const vehicles = pgTable(
  "vehicles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    transportTypeId: uuid("transport_type_id").notNull().references(() => transportTypes.id),
    identifier: text("identifier").notNull(),
    registrationNumber: text("registration_number").notNull(),
    capacity: integer("capacity").notNull(),
    status: text("status", { enum: ["ACTIVE", "MAINTENANCE", "DEACTIVATED"] }).notNull().default("ACTIVE"),
    operatorId: uuid("operator_id").references(() => users.id),
    ...timestamps,
  },
  (table) => [uniqueIndex("vehicles_identifier_unique").on(table.identifier), uniqueIndex("vehicles_registration_unique").on(table.registrationNumber)],
);

export const stations = pgTable(
  "stations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    kind: text("kind", { enum: ["BUS_TERMINAL", "TRAIN_STATION", "INTERCHANGE"] }).notNull(),
    city: text("city").notNull(),
    address: text("address"),
    status: text("status", { enum: ["ACTIVE", "DEACTIVATED"] }).notNull().default("ACTIVE"),
    ...timestamps,
  },
  (table) => [uniqueIndex("stations_code_unique").on(table.code)],
);

export const routes = pgTable("routes", {
  id: uuid("id").primaryKey().defaultRandom(),
  transportTypeId: uuid("transport_type_id").notNull().references(() => transportTypes.id),
  name: text("name").notNull(),
  originStationId: uuid("origin_station_id").notNull().references(() => stations.id),
  destinationStationId: uuid("destination_station_id").notNull().references(() => stations.id),
  distanceKm: numeric("distance_km", { precision: 8, scale: 2 }).notNull(),
  estimatedMinutes: integer("estimated_minutes").notNull(),
  status: text("status", { enum: ["ACTIVE", "DEACTIVATED"] }).notNull().default("ACTIVE"),
  ...timestamps,
});

export const routeStops = pgTable(
  "route_stops",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    routeId: uuid("route_id").notNull().references(() => routes.id, { onDelete: "cascade" }),
    stationId: uuid("station_id").notNull().references(() => stations.id),
    sequence: integer("sequence").notNull(),
    offsetMinutes: integer("offset_minutes").notNull().default(0),
    dwellMinutes: integer("dwell_minutes").notNull().default(2),
  },
  (table) => [uniqueIndex("route_stop_order_unique").on(table.routeId, table.sequence), uniqueIndex("route_stop_station_unique").on(table.routeId, table.stationId)],
);

export const schedules = pgTable("schedules", {
  id: uuid("id").primaryKey().defaultRandom(),
  routeId: uuid("route_id").notNull().references(() => routes.id),
  vehicleId: uuid("vehicle_id").notNull().references(() => vehicles.id),
  departureTime: text("departure_time").notNull(),
  arrivalTime: text("arrival_time").notNull(),
  operatingDays: jsonb("operating_days").$type<number[]>().notNull(),
  effectiveFrom: date("effective_from").notNull(),
  effectiveTo: date("effective_to"),
  status: text("status", { enum: ["ACTIVE", "DEACTIVATED"] }).notNull().default("ACTIVE"),
  ...timestamps,
});

export const trips = pgTable(
  "trips",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scheduleId: uuid("schedule_id").notNull().references(() => schedules.id),
    routeId: uuid("route_id").notNull().references(() => routes.id),
    vehicleId: uuid("vehicle_id").notNull().references(() => vehicles.id),
    travelDate: date("travel_date").notNull(),
    departureAt: timestamp("departure_at", { withTimezone: true }).notNull(),
    arrivalAt: timestamp("arrival_at", { withTimezone: true }).notNull(),
    status: text("status", { enum: ["SCHEDULED", "BOARDING", "DEPARTED", "COMPLETED", "CANCELLED"] }).notNull().default("SCHEDULED"),
    reservedSeats: integer("reserved_seats").notNull().default(0),
    soldSeats: integer("sold_seats").notNull().default(0),
    ...timestamps,
  },
  (table) => [uniqueIndex("trip_schedule_date_unique").on(table.scheduleId, table.travelDate), index("trip_date_route_idx").on(table.travelDate, table.routeId)],
);

export const fareRules = pgTable(
  "fare_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    routeId: uuid("route_id").notNull().references(() => routes.id),
    transportTypeId: uuid("transport_type_id").notNull().references(() => transportTypes.id),
    originStationId: uuid("origin_station_id").notNull().references(() => stations.id),
    destinationStationId: uuid("destination_station_id").notNull().references(() => stations.id),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    active: boolean("active").notNull().default(true),
    ...timestamps,
  },
  (table) => [index("fare_lookup_idx").on(table.routeId, table.originStationId, table.destinationStationId, table.active)],
);

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull(),
    passengerId: uuid("passenger_id").notNull().references(() => users.id),
    tripId: uuid("trip_id").notNull().references(() => trips.id),
    originStationId: uuid("origin_station_id").notNull().references(() => stations.id),
    destinationStationId: uuid("destination_station_id").notNull().references(() => stations.id),
    quantity: integer("quantity").notNull(),
    totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull(),
    status: text("status", { enum: ["PENDING", "CONFIRMED", "CANCELLED", "EXPIRED"] }).notNull().default("PENDING"),
    paymentStatus: text("payment_status", { enum: ["UNPAID", "PENDING", "PAID", "FAILED", "REFUNDED"] }).notNull().default("UNPAID"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [uniqueIndex("booking_reference_unique").on(table.reference), index("booking_passenger_idx").on(table.passengerId, table.createdAt)],
);

export const bookingPassengers = pgTable("booking_passengers", {
  id: uuid("id").primaryKey().defaultRandom(),
  bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
  fullName: text("full_name").notNull(),
  seatLabel: text("seat_label"),
});

export const tickets = pgTable(
  "tickets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reference: text("reference").notNull(),
    bookingId: uuid("booking_id").notNull().references(() => bookings.id),
    bookingPassengerId: uuid("booking_passenger_id").notNull().references(() => bookingPassengers.id),
    tripId: uuid("trip_id").notNull().references(() => trips.id),
    passengerName: text("passenger_name").notNull(),
    fare: numeric("fare", { precision: 12, scale: 2 }).notNull(),
    qrTokenHash: text("qr_token_hash").notNull(),
    qrNonce: text("qr_nonce").notNull(),
    status: text("status", { enum: ["PENDING", "ACTIVE", "USED", "EXPIRED", "CANCELLED", "REFUNDED"] }).notNull().default("PENDING"),
    departureAt: timestamp("departure_at", { withTimezone: true }).notNull(),
    validUntil: timestamp("valid_until", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [uniqueIndex("ticket_reference_unique").on(table.reference), uniqueIndex("ticket_qr_hash_unique").on(table.qrTokenHash), uniqueIndex("ticket_booking_passenger_unique").on(table.bookingPassengerId), index("ticket_booking_idx").on(table.bookingId)],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id").notNull().references(() => bookings.id),
    reference: text("reference").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    currency: text("currency").notNull().default("NGN"),
    status: text("status", { enum: ["INITIALIZED", "PENDING", "SUCCESS", "FAILED", "ABANDONED", "REFUNDED"] }).notNull().default("INITIALIZED"),
    gateway: text("gateway").notNull().default("PAYSTACK"),
    authorizationUrl: text("authorization_url"),
    accessCode: text("access_code"),
    channel: text("channel"),
    gatewayResponse: jsonb("gateway_response").$type<Record<string, unknown>>(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [uniqueIndex("payment_reference_unique").on(table.reference), index("payment_booking_idx").on(table.bookingId)],
);

export const refunds = pgTable("refunds", {
  id: uuid("id").primaryKey().defaultRandom(),
  paymentId: uuid("payment_id").notNull().references(() => payments.id),
  bookingId: uuid("booking_id").notNull().references(() => bookings.id),
  reference: text("reference").notNull().unique(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  reason: text("reason").notNull(),
  status: text("status", { enum: ["PENDING", "PROCESSED", "FAILED"] }).notNull().default("PENDING"),
  processedAt: timestamp("processed_at", { withTimezone: true }),
  ...timestamps,
});

export const ticketValidations = pgTable(
  "ticket_validations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ticketId: uuid("ticket_id").references(() => tickets.id),
    inspectorId: uuid("inspector_id").notNull().references(() => users.id),
    result: text("result", { enum: ["VALID", "INVALID", "ALREADY_USED", "EXPIRED", "UNPAID", "CANCELLED", "REFUNDED"] }).notNull(),
    reason: text("reason").notNull(),
    location: text("location"),
    scannedAt: timestamp("scanned_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("validation_inspector_date_idx").on(table.inspectorId, table.scannedAt), index("validation_ticket_idx").on(table.ticketId)],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    ipAddress: text("ip_address"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("audit_created_idx").on(table.createdAt)],
);

export const webhookEvents = pgTable("webhook_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventKey: text("event_key").notNull().unique(),
  eventType: text("event_type").notNull(),
  payloadHash: text("payload_hash").notNull(),
  processedAt: timestamp("processed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const systemSettings = pgTable("system_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  description: text("description").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Role = User["role"];
export type Trip = typeof trips.$inferSelect;
export type Ticket = typeof tickets.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
