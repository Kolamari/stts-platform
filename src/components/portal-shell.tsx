"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  BarChart3,
  BookOpenCheck,
  BusFront,
  ChevronRight,
  CircleUserRound,
  ClipboardCheck,
  CreditCard,
  FileClock,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Route,
  ScanLine,
  Settings,
  Ticket,
  UsersRound,
  X,
} from "lucide-react";
import { Logo } from "@/components/ui";
import { api, json } from "@/lib/client";
import type { SessionUser } from "@/types";

export type NavItem = { href: string; label: string; icon: keyof typeof icons };

const icons = {
  dashboard: LayoutDashboard,
  book: BookOpenCheck,
  ticket: Ticket,
  bookings: FileClock,
  payments: CreditCard,
  profile: CircleUserRound,
  scanner: ScanLine,
  history: ClipboardCheck,
  vehicles: BusFront,
  routes: Route,
  users: UsersRound,
  reports: BarChart3,
  qr: QrCode,
  settings: Settings,
};

const roleLabels = {
  PASSENGER: "Passenger portal",
  INSPECTOR: "Inspector console",
  OPERATOR: "Operations console",
  ADMIN: "Administration",
  MANAGEMENT: "Executive intelligence",
};

export default function PortalShell({
  user,
  nav,
  children,
}: {
  user: SessionUser;
  nav: NavItem[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const logout = async () => {
    setLoggingOut(true);
    try {
      await api("/auth/logout", json("POST", {}));
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  const profileHref =
    user.role === "PASSENGER"
      ? "/app/profile"
      : user.role === "INSPECTOR"
        ? "/inspector/profile"
        : user.role === "OPERATOR"
          ? "/operator/profile"
          : user.role === "ADMIN"
            ? "/admin/settings"
            : "/management";

  const rootHref = `/${user.role === "PASSENGER" ? "app" : user.role.toLowerCase()}`;

  const navigation = (
    <>
      {nav.map((item) => {
        const Icon = icons[item.icon];
        const active =
          item.href === rootHref
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            style={{ color: active ? "#FFFFFF" : "#E2E8F0" }}
            className={`group flex items-center gap-3 rounded-md px-3 py-[11px] text-[12px] font-semibold transition-all ${
              active
                ? "bg-emerald text-white shadow-sm"
                : "text-[#E2E8F0] hover:bg-white/10 hover:text-white"
            }`}
          >
            <Icon
              size={17}
              strokeWidth={active ? 2.3 : 1.9}
              className="shrink-0 text-current"
            />
            <span>{item.label}</span>
            {active && <ChevronRight size={13} className="ml-auto" />}
          </Link>
        );
      })}
    </>
  );

  return (
    <div className="min-h-screen bg-cloud">
      <aside className="no-print fixed inset-y-0 left-0 z-40 hidden w-[246px] flex-col bg-transit-dark lg:flex">
        <div className="flex h-[82px] items-center border-b border-white/10 px-6">
          <Link href="/" style={{ color: "#FFFFFF" }}>
            <Logo light />
          </Link>
        </div>
        <div className="px-5 pb-3 pt-6">
          <p className="eyebrow px-2 text-[#CBD5E1]">{roleLabels[user.role]}</p>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-4 py-3">{navigation}</nav>
        <div className="border-t border-white/10 p-4">
          <Link
            href={profileHref}
            style={{ color: "#FFFFFF" }}
            className="mb-2 flex items-center gap-3 rounded-md p-2 hover:bg-white/5"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-bold text-[#65D7AE]">
              {user.firstName[0]}
              {user.lastName[0]}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-bold text-white">
                {user.firstName} {user.lastName}
              </span>
              <span className="block truncate text-[10px] text-[#CBD5E1]">
                {user.email}
              </span>
            </span>
          </Link>
          <button
            onClick={logout}
            disabled={loggingOut}
            style={{ color: "#E2E8F0" }}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-xs font-semibold hover:bg-white/10 hover:text-white"
          >
            <LogOut size={16} />
            {loggingOut ? "Signing out…" : "Log out"}
          </button>
        </div>
      </aside>

      <header className="no-print sticky top-0 z-40 flex h-[68px] items-center justify-between border-b border-steel bg-white px-4 lg:ml-[246px] lg:px-8">
        <div className="flex items-center gap-3">
          <button
            className="grid h-10 w-10 place-items-center rounded-md border border-steel text-transit lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Open navigation"
          >
            <Menu size={20} />
          </button>
          <div className="lg:hidden">
            <Logo compact />
          </div>
          <p className="hidden text-xs font-semibold text-slate-500 lg:block">
            Smart Transport Ticketing System{" "}
            <span className="mx-2 text-steel">/</span>{" "}
            <span className="text-transit">{roleLabels[user.role]}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 sm:flex">
            <span className="h-2 w-2 rounded-full bg-emerald" /> Secure session
          </span>
          <span className="grid h-9 w-9 place-items-center rounded-full bg-transit text-xs font-bold text-white lg:hidden">
            {user.firstName[0]}
            {user.lastName[0]}
          </span>
        </div>
      </header>

      {open && (
        <div
          className="no-print fixed inset-0 z-[80] bg-transit-dark/60 backdrop-blur-sm lg:hidden"
          onClick={() => setOpen(false)}
        >
          <aside
            className="modal-panel flex h-full w-[286px] flex-col bg-transit-dark"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-[72px] items-center justify-between border-b border-white/10 px-5">
              <Logo light />
              <button
                onClick={() => setOpen(false)}
                style={{ color: "#FFFFFF" }}
                className="text-white"
                aria-label="Close navigation"
              >
                <X />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-4">{navigation}</nav>
            <div className="p-4">
              <button
                onClick={logout}
                style={{ color: "#E2E8F0" }}
                className="flex items-center gap-3 px-3 py-3 text-sm"
              >
                <LogOut size={17} /> Log out
              </button>
            </div>
          </aside>
        </div>
      )}

      <main className="px-4 py-7 sm:px-6 lg:ml-[246px] lg:px-8 lg:py-9">
        <div className="mx-auto max-w-[1450px]">{children}</div>
      </main>
    </div>
  );
}
