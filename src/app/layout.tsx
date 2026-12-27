import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
export const metadata: Metadata = { title: { default: "STTS — Smart Transport Ticketing System", template: "%s | STTS" }, description: "Book metropolitan bus and train journeys, pay securely with Paystack, and travel with verified digital QR tickets." };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#123B5D" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" className={inter.variable}><body>{children}</body></html>;
}
