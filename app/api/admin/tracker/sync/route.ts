import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { authErrorResponse, requireCapability } from "@/lib/session";
import { checkRateLimit } from "@/lib/rate-limit";
import { syncStale, syncStudent } from "@/lib/tracker/sync";

export const maxDuration = 60;

const Body = z.object({ github: z.string().trim().min(1).max(39).optional() });

/**
 * A mentor's "refresh" press. Either one student, or the next batch of stale
 * ones. Both honour the cache: anything synced recently is skipped, so pressing
 * the button repeatedly cannot turn into repeated GitHub calls.
 */
export async function POST(request: NextRequest) {
    let actor;
    try {
        actor = await requireCapability("tracker:view");
    } catch (error) {
        return authErrorResponse(error);
    }

    const limit = await checkRateLimit("tracker-sync", actor.session.usn, { limit: 12, windowMs: 15 * 60_000 });
    if (!limit.ok) {
        return NextResponse.json(
            { ok: false, message: `Slow down: try again in ${limit.retryAfterSeconds}s.` },
            { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
        );
    }

    const parsed = Body.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ ok: false, message: "Invalid request." }, { status: 400 });

    if (parsed.data.github) {
        const result = await syncStudent(parsed.data.github);
        if (result === "missing") return NextResponse.json({ ok: false, message: "No such student." }, { status: 404 });
        return NextResponse.json({ ok: result !== "failed", result });
    }

    return NextResponse.json({ ok: true, report: await syncStale() });
}
