import { describe, expect, it } from "vitest";
import { evaluateTicket, fareTotal, schedulesOverlap, seatAvailability, toKobo, type TicketRuleInput } from "@/lib/rules";

const departure = new Date("2026-06-20T10:00:00Z");
const valid: TicketRuleInput = { status: "ACTIVE", paymentStatus: "PAID", bookingStatus: "CONFIRMED", usedAt: null, validUntil: new Date("2026-06-20T18:00:00Z"), departureAt: departure, hasSuccessfulValidation: false };
const now = new Date("2026-06-20T09:00:00Z");

describe("authoritative fare and payment arithmetic", () => {
  it("converts NGN to kobo without trusting decimal representation", () => { expect(toKobo("1500.00")).toBe(150000); expect(toKobo(0.29)).toBe(29); });
  it("rejects negative, zero and non-numeric amounts", () => { expect(() => toKobo(-1)).toThrow(); expect(() => toKobo(0)).toThrow(); expect(() => toKobo("bad")).toThrow(); });
  it("calculates multi-traveller totals and preserves decimal kobo", () => { expect(fareTotal("1250.50", 3)).toBe(3751.5); expect(fareTotal(500, 1)).toBe(500); });
  it("rejects invalid quantities", () => { expect(() => fareTotal(500, 0)).toThrow(); expect(() => fareTotal(500, 1.5)).toThrow(); expect(() => fareTotal(500, 11)).toThrow(); });
});

describe("capacity reservations", () => {
  it("subtracts both sold and temporarily reserved seats", () => { expect(seatAvailability(50, 30, 10)).toBe(10); });
  it("never advertises negative availability", () => { expect(seatAvailability(2, 2, 1)).toBe(0); });
  it("rejects corrupted counters", () => { expect(() => seatAvailability(50, -1, 0)).toThrow(); expect(() => seatAvailability(50, 1.2, 0)).toThrow(); });
});

describe("online ticket state transitions", () => {
  it("accepts a paid active ticket inside its inspection window", () => { expect(evaluateTicket(valid, now).result).toBe("VALID"); });
  it.each([{ status: "PENDING", paymentStatus: "UNPAID" }, { status: "ACTIVE", paymentStatus: "FAILED" }] as const)("rejects unpaid ticket %#", (patch) => { expect(evaluateTicket({ ...valid, ...patch }, now).result).toBe("UNPAID"); });
  it("rejects used tickets and duplicate successful validations", () => { expect(evaluateTicket({ ...valid, status: "USED", usedAt: now }, now).result).toBe("ALREADY_USED"); expect(evaluateTicket({ ...valid, hasSuccessfulValidation: true }, now).result).toBe("ALREADY_USED"); });
  it("rejects expired tickets", () => { expect(evaluateTicket({ ...valid, validUntil: new Date("2026-06-20T08:00:00Z") }, now).result).toBe("EXPIRED"); });
  it("rejects cancelled tickets and bookings", () => { expect(evaluateTicket({ ...valid, status: "CANCELLED" }, now).result).toBe("CANCELLED"); expect(evaluateTicket({ ...valid, bookingStatus: "CANCELLED" }, now).result).toBe("CANCELLED"); });
  it("rejects refunded tickets and payments", () => { expect(evaluateTicket({ ...valid, status: "REFUNDED" }, now).result).toBe("REFUNDED"); expect(evaluateTicket({ ...valid, paymentStatus: "REFUNDED" }, now).result).toBe("REFUNDED"); });
  it("rejects presentation more than two hours before departure", () => { expect(evaluateTicket(valid, new Date("2026-06-20T07:59:00Z")).result).toBe("INVALID"); });
});

describe("recurring schedule assignment rules", () => {
  it("detects shared-day time overlap", () => { expect(schedulesOverlap({ days: [1, 2], departure: "08:00", arrival: "09:00" }, { days: [2], departure: "08:30", arrival: "09:30" })).toBe(true); });
  it("allows different days or adjacent services", () => { expect(schedulesOverlap({ days: [1], departure: "08:00", arrival: "09:00" }, { days: [1], departure: "09:00", arrival: "10:00" })).toBe(false); expect(schedulesOverlap({ days: [1], departure: "08:00", arrival: "09:00" }, { days: [2], departure: "08:00", arrival: "09:00" })).toBe(false); });
});
