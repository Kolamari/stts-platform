import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookingPassengers, bookings, payments, tickets, trips, vehicles } from "@/db/schema";
import { HttpError } from "@/lib/auth";
import { createQrCredentials, reference } from "@/lib/ticket";
import { money } from "@/lib/api";
import { toKobo } from "@/lib/rules";
import { numericSetting } from "@/lib/settings";

export async function settleSuccessfulPayment(input: {
  bookingId: string;
  paymentReference: string;
  amountKobo: number;
  currency: string;
  channel?: string;
  gatewayResponse?: Record<string, unknown>;
}) {
  const graceHours = await numericSetting("ticket_grace_hours", 4, 1, 24);
  return db.transaction(async (tx) => {
    const paymentRows = await tx.select().from(payments).where(eq(payments.reference, input.paymentReference)).for("update");
    const payment = paymentRows[0];
    if (!payment || payment.bookingId !== input.bookingId) throw new HttpError(404, "PAYMENT_NOT_FOUND", "The payment reference does not match this booking.");
    const bookingRows = await tx.select().from(bookings).where(eq(bookings.id, input.bookingId)).for("update");
    const booking = bookingRows[0];
    if (!booking) throw new HttpError(404, "BOOKING_NOT_FOUND", "Booking not found.");
    if (input.currency !== "NGN") throw new HttpError(422, "INVALID_CURRENCY", "Only NGN payments are accepted.");
    if (input.amountKobo !== toKobo(booking.totalAmount)) {
      await tx.update(payments).set({ status: "FAILED", gatewayResponse: input.gatewayResponse, updatedAt: new Date() }).where(eq(payments.id, payment.id));
      throw new HttpError(422, "AMOUNT_MISMATCH", "The verified amount does not match the authoritative booking total.");
    }
    if (booking.status === "CONFIRMED") {
      if (payment.status !== "SUCCESS") await tx.update(payments).set({ status: "SUCCESS", paidAt: new Date(), verifiedAt: new Date(), channel: input.channel ?? payment.channel, gatewayResponse: input.gatewayResponse, updatedAt: new Date() }).where(eq(payments.id, payment.id));
      return { bookingId: booking.id, reference: booking.reference, alreadyProcessed: true };
    }
    if (booking.status === "CANCELLED" || booking.status === "EXPIRED") throw new HttpError(409, "BOOKING_CLOSED", "This booking reservation has closed. Contact STTS support before travelling.");
    const tripRows = await tx.select().from(trips).where(eq(trips.id, booking.tripId)).for("update");
    const trip = tripRows[0];
    if (!trip || trip.status === "CANCELLED") throw new HttpError(409, "TRIP_UNAVAILABLE", "The trip is no longer available.");
    const vehicleRows = await tx.select().from(vehicles).where(eq(vehicles.id, trip.vehicleId));
    const vehicle = vehicleRows[0];
    if (!vehicle || trip.soldSeats + booking.quantity > vehicle.capacity) throw new HttpError(409, "CAPACITY_EXCEEDED", "The vehicle capacity would be exceeded.");
    const travellers = await tx.select().from(bookingPassengers).where(eq(bookingPassengers.bookingId, booking.id));
    if (travellers.length !== booking.quantity) throw new HttpError(409, "BOOKING_INCOMPLETE", "Traveller records are incomplete.");
    const existing = await tx.select({ id: tickets.id }).from(tickets).where(eq(tickets.bookingId, booking.id)).limit(1);
    if (!existing.length) {
      const unitFare = money(Number(booking.totalAmount) / booking.quantity);
      for (const traveller of travellers) {
        const ticketId = randomUUID();
        const qr = createQrCredentials(ticketId);
        await tx.insert(tickets).values({
          id: ticketId,
          reference: reference("STTS"),
          bookingId: booking.id,
          bookingPassengerId: traveller.id,
          tripId: trip.id,
          passengerName: traveller.fullName,
          fare: unitFare.toFixed(2),
          qrTokenHash: qr.hash,
          qrNonce: qr.nonce,
          status: "ACTIVE",
          departureAt: trip.departureAt,
          validUntil: new Date(trip.arrivalAt.getTime() + graceHours * 3_600_000),
        });
      }
    }
    await tx.update(trips).set({
      reservedSeats: sql`greatest(0, ${trips.reservedSeats} - ${booking.quantity})`,
      soldSeats: sql`${trips.soldSeats} + ${booking.quantity}`,
      updatedAt: new Date(),
    }).where(and(eq(trips.id, trip.id), eq(trips.status, trip.status)));
    await tx.update(bookings).set({ status: "CONFIRMED", paymentStatus: "PAID", confirmedAt: new Date(), expiresAt: null, updatedAt: new Date() }).where(eq(bookings.id, booking.id));
    await tx.update(payments).set({
      status: "SUCCESS",
      paidAt: new Date(),
      verifiedAt: new Date(),
      channel: input.channel ?? payment.channel,
      gatewayResponse: input.gatewayResponse,
      updatedAt: new Date(),
    }).where(eq(payments.id, payment.id));
    return { bookingId: booking.id, reference: booking.reference, alreadyProcessed: false };
  });
}
