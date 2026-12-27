import { Suspense } from "react";
import AuthForm from "@/components/auth-form";
export const metadata = { title: "Passenger registration" };
export default function RegisterPage() { return <Suspense fallback={<div className="min-h-screen bg-white" />}><AuthForm mode="register" /></Suspense>; }
