import type { ReactNode } from "react";
import { DashboardNav } from "@/components/dashboard/dashboard-nav";
import { getMember, getSession } from "@/lib/session";
import { can, canAccessAdminArea } from "@/lib/permissions";

/**
 * /admin sits outside the /dashboard segment, so it needs the member-app nav
 * of its own. Authorization stays in the page itself, which reads the live
 * member record rather than trusting the token's role.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
    const session = await getSession();
    const member = session ? await getMember(session.usn) : null;

    return (
        <>
            {member && (
                <DashboardNav elevated={canAccessAdminArea(member)} reviewer={can(member, "journey:review")} tracker={can(member, "tracker:view")} />
            )}
            {children}
        </>
    );
}
