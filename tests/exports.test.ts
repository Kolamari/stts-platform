import { describe, expect, it } from "vitest";
import { excelReport, pdfReport } from "@/lib/exports";
import type { ReportData } from "@/lib/reports";

const report: ReportData = { filters: { from: "2026-01-01", to: "2026-01-31", category: "BUS" }, generatedAt: new Date("2026-02-01T08:00:00Z"), summary: { revenue: 3000, bookings: 2, tickets: 3, passengers: 10, newPassengers: 2, paymentSuccessRate: 80 }, daily: [], transport: [], routes: [{ id: "r1", name: "Central – Airport", category: "BUS", revenue: 3000, tickets: 3, bookings: 2 }], payments: [], validations: [], recentPayments: [] };
describe("report exports", () => {
  it("creates a valid PDF signature with filters and successful-only note", () => { const pdf = pdfReport(report); expect(pdf.subarray(0, 5).toString()).toBe("%PDF-"); const content = pdf.toString("binary"); expect(content).toContain("2026-01-01 to 2026-01-31"); expect(content).toContain("MediaBox [0 0 595 842]"); expect(content).toContain("Only backend-verified successful payments"); });
  it("creates an Excel SpreadsheetML workbook with typed numeric cells", () => { const excel = excelReport(report); expect(excel).toContain("Excel.Sheet"); expect(excel).toContain("Central"); expect(excel).toContain('ss:Type="Number"'); expect(excel).toContain("NGN 3,000.00"); });
});
