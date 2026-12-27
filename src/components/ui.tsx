"use client";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { AlertCircle, ArrowRight, BusFront, Check, LoaderCircle, TrainFront, X } from "lucide-react";

export function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return <span className="inline-flex items-center gap-3"><span className={`grid h-10 w-10 place-items-center rounded-[7px] ${light ? "bg-white text-transit" : "bg-transit text-white"}`}><TrainFront size={23} strokeWidth={2.2} /></span>{!compact && <span className="leading-none"><span className={`block text-[22px] font-extrabold tracking-[-.04em] ${light ? "text-white" : "text-transit"}`}>STTS</span><span className={`mt-1 block text-[8px] font-semibold tracking-[.04em] ${light ? "text-white/65" : "text-slate-500"}`}>Smart Transport Ticketing System</span></span>}</span>;
}

export function Button({ variant = "primary", loading, children, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "outline" | "danger"; loading?: boolean }) {
  return <button className={`btn btn-${variant} ${className}`} disabled={loading || props.disabled} {...props}>{loading && <LoaderCircle size={15} className="animate-spin" />}{children}</button>;
}

export function Badge({ value }: { value: string }) {
  const success = ["ACTIVE", "PAID", "SUCCESS", "CONFIRMED", "VALID", "SCHEDULED", "BOARDING", "PROCESSED", "COMPLETED"].includes(value);
  const danger = ["FAILED", "CANCELLED", "REFUNDED", "INVALID", "EXPIRED", "SUSPENDED", "DEACTIVATED"].includes(value);
  const pending = ["PENDING", "UNPAID", "INITIALIZED", "MAINTENANCE", "ALREADY_USED"].includes(value);
  const style = success ? "bg-[#E6F5EF] text-[#066D4B]" : danger ? "bg-[#FCECEC] text-[#B83232]" : pending ? "bg-[#FFF5DF] text-[#96600C]" : "bg-[#EAF3FB] text-[#246AA8]";
  return <span className={`badge ${style}`}>{success && <Check size={11} />}{value.replaceAll("_", " ")}</span>;
}

export function ModeIcon({ mode, size = 20 }: { mode: string; size?: number }) { return mode === "TRAIN" ? <TrainFront size={size} /> : <BusFront size={size} />; }
export function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description?: string; action?: ReactNode }) {
  return <div className="mb-7 flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><p className="eyebrow mb-2 text-emerald">{eyebrow}</p><h1 className="text-[30px] font-bold tracking-[-.035em] text-charcoal sm:text-[36px]">{title}</h1>{description && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{description}</p>}</div>{action}</div>;
}
export function StatCard({ label, value, note, icon }: { label: string; value: string | number; note?: string; icon?: ReactNode }) {
  return <div className="card p-5"><div className="flex items-start justify-between gap-3"><p className="text-[11px] font-bold uppercase tracking-[.09em] text-slate-500">{label}</p>{icon && <span className="text-emerald">{icon}</span>}</div><p className="mt-4 text-[28px] font-bold tabular-nums tracking-[-.035em] text-transit">{value}</p>{note && <p className="mt-1 text-xs text-slate-500">{note}</p>}</div>;
}
export function EmptyState({ title, message, action }: { title: string; message: string; action?: ReactNode }) {
  return <div className="card flex flex-col items-center px-6 py-14 text-center"><span className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-cloud text-transit"><ArrowRight size={20} /></span><h3 className="text-base font-bold text-charcoal">{title}</h3><p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">{message}</p>{action && <div className="mt-5">{action}</div>}</div>;
}
export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="flex items-start gap-3 rounded-lg border border-[#F0C5C5] bg-[#FFF7F7] p-4 text-sm text-[#9F3030]"><AlertCircle className="mt-0.5 shrink-0" size={18} /><div><p className="font-semibold">{message}</p>{retry && <button onClick={retry} className="mt-2 font-bold underline">Try again</button>}</div></div>;
}
export function LoadingRows({ count = 4 }: { count?: number }) { return <div className="space-y-3">{Array.from({ length: count }, (_, i) => <div key={i} className="skeleton h-16 rounded-lg" />)}</div>; }
export function Modal({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  return <div className="modal-backdrop fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-[#071D30]/60 p-4 backdrop-blur-[2px]" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><section role="dialog" aria-modal="true" aria-label={title} className={`modal-panel card max-h-[92vh] w-full overflow-y-auto p-6 shadow-2xl ${wide ? "max-w-3xl" : "max-w-lg"}`}><div className="mb-5 flex items-center justify-between"><h2 className="text-xl font-bold tracking-tight text-transit">{title}</h2><button onClick={onClose} aria-label="Close dialog" className="grid h-9 w-9 place-items-center rounded-md text-slate-500 hover:bg-cloud"><X size={19} /></button></div>{children}</section></div>;
}
export function Toast({ message, tone = "success", onClose }: { message: string; tone?: "success" | "error"; onClose: () => void }) {
  return <div className={`toast-enter fixed bottom-5 right-5 z-[120] flex max-w-md items-start gap-3 rounded-lg border bg-white p-4 shadow-xl ${tone === "success" ? "border-emerald/30" : "border-failed/30"}`} role="status"><span className={tone === "success" ? "text-emerald" : "text-failed"}>{tone === "success" ? <Check size={19} /> : <AlertCircle size={19} />}</span><p className="text-sm font-medium text-charcoal">{message}</p><button onClick={onClose} aria-label="Dismiss"><X size={16} /></button></div>;
}
