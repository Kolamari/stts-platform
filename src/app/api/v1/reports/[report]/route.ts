import { z } from "zod";
import { data, run } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getReportData } from "@/lib/reports";
import { excelReport, pdfReport, reportRows } from "@/lib/exports";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ report: string }> };
const allowed = ["dashboard", "revenue", "tickets", "routes", "transport", "validation", "export"];

function filtersFrom(request: Request) {
  const query = new URL(request.url).searchParams;
  const to = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
  return z.object({ from: z.string().date(), to: z.string().date(), category: z.enum(["BUS", "TRAIN"]).optional() }).parse({ from: query.get("from") ?? from, to: query.get("to") ?? to, category: query.get("category") ?? undefined });
}

export async function GET(request: Request, context: Context) {
  return run(async () => {
    const { report } = await context.params;
    await requireUser(["ADMIN", "MANAGEMENT"]);
    if (!allowed.includes(report)) return data({ message: "Report not found" }, 404);
    const filters = filtersFrom(request);
    const reportData = await getReportData(filters);
    if (report === "export") {
      const format = new URL(request.url).searchParams.get("format") ?? "pdf";
      const date = new Date().toISOString().slice(0, 10);
      if (format === "xls") return new Response(excelReport(reportData), { headers: { "Content-Type": "application/vnd.ms-excel; charset=utf-8", "Content-Disposition": `attachment; filename="STTS-route-report-${date}.xls"` } });
      if (format === "csv") {
        const csv = ["Route,Transport,Tickets,Bookings,Revenue NGN", ...reportRows(reportData).map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))].join("\n");
        return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="STTS-route-report-${date}.csv"` } });
      }
      return new Response(new Uint8Array(pdfReport(reportData)), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="STTS-route-report-${date}.pdf"` } });
    }
    return data(reportData);
  });
}
