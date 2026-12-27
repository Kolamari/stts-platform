import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookings, payments, refunds, tickets, trips } from "@/db/schema";
import { audit, data, run } from "@/lib/api";
import { HttpError, requireUser } from "@/lib/auth";
import { reference } from "@/lib/ticket";

type Context = { params: Promise<{ id: string }> };
export async function POST(request: Request, context: Context) {
  return run(async () => {
    const { id } = await context.params;
    const user = await requireUser(["PASSENGER", "ADMIN"]);
    const result = await db.transaction(async (tx) => {
      const rows = await tx.select().from(bookings).where(eq(bookings.id, id)).for("update");
      const booking = rows[0];
      if (!booking) throw new HttpError(404, "BOOKING_NOT_FOUND", "Booking not found.");
      if (user.role === "PASSENGER" && booking.passengerId !== user.id) throw new HttpError(403, "FORBIDDEN", "You can only cancel your own bookings.");
      if (["CANCELLED", "EXPIRED"].includes(booking.status)) throw new HttpError(409, "BOOKING_CLOSED", "This booking is already closed.");
      if (booking.status === "CONFIRMED" && user.role !== "ADMIN") throw new HttpError(409, "REFUND_REVIEW_REQUIRED", "Paid bookings require an administrator refund review.");
      if (booking.status === "PENDING") await tx.update(trips).set({ reservedSeats: sql`greatest(0, ${trips.reservedSeats} - ${booking.quantity})` }).where(eq(trips.id, booking.tripId));
      else {
        await tx.update(trips).set({ soldSeats: sql`greatest(0, ${trips.soldSeats} - ${booking.quantity})` }).where(eq(trips.id, booking.tripId));
        await tx.update(tickets).set({ status: "CANCELLED", updatedAt: new Date() }).where(eq(tickets.bookingId, booking.id));
        const paid = await tx.select().from(payments).where(eq(payments.bookingId, booking.id));
        for (const payment of paid.filter((item) => item.status === "SUCCESS")) await tx.insert(refunds).values({ paymentId: payment.id, bookingId: booking.id, reference: reference("RF"), amount: payment.amount, reason: "Administrator cancellation; refund awaiting gateway processing.", status: "PENDING" });
      }
      await tx.update(bookings).set({ status: "CANCELLED", cancelledAt: new Date(), updatedAt: new Date() }).where(eq(bookings.id, booking.id));
      return booking;
    });
    await audit(user.id, "CANCEL_BOOKING", "BOOKING", id, { previousStatus: result.status }, request);
    return data({ cancelled: true, refundReview: result.status === "CONFIRMED" });
  });
}
