import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { authErrorResponse, requireCapability } from "@/lib/session";
import { checkRateLimit, RATE_LIMITS } from "@/lib/rate-limit";
import { createRecord, deleteRecord, loadRecords, updateRecord, type Author } from "@/lib/tracker/records-store";

export const runtime = "nodejs";

async function actor() {
    const { session, member } = await requireCapability("tracker:view");
    const author: Author = { usn: session.usn, name: member.name, isAdmin: member.role === "admin" };
    return { session, author };
}

const fail = (status: number, message: string) => NextResponse.json({ ok: false, message }, { status });

/** GET ?github=<handle> → that student's mentor records. Mentors and admins only. */
export async function GET(request: NextRequest) {
    try {
        await actor();
    } catch (error) {
        return authErrorResponse(error);
    }
    const github = request.nextUrl.searchParams.get("github")?.trim();
    if (!github) return fail(400, "github is required.");
    return NextResponse.json({ ok: true, records: await loadRecords(github) });
}

async function limited(usn: string) {
    const r = await checkRateLimit("tracker-records", usn, RATE_LIMITS.write);
    return r.ok ? null : NextResponse.json({ ok: false, message: `Slow down: try again in ${r.retryAfterSeconds}s.` }, { status: 429, headers: { "Retry-After": String(r.retryAfterSeconds) } });
}

export async function POST(request: NextRequest) {
    let a;
    try {
        a = await actor();
    } catch (error) {
        return authErrorResponse(error);
    }
    const blocked = await limited(a.session.usn);
    if (blocked) return blocked;

    const result = await createRecord(await request.json().catch(() => null), a.author);
    return result.ok ? NextResponse.json({ ok: true, record: result.record }, { status: 201 }) : fail(result.status, result.message);
}

const IdBody = z.object({ id: z.string().trim().min(1).max(100) });

/** PUT { id, ...record } replaces a record's content; type and student stay fixed. */
export async function PUT(request: NextRequest) {
    let a;
    try {
        a = await actor();
    } catch (error) {
        return authErrorResponse(error);
    }
    const blocked = await limited(a.session.usn);
    if (blocked) return blocked;

    const body = await request.json().catch(() => null);
    const id = IdBody.safeParse(body);
    if (!id.success) return fail(400, "id is required.");
    const result = await updateRecord(id.data.id, body, a.author);
    return result.ok ? NextResponse.json({ ok: true, record: result.record }) : fail(result.status, result.message);
}

export async function DELETE(request: NextRequest) {
    let a;
    try {
        a = await actor();
    } catch (error) {
        return authErrorResponse(error);
    }
    const blocked = await limited(a.session.usn);
    if (blocked) return blocked;

    const id = IdBody.safeParse({ id: request.nextUrl.searchParams.get("id") });
    if (!id.success) return fail(400, "id is required.");
    const result = await deleteRecord(id.data.id, a.author);
    return result.ok ? NextResponse.json({ ok: true }) : fail(result.status, result.message);
}
