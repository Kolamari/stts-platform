import ProfileForm from "@/components/profile-form";
import { pageUser } from "@/lib/page-auth";
export const dynamic = "force-dynamic";
export default async function ProfilePage() { return <ProfileForm user={await pageUser("PASSENGER", "/app/profile")} />; }
