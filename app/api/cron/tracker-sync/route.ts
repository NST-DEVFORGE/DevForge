import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { syncStale } from "@/lib/tracker/sync";
import { SYNC_TTL_MS } from "@/lib/tracker/sync-logic";

export const maxDuration = 300;
/** Hobby allows one run a day, so take a bigger batch than the button does. */
const CRON_BATCH = 60;

function authorised(request: NextRequest): boolean {
    const secret = process.env.CRON_SECRET;
    // No secret configured means the route is closed, never open.
    if (!secret) return false;
    const given = Buffer.from(request.headers.get("authorization") ?? "");
    const want = Buffer.from(`Bearer ${secret}`);
    return given.length === want.length && timingSafeEqual(given, want);
}

/** Vercel Cron: keeps the tracker cache current without anyone opening the page. */
export async function GET(request: NextRequest) {
    if (!authorised(request)) return NextResponse.json({ ok: false }, { status: 401 });
    return NextResponse.json({ ok: true, report: await syncStale(new Date(), SYNC_TTL_MS, CRON_BATCH) });
}
