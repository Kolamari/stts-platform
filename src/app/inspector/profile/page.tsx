import ProfileForm from "@/components/profile-form";
import { pageUser } from "@/lib/page-auth";
export const dynamic = "force-dynamic";
export default async function InspectorProfilePage() { return <ProfileForm user={await pageUser("INSPECTOR", "/inspector/profile")} />; }
