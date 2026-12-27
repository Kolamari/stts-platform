import type { ReactNode } from "react";
import PortalShell, { type NavItem } from "@/components/portal-shell";
import { pageUser } from "@/lib/page-auth";
const nav: NavItem[] = [{ href: "/management", label: "Executive dashboard", icon: "dashboard" }, { href: "/management#revenue", label: "Revenue reports", icon: "reports" }, { href: "/management#routes", label: "Route performance", icon: "routes" }, { href: "/management#payments", label: "Payment reports", icon: "payments" }, { href: "/management#validation", label: "QR statistics", icon: "scanner" }];
export const dynamic = "force-dynamic";
export default async function ManagementLayout({ children }: { children: ReactNode }) { return <PortalShell user={await pageUser("MANAGEMENT", "/management")} nav={nav}>{children}</PortalShell>; }
