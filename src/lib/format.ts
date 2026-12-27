export const ngn = (value: number | string) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(Number(value));
export const shortDate = (value: string | Date) => new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
export const time = (value: string | Date) => new Intl.DateTimeFormat("en-NG", { hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date(value));
export const dateInput = (date = new Date()) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
};
export const roleHome = (role: string) => role === "PASSENGER" ? "/app" : role === "INSPECTOR" ? "/inspector" : role === "OPERATOR" ? "/operator" : role === "MANAGEMENT" ? "/management" : "/admin";
