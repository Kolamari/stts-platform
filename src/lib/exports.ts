import "server-only";
import type { ReportData } from "@/lib/reports";

const escapeXml = (value: unknown) => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const plainMoney = (value: unknown) => `NGN ${Number(value ?? 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function reportRows(report: ReportData) {
  return report.routes.map((row) => [String(row.name), String(row.category), Number(row.tickets), Number(row.bookings), plainMoney(row.revenue)]);
}

export function excelReport(report: ReportData) {
  const headers = ["Route", "Transport", "Tickets", "Bookings", "Confirmed revenue"];
  const meta = [["Smart Transport Ticketing System"], ["Route performance report"], [`Generated: ${new Date(report.generatedAt).toISOString()}`], [`Range: ${report.filters.from} to ${report.filters.to}`], [`Transport filter: ${report.filters.category ?? "All"}`], []];
  const rows = [...meta, headers, ...reportRows(report)];
  const xmlRows = rows.map((row) => `<Row>${row.map((cell) => `<Cell><Data ss:Type="${typeof cell === "number" ? "Number" : "String"}">${escapeXml(cell)}</Data></Cell>`).join("")}</Row>`).join("");
  return `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><DocumentProperties xmlns="urn:schemas-microsoft-com:office:office"><Title>STTS Route Performance</Title></DocumentProperties><Worksheet ss:Name="Route performance"><Table>${xmlRows}</Table></Worksheet></Workbook>`;
}

function pdfEscape(text: string) {
  return text.replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)").replace(/[^\x20-\x7E]/g, "-");
}

export function pdfReport(report: ReportData) {
  const lines = [
    "SMART TRANSPORT TICKETING SYSTEM", "ROUTE PERFORMANCE REPORT", `Generated: ${new Date(report.generatedAt).toISOString()}`,
    `Period: ${report.filters.from} to ${report.filters.to}   Transport: ${report.filters.category ?? "All"}`,
    `Confirmed revenue: ${plainMoney(report.summary.revenue)}   Tickets: ${report.summary.tickets}   Bookings: ${report.summary.bookings}`,
    "", "ROUTE / TRANSPORT / TICKETS / BOOKINGS / REVENUE",
    ...report.routes.slice(0, 28).map((row) => `${String(row.name).slice(0, 43)} | ${row.category} | ${row.tickets} | ${row.bookings} | ${plainMoney(row.revenue)}`),
    "", "Only backend-verified successful payments attached to confirmed bookings are counted as revenue.",
  ];
  const content = ["BT", "/F1 16 Tf", "50 790 Td", `(${pdfEscape(lines[0])}) Tj`, "/F1 12 Tf", "0 -26 Td", ...lines.slice(1).flatMap((line) => [`(${pdfEscape(line)}) Tj`, "0 -20 Td"]), "ET"].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n `).join("\n")}\ntrailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "binary");
}
