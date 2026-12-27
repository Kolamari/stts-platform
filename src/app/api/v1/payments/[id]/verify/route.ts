import { eq, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { bookings, payments } from "@/db/schema";
import { settleSuccessfulPayment } from "@/lib/booking";
import { audit, data, run } from "@/lib/api";
import { HttpError, requireUser } from "@/lib/auth";

type Context = { params: Promise<{ id: string }> };
export async function POST(request: Request, context: Context) {
  return run(async () => {
    const { id } = await context.params;
    const user = await requireUser(["PASSENGER", "ADMIN"]);
    const rows = await db.select({ payment: payments, booking: bookings }).from(payments).innerJoin(bookings, eq(bookings.id, payments.bookingId)).where(z.string().uuid().safeParse(id).success ? or(eq(payments.reference, id), eq(payments.id, id)) : eq(payments.reference, id)).limit(1);
    const row = rows[0];
    if (!row) throw new HttpError(404, "PAYMENT_NOT_FOUND", "Payment not found.");
    if (user.role === "PASSENGER" && row.booking.passengerId !== user.id) throw new HttpError(403, "FORBIDDEN", "You can only verify your own payments.");
    if (row.payment.status === "SUCCESS") return data({ verified: true, status: "SUCCESS", bookingReference: row.booking.reference });
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) throw new HttpError(503, "PAYMENT_NOT_CONFIGURED", "Paystack verification is not configured; the booking remains unpaid.");
    const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(row.payment.reference)}`, { headers: { Authorization: `Bearer ${secret}` }, cache: "no-store" });
    const payload = await response.json() as { status: boolean; message?: string; data?: { status: string; reference: string; amount: number; currency: string; channel?: string } };
    if (!response.ok || !payload.status || !payload.data) throw new HttpError(502, "VERIFICATION_UNAVAILABLE", payload.message ?? "Paystack verification is temporarily unavailable. No ticket has been issued.");
    if (payload.data.status !== "success") {
      await db.update(payments).set({ status: payload.data.status === "failed" ? "FAILED" : "PENDING", gatewayResponse: payload.data, updatedAt: new Date() }).where(eq(payments.id, row.payment.id));
      throw new HttpError(402, "PAYMENT_NOT_SUCCESSFUL", "Paystack has not confirmed this payment as successful.");
    }
    const settled = await settleSuccessfulPayment({ bookingId: row.booking.id, paymentReference: row.payment.reference, amountKobo: payload.data.amount, currency: payload.data.currency, channel: payload.data.channel, gatewayResponse: payload.data });
    await audit(user.id, "VERIFY_PAYMENT", "PAYMENT", row.payment.id, { reference: row.payment.reference, amountKobo: payload.data.amount }, request);
    return data({ verified: true, status: "SUCCESS", ...settled });
  });
}
