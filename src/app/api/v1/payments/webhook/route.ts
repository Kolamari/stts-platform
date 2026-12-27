import { createHash, createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { payments, webhookEvents } from "@/db/schema";
import { settleSuccessfulPayment } from "@/lib/booking";
import { data, run } from "@/lib/api";
import { HttpError, secureCompare } from "@/lib/auth";

export async function POST(request: Request) {
  return run(async () => {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) throw new HttpError(503, "WEBHOOK_NOT_CONFIGURED", "Paystack webhook secret is not configured.");
    const raw = await request.text();
    const signature = request.headers.get("x-paystack-signature") ?? "";
    const expected = createHmac("sha512", secret).update(raw).digest("hex");
    if (!signature || !secureCompare(signature, expected)) throw new HttpError(401, "INVALID_SIGNATURE", "Webhook signature validation failed.");
    const event = JSON.parse(raw) as { event: string; data: { id?: number; reference?: string; amount?: number; currency?: string; channel?: string; status?: string } };
    const eventKey = `${event.event}:${event.data.id ?? event.data.reference ?? createHash("sha256").update(raw).digest("hex")}`;
    const inserted = await db.insert(webhookEvents).values({ eventKey, eventType: event.event, payloadHash: createHash("sha256").update(raw).digest("hex") }).onConflictDoNothing().returning();
    if (!inserted.length) {
      const previous = await db.select().from(webhookEvents).where(eq(webhookEvents.eventKey, eventKey)).limit(1);
      if (previous[0]?.processedAt) return data({ received: true, duplicate: true });
    }
    if (event.event === "charge.success") {
      if (!event.data.reference) throw new HttpError(422, "REFERENCE_REQUIRED", "Webhook payment reference is missing.");
      const found = await db.select().from(payments).where(eq(payments.reference, event.data.reference)).limit(1);
      if (!found[0]) throw new HttpError(404, "PAYMENT_NOT_FOUND", "No STTS payment matches this reference.");
      await settleSuccessfulPayment({ bookingId: found[0].bookingId, paymentReference: found[0].reference, amountKobo: Number(event.data.amount), currency: String(event.data.currency), channel: event.data.channel, gatewayResponse: event.data });
    }
    await db.update(webhookEvents).set({ processedAt: new Date() }).where(eq(webhookEvents.eventKey, eventKey));
    return data({ received: true });
  });
}
