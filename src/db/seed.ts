import "dotenv/config";
import "server-only";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db, pool } from "@/db";
import {
  auditLogs,
  bookingPassengers,
  bookings,
  fareRules,
  passengerProfiles,
  payments,
  refunds,
  routeStops,
  routes,
  schedules,
  staffProfiles,
  stations,
  systemSettings,
  ticketValidations,
  tickets,
  transportTypes,
  trips,
  users,
  vehicles,
} from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { createQrCredentials, reference } from "@/lib/ticket";

const localDate = (date: Date) => {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return shifted.toISOString().slice(0, 10);
};

const firstNames = ["Adaeze", "Tunde", "Mariam", "Chinedu", "Aisha", "Femi", "Ngozi", "Ibrahim", "Kelechi", "Zainab", "Emeka", "Funke", "Sola", "Amara", "Yusuf", "Bola", "Ifeanyi", "Halima", "Kunle", "Ese", "Obi", "Simi", "Uche", "Tara", "Nnamdi", "Wura", "Sani", "Kemi", "Dapo", "Laila"];
const lastNames = ["Okafor", "Adebayo", "Bello", "Eze", "Mohammed", "Ogunleye", "Nwosu", "Abubakar", "Obi", "Sule", "Okonkwo", "Alabi", "Adeyemi", "Umeh", "Aliyu", "Balogun", "Ani", "Garba", "Ajayi", "Edem", "Mbah", "Ojo", "Nwachukwu", "Danladi", "Ibekwe", "Akinola", "Usman", "Lawal", "Adewale", "Ibrahim"];

