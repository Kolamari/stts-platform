import type { ReactNode } from "react";
import PortalShell, { type NavItem } from "@/components/portal-shell";
import { pageUser } from "@/lib/page-auth";

const nav: NavItem[] = [
  { href: "/app", label: "Overview", icon: "dashboard" }, { href: "/app/book", label: "Book a journey", icon: "book" },
  { href: "/app/tickets", label: "My tickets", icon: "ticket" }, { href: "/app/bookings", label: "Booking history", icon: "bookings" },
  { href: "/app/payments", label: "Payment history", icon: "payments" }, { href: "/app/profile", label: "Profile", icon: "profile" },
];
export const dynamic = "force-dynamic";
export default async function PassengerLayout({ children }: { children: ReactNode }) { const user = await pageUser("PASSENGER", "/app"); return <PortalShell user={user} nav={nav}>{children}</PortalShell>; }
