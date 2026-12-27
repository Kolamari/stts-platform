import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { bookings, payments, users } from "@/db/schema";
import { audit, body, data, run } from "@/lib/api";
import { HttpError, requireUser } from "@/lib/auth";
import { releaseExpiredReservations } from "@/lib/journey";
import { toKobo } from "@/lib/rules";

export async function POST(request: Request) {
  return run(async () => {
    const user = await requireUser(["PASSENGER"]);
    const input = await body(request, z.object({ bookingId: z.string().uuid() }));
    await releaseExpiredReservations();
    const rows = await db.select({ booking: bookings, passenger: users }).from(bookings).innerJoin(users, eq(users.id, bookings.passengerId)).where(eq(bookings.id, input.bookingId)).limit(1);
    const row = rows[0];
    if (!row || row.booking.passengerId !== user.id) throw new HttpError(404, "BOOKING_NOT_FOUND", "Pending booking not found.");
    if (row.booking.status !== "PENDING" || !row.booking.expiresAt || row.booking.expiresAt <= new Date()) throw new HttpError(409, "RESERVATION_EXPIRED", "This reservation is no longer payable. Please search again.");
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) throw new HttpError(503, "PAYMENT_NOT_CONFIGURED", "Paystack is not configured in this environment. Add PAYSTACK_SECRET_KEY to enable live payment initialization; no payment has been simulated.");
    const paymentReference = `STTS-${row.booking.reference}-${Date.now()}`;
    const callbackUrl = `${new URL(request.url).origin}/payment/callback`;
    const gateway = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email: row.passenger.email.endsWith(".demo") ? (process.env.PAYSTACK_DEMO_EMAIL || "passenger.stts@gmail.com") : row.passenger.email, amount: toKobo(row.booking.totalAmount), currency: "NGN", reference: paymentReference, callback_url: callbackUrl, metadata: { bookingId: row.booking.id, bookingReference: row.booking.reference } }),
      cache: "no-store",
    });
    const payload = await gateway.json() as { status: boolean; message?: string; data?: { authorization_url: string; access_code: string; reference: string } };
    if (!gateway.ok || !payload.status || !payload.data) throw new HttpError(502, "PAYSTACK_INITIALIZATION_FAILED", payload.message ?? "Paystack could not initialize this transaction.");
    const inserted = await db.insert(payments).values({ bookingId: row.booking.id, reference: paymentReference, amount: row.booking.totalAmount, currency: "NGN", status: "INITIALIZED", gateway: "PAYSTACK", authorizationUrl: payload.data.authorization_url, accessCode: payload.data.access_code }).returning();
    await db.update(bookings).set({ paymentStatus: "PENDING", updatedAt: new Date() }).where(eq(bookings.id, row.booking.id));
    await audit(user.id, "INITIALIZE_PAYMENT", "PAYMENT", inserted[0].id, { bookingId: row.booking.id, reference: paymentReference }, request);
    return data({ paymentId: inserted[0].id, reference: paymentReference, authorizationUrl: payload.data.authorization_url, accessCode: payload.data.access_code, amount: row.booking.totalAmount, currency: "NGN" });
  });
}
