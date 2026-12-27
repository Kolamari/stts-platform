import { Suspense } from "react";
import JourneyBooking from "@/components/journey-booking";
import { LoadingRows } from "@/components/ui";
import { pageUser } from "@/lib/page-auth";
export const dynamic = "force-dynamic";
export default async function BookPage() { const user = await pageUser("PASSENGER", "/app/book"); return <Suspense fallback={<LoadingRows />}><JourneyBooking user={user} /></Suspense>; }
