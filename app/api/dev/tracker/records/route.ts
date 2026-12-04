import { NextResponse, type NextRequest } from "next/server";
import { demoEnabled } from "@/lib/tracker/demo";
import { createRecord, deleteRecord, updateRecord, type Author } from "@/lib/tracker/records-store";

export const runtime = "nodejs";

/**
 * Same record logic as /api/admin/tracker/records, but on the in-memory demo
 * data and with no sign-in. Exists only for `next dev` with TRACKER_DEMO=1 and
 * answers 404 otherwise, so it cannot be reached in production.
 */
const author: Author = { usn: "demo", name: "Demo Mentor", isAdmin: true };
const gone = () => new NextResponse(null, { status: 404 });
const out = (r: { ok: boolean; status?: number; message?: string; record?: unknown }, okStatus = 200) =>
    r.ok ? NextResponse.json({ ok: true, record: r.record }, { status: okStatus }) : NextResponse.json({ ok: false, message: r.message }, { status: r.status });

export async function POST(request: NextRequest) {
    if (!demoEnabled()) return gone();
    return out(await createRecord(await request.json().catch(() => null), author), 201);
}

export async function PUT(request: NextRequest) {
    if (!demoEnabled()) return gone();
    const body = (await request.json().catch(() => null)) as { id?: string } | null;
    if (!body?.id) return NextResponse.json({ ok: false, message: "id is required." }, { status: 400 });
    return out(await updateRecord(body.id, body, author));
}

export async function DELETE(request: NextRequest) {
    if (!demoEnabled()) return gone();
    const id = request.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ ok: false, message: "id is required." }, { status: 400 });
    return out(await deleteRecord(id, author));
}
