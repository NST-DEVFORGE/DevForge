import { buildCalendarEvents, todayInIndia } from "@/lib/calendar/build";
import { CalendarView } from "@/components/calendar/calendar-view";

export const metadata = {
    title: "Calendar | DevForge",
    description: "DevForge club sessions and events, plus GSoC, SSoC, GSSoC, ESoC and other open-source program dates.",
};

// The date decides which month opens and what counts as "coming up", so render per request.
export const dynamic = "force-dynamic";

export default function CalendarPage() {
    return (
        <main className="min-h-screen pt-24 pb-16 text-white">
            <div className="max-w-6xl mx-auto px-4 space-y-8">
                <header className="space-y-3">
                    <h1 className="text-4xl md:text-5xl font-bold tracking-tight">DevForge <span className="text-cyan-400">Calendar</span></h1>
                    <p className="text-neutral-400 max-w-2xl">
                        Club sessions and events, and the open-source programs worth planning for: when to start contributing, when applications open and when results come out.
                        Times are in IST.
                    </p>
                </header>
                <CalendarView events={buildCalendarEvents()} today={todayInIndia()} />
            </div>
        </main>
    );
}
