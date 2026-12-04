import { redirect } from "next/navigation";
import { getMember, getSession } from "@/lib/session";
import { can } from "@/lib/permissions";
import { StudentView } from "@/components/tracker/student-view";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ github: string }> }) {
    const { github } = await params;
    return { title: `${decodeURIComponent(github)} · Student tracker` };
}

export default async function StudentTrackerPage({ params }: { params: Promise<{ github: string }> }) {
    const { github } = await params;
    const session = await getSession();
    if (!session) redirect(`/login?next=/admin/tracker/${github}`);
    const me = await getMember(session.usn);
    if (!me || me.status !== "approved" || !can(me, "tracker:view")) redirect("/dashboard");

    return <StudentView github={decodeURIComponent(github)} basePath="/admin/tracker" rootHref="/admin" rootLabel="Admin" sync recordsEndpoint="/api/admin/tracker/records" />;
}
