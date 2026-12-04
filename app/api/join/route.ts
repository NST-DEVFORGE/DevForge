import { after, NextResponse, type NextRequest } from "next/server";
import { club, external, COLLECTIONS } from "@/lib/firebase/collections";
import { checkRateLimit, clientIp, RATE_LIMITS } from "@/lib/rate-limit";
import { joinSchema, pendingMember } from "@/lib/join";
import { notifyApprovers } from "@/lib/push";

export const runtime = "nodejs";

/**
 * Public join request. Identity comes from the student portal whenever it lists
 * the USN; the typed name and email are only used for students it doesn't list.
 *
 * The response is identical whether or not the USN exists, so this can't be
 * used to enumerate the student roster.
 */
const SUBMITTED = "Request received. An admin will review it shortly.";

export async function POST(request: NextRequest) {
    const limit = await checkRateLimit("join", clientIp(request), RATE_LIMITS.join);
    if (!limit.ok) {
        return NextResponse.json(
            { ok: false, message: "Too many requests. Try again shortly." },
            { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
        );
    }

    const parsed = joinSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
        return NextResponse.json(
            { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid request" },
            { status: 400 },
        );
    }

    const { usn } = parsed.data;
    const student = await external("students").doc(usn).get();
    const ref = club(COLLECTIONS.members).doc(usn);

    // Already a member or pending: same answer, and nothing is overwritten.
    if (!(await ref.get()).exists) {
        const data = student.exists ? (student.data() as Record<string, string>) : null;
        const pending = pendingMember(parsed.data, data, new Date().toISOString());
        await ref.set(pending);
        // After the response, so timing doesn't tell a new request from a repeat.
        after(() => notifyApprovers({ title: "New join request", body: `${pending.name} is waiting for review.`, url: "/admin", tag: "join-request" }));
    }

    return NextResponse.json({ ok: true, message: SUBMITTED });
}
