import type { ReactNode } from "react";
import PortalShell, { type NavItem } from "@/components/portal-shell";
import { pageUser } from "@/lib/page-auth";
const nav: NavItem[] = [{ href: "/inspector", label: "Dashboard", icon: "dashboard" }, { href: "/inspector/scanner", label: "QR scanner", icon: "scanner" }, { href: "/inspector/history", label: "Validation history", icon: "history" }, { href: "/inspector/profile", label: "Profile", icon: "profile" }];
export const dynamic = "force-dynamic";
export default async function InspectorLayout({ children }: { children: ReactNode }) { return <PortalShell user={await pageUser("INSPECTOR", "/inspector")} nav={nav}>{children}</PortalShell>; }
