import type { ReactNode } from "react";
import PortalShell, { type NavItem } from "@/components/portal-shell";
import { pageUser } from "@/lib/page-auth";
const nav: NavItem[] = [{ href: "/operator", label: "Dashboard", icon: "dashboard" }, { href: "/operator/vehicles", label: "Assigned vehicles", icon: "vehicles" }, { href: "/operator/trips", label: "Assigned trips", icon: "bookings" }, { href: "/operator/profile", label: "Profile", icon: "profile" }];
export const dynamic = "force-dynamic";
export default async function OperatorLayout({ children }: { children: ReactNode }) { return <PortalShell user={await pageUser("OPERATOR", "/operator")} nav={nav}>{children}</PortalShell>; }