export async function seedDatabase() {
  const existing = await db.select({ count: sql<number>`count(*)::int` }).from(users);
  if ((existing[0]?.count ?? 0) > 0) return { seeded: false };
  const passwordHash = await hashPassword("SttsDemo!2026");

  const [busType, trainType] = await db.insert(transportTypes).values([
    { code: "BUS" as const, name: "Metropolitan Bus", description: "High-frequency accessible bus services connecting neighbourhood terminals and major employment districts." },
    { code: "TRAIN" as const, name: "Metropolitan Rail", description: "Scheduled urban rail services linking central stations, airport districts and residential corridors." },
  ]).returning();

  const accountRows: Omit<typeof users.$inferInsert, "passwordHash">[] = [
    { email: "admin@stts.demo", firstName: "Nadia", lastName: "Osei", role: "ADMIN", phone: "+2348000000001" },
    { email: "systems.admin@stts.demo", firstName: "Rotimi", lastName: "Ade", role: "ADMIN", phone: "+2348000000002" },
    { email: "management@stts.demo", firstName: "Elena", lastName: "Musa", role: "MANAGEMENT", phone: "+2348000000003" },
    { email: "finance@stts.demo", firstName: "Gbenga", lastName: "Idris", role: "MANAGEMENT", phone: "+2348000000004" },
  ];
  for (let i = 1; i <= 5; i++) accountRows.push({ email: `inspector${i}@stts.demo`, firstName: ["Tobi", "Amina", "Chuka", "Bisi", "Musa"][i - 1], lastName: ["Etim", "Sani", "Okoro", "Adeleke", "Bello"][i - 1], role: "INSPECTOR", phone: `+23480000001${String(i).padStart(2, "0")}` });
  for (let i = 1; i <= 5; i++) accountRows.push({ email: `operator${i}@stts.demo`, firstName: ["Kojo", "Hadiza", "Segun", "Nneka", "Ali"][i - 1], lastName: ["Mensah", "Umar", "George", "Ilo", "Audu"][i - 1], role: "OPERATOR", phone: `+23480000002${String(i).padStart(2, "0")}` });
  for (let i = 0; i < 30; i++) accountRows.push({ email: i === 0 ? "passenger@stts.demo" : `passenger${i + 1}@stts.demo`, firstName: firstNames[i], lastName: lastNames[i], role: "PASSENGER", phone: `+23480100${String(i + 1).padStart(5, "0")}` });
  const createdUsers = await db.insert(users).values(accountRows.map((account) => ({ ...account, passwordHash }))).returning();
  const byEmail = new Map(createdUsers.map((user) => [user.email, user]));
  const staff = createdUsers.filter((user) => user.role !== "PASSENGER");
  await db.insert(staffProfiles).values(staff.map((user, index) => ({
    userId: user.id,
    staffNumber: `STTS-STF-${String(index + 1).padStart(3, "0")}`,
    department: user.role === "ADMIN" ? "Transport Administration" : user.role === "MANAGEMENT" ? "Executive & Finance" : user.role === "INSPECTOR" ? "Revenue Protection" : "Network Operations",
    position: user.role === "INSPECTOR" ? "Ticket Inspector" : user.role === "OPERATOR" ? "Service Operator" : user.role,
  })));
  await db.insert(passengerProfiles).values(createdUsers.filter((user) => user.role === "PASSENGER").map((user, index) => ({ userId: user.id, preferredCategory: index % 3 === 0 ? "TRAIN" as const : "BUS" as const, address: `${index + 12} Sample District, Lagos` })));

  const stationData = [
    ["CEN", "Central Interchange", "INTERCHANGE", "Lagos Island", "1 Transit Way"],
    ["UNI", "University Gate", "BUS_TERMINAL", "Akoka", "University Main Gate"],
    ["AIR", "Airport City", "INTERCHANGE", "Ikeja", "International Airport Road"],
    ["IKE", "Ikeja Terminal", "BUS_TERMINAL", "Ikeja", "Obafemi Awolowo Way"],
    ["YAB", "Yaba Station", "TRAIN_STATION", "Yaba", "Railway Crossing"],
    ["OGB", "Ogba Terminal", "BUS_TERMINAL", "Ogba", "College Road"],
    ["VIC", "Victoria Island Terminal", "BUS_TERMINAL", "Victoria Island", "Adeola Odeku Street"],
    ["MAR", "Marina Central", "INTERCHANGE", "Marina", "Broad Street"],
    ["FES", "Festac Terminal", "BUS_TERMINAL", "Festac", "23 Road"],
    ["OSH", "Oshodi Interchange", "INTERCHANGE", "Oshodi", "Terminal 2"],
  ] as const;
  const stationRows = await db.insert(stations).values(stationData.map(([code, name, kind, city, address]) => ({ code, name, kind, city, address }))).returning();
  const station = (code: string) => stationRows.find((row) => row.code === code)!;
  const operators = createdUsers.filter((user) => user.role === "OPERATOR");
  const vehicleData = [
    [busType.id, "BUS-001", "LAG-BR-101A", 52, operators[0].id],
    [busType.id, "BUS-002", "LAG-BR-102A", 48, operators[1].id],
    [busType.id, "BUS-003", "LAG-BR-103A", 60, operators[2].id],
    [busType.id, "BUS-004", "LAG-BR-104A", 45, operators[3].id],
    [busType.id, "BUS-005", "LAG-BR-105A", 52, operators[4].id],
    [trainType.id, "EMU-101", "STTS-RAIL-101", 180, operators[0].id],
    [trainType.id, "EMU-102", "STTS-RAIL-102", 220, operators[2].id],
    [trainType.id, "EMU-103", "STTS-RAIL-103", 180, operators[4].id],
  ] as const;
  const vehicleRows = await db.insert(vehicles).values(vehicleData.map(([transportTypeId, identifier, registrationNumber, capacity, operatorId]) => ({ transportTypeId, identifier, registrationNumber, capacity, operatorId }))).returning();

  const routeData = [
    { name: "Blue Line: Central – University", type: busType.id, codes: ["CEN", "OSH", "IKE", "UNI"], distance: "24.80", minutes: 68 },
    { name: "Island Express: Victoria – Airport", type: busType.id, codes: ["VIC", "CEN", "OSH", "AIR"], distance: "35.20", minutes: 82 },
    { name: "Mainland Loop: Ogba – Yaba", type: busType.id, codes: ["OGB", "IKE", "OSH", "YAB"], distance: "22.40", minutes: 61 },
    { name: "Coastal Link: Festac – Marina", type: busType.id, codes: ["FES", "CEN", "VIC", "MAR"], distance: "31.60", minutes: 75 },
    { name: "Red Rail: Marina – Airport", type: trainType.id, codes: ["MAR", "YAB", "OSH", "AIR"], distance: "38.70", minutes: 52 },
    { name: "Green Rail: Central – Ogba", type: trainType.id, codes: ["CEN", "YAB", "IKE", "OGB"], distance: "27.10", minutes: 41 },
    { name: "Airport Rail: Airport – University", type: trainType.id, codes: ["AIR", "OSH", "YAB", "UNI"], distance: "33.50", minutes: 47 },
    { name: "City Rail: Marina – Central", type: trainType.id, codes: ["MAR", "VIC", "CEN"], distance: "8.40", minutes: 19 },
  ];
  const routeRows = await db.insert(routes).values(routeData.map((route) => ({ name: route.name, transportTypeId: route.type, originStationId: station(route.codes[0]).id, destinationStationId: station(route.codes.at(-1)!).id, distanceKm: route.distance, estimatedMinutes: route.minutes }))).returning();
  for (let r = 0; r < routeRows.length; r++) {
    const config = routeData[r];
    const stops = config.codes.map((code, index) => ({ routeId: routeRows[r].id, stationId: station(code).id, sequence: index + 1, offsetMinutes: Math.round((config.minutes * index) / (config.codes.length - 1)), dwellMinutes: index === 0 || index === config.codes.length - 1 ? 0 : 2 }));
    await db.insert(routeStops).values(stops);
    const fares = [];
    for (let from = 0; from < stops.length; from++) {
      for (let to = from + 1; to < stops.length; to++) {
        const segments = to - from;
        const amount = (config.type === trainType.id ? 700 : 450) + segments * (config.type === trainType.id ? 400 : 300) + r * 25;
        fares.push({ routeId: routeRows[r].id, transportTypeId: config.type, originStationId: stops[from].stationId, destinationStationId: stops[to].stationId, amount: amount.toFixed(2), effectiveFrom: "2025-01-01", effectiveTo: null, active: true });
      }
    }
    await db.insert(fareRules).values(fares);
  }

  const scheduleData = [
    [0, 0, "06:15", "07:23", [1, 2, 3, 4, 5]], [0, 4, "17:10", "18:18", [0, 1, 2, 3, 4, 5, 6]],
    [1, 1, "06:45", "08:07", [0, 1, 2, 3, 4, 5, 6]], [1, 1, "16:40", "18:02", [1, 2, 3, 4, 5]],
    [2, 2, "07:00", "08:01", [1, 2, 3, 4, 5, 6]], [2, 2, "18:00", "19:01", [0, 1, 2, 3, 4, 5]],
    [3, 3, "06:30", "07:45", [0, 1, 2, 3, 4, 5, 6]], [3, 3, "17:30", "18:45", [0, 6]],
    [4, 5, "06:00", "06:52", [0, 1, 2, 3, 4, 5, 6]], [5, 6, "07:20", "08:01", [1, 2, 3, 4, 5]],
    [6, 7, "08:10", "08:57", [0, 1, 2, 3, 4, 5, 6]], [7, 5, "09:00", "09:19", [0, 1, 2, 3, 4, 5, 6]],
  ] as const;
  const scheduleRows = await db.insert(schedules).values(scheduleData.map(([routeIndex, vehicleIndex, departureTime, arrivalTime, operatingDays]) => ({ routeId: routeRows[routeIndex].id, vehicleId: vehicleRows[vehicleIndex].id, departureTime, arrivalTime, operatingDays: [...operatingDays], effectiveFrom: "2025-01-01" }))).returning();

  const tripValues: (typeof trips.$inferInsert)[] = [];
  for (let day = 0; day < 12; day++) {
    const travel = new Date();
    travel.setHours(0, 0, 0, 0);
    travel.setDate(travel.getDate() + day);
    for (let s = 0; s < scheduleRows.length; s++) {
      const schedule = scheduleRows[s];
      if (!scheduleData[s][4].includes(travel.getDay() as never)) continue;
      const departureAt = new Date(`${localDate(travel)}T${schedule.departureTime}:00`);
      const arrivalAt = new Date(`${localDate(travel)}T${schedule.arrivalTime}:00`);
      if (arrivalAt <= departureAt) arrivalAt.setDate(arrivalAt.getDate() + 1);
      tripValues.push({ scheduleId: schedule.id, routeId: schedule.routeId, vehicleId: schedule.vehicleId, travelDate: localDate(travel), departureAt, arrivalAt, status: "SCHEDULED" });
    }
  }
  const tripRows = await db.insert(trips).values(tripValues).returning();
  const passengers = createdUsers.filter((user) => user.role === "PASSENGER");
  let soldByTrip = new Map<string, number>();
  const issuedTickets: (typeof tickets.$inferSelect)[] = [];
  for (let i = 0; i < 24; i++) {
    const passenger = passengers[i % passengers.length];
    const trip = tripRows[(i * 3 + 2) % tripRows.length];
    const routeIndex = routeRows.findIndex((route) => route.id === trip.routeId);
    const config = routeData[routeIndex];
    const from = station(config.codes[0]);
    const to = station(config.codes.at(-1)!);
    const fare = await db.select().from(fareRules).where(sql`${fareRules.routeId} = ${trip.routeId} and ${fareRules.originStationId} = ${from.id} and ${fareRules.destinationStationId} = ${to.id}`).limit(1);
    const quantity = i % 5 === 0 ? 2 : 1;
    const total = Number(fare[0].amount) * quantity;
    const createdAt = new Date(Date.now() - (24 - i) * 7_200_000);
    const bookingRows = await db.insert(bookings).values({ reference: reference("BK"), passengerId: passenger.id, tripId: trip.id, originStationId: from.id, destinationStationId: to.id, quantity, totalAmount: total.toFixed(2), status: "CONFIRMED", paymentStatus: "PAID", confirmedAt: createdAt, createdAt, updatedAt: createdAt }).returning();
    const booking = bookingRows[0];
    const travellerRows = await db.insert(bookingPassengers).values(Array.from({ length: quantity }, (_, q) => ({ bookingId: booking.id, fullName: q === 0 ? `${passenger.firstName} ${passenger.lastName}` : `${firstNames[(i + q + 4) % 30]} ${lastNames[(i + q + 7) % 30]}`, seatLabel: `A${(soldByTrip.get(trip.id) ?? 0) + q + 1}` }))).returning();
    for (const traveller of travellerRows) {
      const ticketId = randomUUID();
      const qr = createQrCredentials(ticketId);
      const inserted = await db.insert(tickets).values({ id: ticketId, reference: reference("STTS"), bookingId: booking.id, bookingPassengerId: traveller.id, tripId: trip.id, passengerName: traveller.fullName, fare: (total / quantity).toFixed(2), qrTokenHash: qr.hash, qrNonce: qr.nonce, status: "ACTIVE", departureAt: trip.departureAt, validUntil: new Date(trip.arrivalAt.getTime() + 14_400_000), createdAt }).returning();
      issuedTickets.push(inserted[0]);
    }
    await db.insert(payments).values({ bookingId: booking.id, reference: `SEED-PAY-${String(i + 1).padStart(4, "0")}`, amount: total.toFixed(2), status: "SUCCESS", gateway: "SEED_SAMPLE", channel: i % 2 ? "card" : "bank_transfer", paidAt: createdAt, verifiedAt: createdAt, createdAt, gatewayResponse: { demonstration: true, description: "Illustrative seed record; not a Paystack transaction." } });
    soldByTrip.set(trip.id, (soldByTrip.get(trip.id) ?? 0) + quantity);
  }
  for (const [tripId, soldSeats] of soldByTrip) await db.update(trips).set({ soldSeats }).where(sql`${trips.id} = ${tripId}`);
  const failedBooking = await db.insert(bookings).values({ reference: reference("BK"), passengerId: passengers[0].id, tripId: tripRows[1].id, originStationId: routeRows[0].originStationId, destinationStationId: routeRows[0].destinationStationId, quantity: 1, totalAmount: "1500.00", status: "CANCELLED", paymentStatus: "FAILED", cancelledAt: new Date(Date.now() - 86_400_000), createdAt: new Date(Date.now() - 86_400_000) }).returning();
  const failedPayment = await db.insert(payments).values({ bookingId: failedBooking[0].id, reference: "SEED-FAILED-0001", amount: "1500.00", status: "FAILED", gateway: "SEED_SAMPLE", gatewayResponse: { demonstration: true, reason: "Illustrative declined transaction" } }).returning();
  const successfulPayment = await db.select().from(payments).where(sql`${payments.reference} = 'SEED-PAY-0001'`).limit(1);
  await db.insert(refunds).values({ paymentId: successfulPayment[0].id, bookingId: successfulPayment[0].bookingId, reference: "SEED-REFUND-0001", amount: successfulPayment[0].amount, reason: "Illustrative duplicate traveller correction", status: "PROCESSED", processedAt: new Date() });
  await db.update(payments).set({ status: "REFUNDED" }).where(sql`${payments.id} = ${successfulPayment[0].id}`);
  await db.update(bookings).set({ paymentStatus: "REFUNDED" }).where(sql`${bookings.id} = ${successfulPayment[0].bookingId}`);
  await db.update(tickets).set({ status: "REFUNDED" }).where(sql`${tickets.bookingId} = ${successfulPayment[0].bookingId}`);

  const inspectors = createdUsers.filter((user) => user.role === "INSPECTOR");
  for (let i = 0; i < 8; i++) {
    const ticket = issuedTickets[i];
    await db.insert(ticketValidations).values({ ticketId: ticket.id, inspectorId: inspectors[i % inspectors.length].id, result: "VALID", reason: "Ticket authenticated, paid and valid for the dated journey.", location: i % 2 ? "Central Interchange" : "Marina Central", scannedAt: new Date(Date.now() - i * 3_600_000) });
    await db.update(tickets).set({ status: "USED", usedAt: new Date(Date.now() - i * 3_600_000) }).where(sql`${tickets.id} = ${ticket.id}`);
    if (i < 3) await db.insert(ticketValidations).values({ ticketId: ticket.id, inspectorId: inspectors[(i + 1) % inspectors.length].id, result: "ALREADY_USED", reason: "This single-use ticket was previously validated.", location: "Oshodi Interchange", scannedAt: new Date(Date.now() - i * 3_000_000) });
  }
  await db.insert(systemSettings).values([
    { key: "reservation_minutes", value: "15", description: "Minutes an unpaid booking holds temporary seat capacity." },
    { key: "ticket_grace_hours", value: "4", description: "Hours after scheduled arrival during which a ticket may be inspected." },
    { key: "authority_name", value: "Metropolitan Transport Authority", description: "Public authority name displayed on tickets and reports." },
  ]);
  await db.insert(auditLogs).values({ userId: byEmail.get("admin@stts.demo")!.id, action: "SEED_DATABASE", entity: "SYSTEM", metadata: { demonstration: true, records: "Users, network, trips, fares and illustrative transactions" } });
  return { seeded: true, users: createdUsers.length, trips: tripRows.length, tickets: issuedTickets.length };
}

export async function ensureSeeded() {
  const globalForSeed = globalThis as typeof globalThis & { __sttsSeed?: Promise<unknown> };
  if (!globalForSeed.__sttsSeed) globalForSeed.__sttsSeed = seedDatabase().catch((error) => { globalForSeed.__sttsSeed = undefined; throw error; });
  return globalForSeed.__sttsSeed;
}

if (process.argv[1]?.endsWith("seed.ts")) {
  seedDatabase().then((result) => { console.log(result); return pool.end(); }).catch((error) => { console.error(error); process.exit(1); });
}
