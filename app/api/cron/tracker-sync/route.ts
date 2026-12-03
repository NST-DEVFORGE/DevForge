import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { syncStale } from "@/lib/tracker/sync";

export const maxDuration = 60;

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
    return NextResponse.json({ ok: true, report: await syncStale() });
}
