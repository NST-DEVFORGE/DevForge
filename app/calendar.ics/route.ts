import { buildCalendarEvents } from "@/lib/calendar/build";
import { toIcs } from "@/lib/calendar/ics";

/**
 * Subscribe or download: https://www.devforge.club/calendar.ics
 * The data is static, so a CDN can hold it for an hour.
 */
export function GET() {
    return new Response(toIcs(buildCalendarEvents()), {
        headers: {
            "Content-Type": "text/calendar; charset=utf-8",
            "Content-Disposition": 'inline; filename="devforge-calendar.ics"',
            "Cache-Control": "public, max-age=300, s-maxage=3600",
        },
    });
}
