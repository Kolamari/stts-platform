import PassengerOverview from "@/components/passenger-overview";
import { pageUser } from "@/lib/page-auth";
export const dynamic = "force-dynamic";
export default async function PassengerPage() { const user = await pageUser("PASSENGER", "/app"); return <PassengerOverview user={user} />; }
