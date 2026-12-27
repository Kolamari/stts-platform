import { eq } from "drizzle-orm";
import { db } from "@/db";
import { bookings, tickets } from "@/db/schema";
import { run } from "@/lib/api";
import { HttpError, requireUser } from "@/lib/auth";
import { qrSvg, rebuildQrToken } from "@/lib/ticket";

type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  return run(async () => {
    const { id } = await context.params;
    const user = await requireUser(["PASSENGER", "ADMIN"]);
    const rows = await db.select({ ticket: tickets, booking: bookings }).from(tickets).innerJoin(bookings, eq(bookings.id, tickets.bookingId)).where(eq(tickets.id, id)).limit(1);
    if (!rows[0]) throw new HttpError(404, "TICKET_NOT_FOUND", "Ticket not found.");
    if (user.role === "PASSENGER" && rows[0].booking.passengerId !== user.id) throw new HttpError(403, "FORBIDDEN", "You can only access your own ticket QR code.");
    if (rows[0].ticket.status !== "ACTIVE") throw new HttpError(409, "TICKET_NOT_ACTIVE", "Only active tickets display a validation QR code.");
    const token = rebuildQrToken(rows[0].ticket.id, rows[0].ticket.qrNonce);
    if (new URL(_request.url).searchParams.get("format") === "json") return Response.json({ success: true, data: { token } }, { headers: { "Cache-Control": "private, no-store" } });
    const svg = await qrSvg(token);
    return new Response(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  });
}
