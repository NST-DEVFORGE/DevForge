import { redirect } from "next/navigation";
import { getMember, getSession } from "@/lib/session";
import { can } from "@/lib/permissions";
import { TrackerOverview } from "@/components/tracker/tracker-overview";

export const metadata = { title: "Open Source Student Tracker" };
// Reads Firestore per request so a sync shows up on the next refresh; GitHub is never called from here.
export const dynamic = "force-dynamic";

export default async function TrackerPage() {
    const session = await getSession();
    if (!session) redirect("/login?next=/admin/tracker");
    const me = await getMember(session.usn);
    if (!me || me.status !== "approved" || !can(me, "tracker:view")) redirect("/dashboard");

    return <TrackerOverview basePath="/admin/tracker" rootHref="/admin" rootLabel="Admin" sync />;
}
