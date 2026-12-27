import type { ReactNode } from "react";
import PortalShell, { type NavItem } from "@/components/portal-shell";
import { pageUser } from "@/lib/page-auth";
const nav: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: "dashboard" }, { href: "/admin/passengers", label: "Passengers", icon: "users" }, { href: "/admin/staff", label: "Staff", icon: "users" },
  { href: "/admin/inspectors", label: "Inspectors", icon: "scanner" }, { href: "/admin/operators", label: "Operators", icon: "vehicles" }, { href: "/admin/management", label: "Management accounts", icon: "users" },
  { href: "/admin/transport-types", label: "Transport types", icon: "routes" }, { href: "/admin/vehicles", label: "Vehicles", icon: "vehicles" }, { href: "/admin/stations", label: "Stations & terminals", icon: "routes" },
  { href: "/admin/routes", label: "Routes", icon: "routes" }, { href: "/admin/route-stops", label: "Route stops", icon: "routes" }, { href: "/admin/schedules", label: "Schedules", icon: "bookings" },
  { href: "/admin/trips", label: "Trips", icon: "bookings" }, { href: "/admin/fares", label: "Fare management", icon: "payments" }, { href: "/admin/bookings", label: "Bookings", icon: "bookings" },
  { href: "/admin/tickets", label: "Tickets", icon: "ticket" }, { href: "/admin/payments", label: "Payments", icon: "payments" }, { href: "/admin/refunds", label: "Refund records", icon: "payments" },
  { href: "/admin/validations", label: "QR validation logs", icon: "scanner" }, { href: "/admin/reports", label: "Reports", icon: "reports" }, { href: "/admin/audit", label: "Audit logs", icon: "history" }, { href: "/admin/settings", label: "Settings", icon: "settings" },
];
export const dynamic = "force-dynamic";
export default async function AdminLayout({ children }: { children: ReactNode }) { return <PortalShell user={await pageUser("ADMIN", "/admin")} nav={nav}>{children}</PortalShell>; }
