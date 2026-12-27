export type TicketRuleInput = {
  status: "PENDING" | "ACTIVE" | "USED" | "EXPIRED" | "CANCELLED" | "REFUNDED";
  paymentStatus: "UNPAID" | "PENDING" | "PAID" | "FAILED" | "REFUNDED";
  bookingStatus: "PENDING" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
  usedAt: Date | null;
  validUntil: Date;
  departureAt: Date;
  hasSuccessfulValidation: boolean;
};
export type TicketRuleResult = { result: "VALID" | "INVALID" | "ALREADY_USED" | "EXPIRED" | "UNPAID" | "CANCELLED" | "REFUNDED"; reason: string };

export function toKobo(amount: number | string) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) throw new Error("Amount must be a positive finite NGN value.");
  return Math.round((value + Number.EPSILON) * 100);
}

export function fareTotal(unitFare: number | string, quantity: number) {
  const fare = Number(unitFare);
  if (!Number.isFinite(fare) || fare <= 0 || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) throw new Error("Invalid fare or ticket quantity.");
  return Math.round((fare * quantity + Number.EPSILON) * 100) / 100;
}

export function seatAvailability(capacity: number, sold: number, reserved: number) {
  if (![capacity, sold, reserved].every((value) => Number.isInteger(value) && value >= 0) || capacity < 1) throw new Error("Capacity values must be non-negative integers.");
  return Math.max(0, capacity - sold - reserved);
}

export function evaluateTicket(ticket: TicketRuleInput, now = new Date()): TicketRuleResult {
  if (ticket.status === "REFUNDED" || ticket.paymentStatus === "REFUNDED") return { result: "REFUNDED", reason: "This ticket has been refunded and cannot be accepted." };
  if (ticket.status === "CANCELLED" || ticket.bookingStatus === "CANCELLED") return { result: "CANCELLED", reason: "This ticket or its booking has been cancelled." };
  if (ticket.status === "PENDING" || ticket.paymentStatus !== "PAID") return { result: "UNPAID", reason: "No confirmed successful payment is attached to this ticket." };
  if (ticket.status === "USED" || ticket.usedAt || ticket.hasSuccessfulValidation) return { result: "ALREADY_USED", reason: "This single-use ticket has a previous successful validation." };
  if (ticket.status === "EXPIRED" || ticket.validUntil <= now) return { result: "EXPIRED", reason: "The journey validity window has ended." };
  if (ticket.status !== "ACTIVE") return { result: "INVALID", reason: "The ticket is not in an active state." };
  if (now < new Date(ticket.departureAt.getTime() - 2 * 3_600_000)) return { result: "INVALID", reason: "This ticket is not yet within its inspection window (two hours before departure)." };
  return { result: "VALID", reason: "Authentic paid ticket. Valid for this dated journey; now marked as used." };
}

export function schedulesOverlap(a: { days: number[]; departure: string; arrival: string }, b: { days: number[]; departure: string; arrival: string }) {
  return a.days.some((day) => b.days.includes(day)) && a.departure < b.arrival && a.arrival > b.departure;
}
