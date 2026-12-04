import { notFound } from "next/navigation";
import { demoEnabled } from "@/lib/tracker/demo";
import { TrackerOverview } from "@/components/tracker/tracker-overview";

export const metadata = { title: "Student tracker (demo)" };
export const dynamic = "force-dynamic";

/** Development preview on made-up data. 404s everywhere except `next dev` with TRACKER_DEMO=1. */
export default function DemoTrackerPage() {
    if (!demoEnabled()) notFound();
    return <TrackerOverview basePath="/dev/tracker" rootHref="/dev/tracker" rootLabel="Demo" sync={false} />;
}
