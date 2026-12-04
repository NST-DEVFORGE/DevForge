import { notFound } from "next/navigation";
import { demoEnabled } from "@/lib/tracker/demo";
import { StudentView } from "@/components/tracker/student-view";

export const dynamic = "force-dynamic";

export default async function DemoStudentPage({ params }: { params: Promise<{ github: string }> }) {
    if (!demoEnabled()) notFound();
    const { github } = await params;
    return <StudentView github={decodeURIComponent(github)} basePath="/dev/tracker" rootHref="/dev/tracker" rootLabel="Demo" sync={false} recordsEndpoint="/api/dev/tracker/records" />;
}
