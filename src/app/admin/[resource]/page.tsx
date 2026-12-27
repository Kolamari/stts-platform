import AdminResource from "@/components/admin-resource";
export const dynamic = "force-dynamic";
export default async function AdminResourcePage({ params }: { params: Promise<{ resource: string }> }) { const { resource } = await params; return <AdminResource resource={resource} />; }
