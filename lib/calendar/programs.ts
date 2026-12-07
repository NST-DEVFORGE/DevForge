import type { CalendarEvent, EventCategory } from "./types";

/**
 * Open-source program milestones students should plan around.
 *
 * Nothing for 2027 has been announced yet, so every entry here is projected
 * from the 2026 edition and marked `confirmed: false`. When a program publishes
 * its dates, change the date and flip `confirmed` to true; nothing else needs
 * to move.
 *
 * Basis for each program (2026 edition):
 *  - GSoC: Google's timeline page. Organizations announced 19 Feb, contributor
 *    applications 16-31 Mar (18:00 UTC deadline), results 30 Apr, coding from 25 May.
 *  - GSSoC: GirlScript's site. Contribution period 1 May - 31 Aug; applications
 *    have opened in April for two weeks in earlier editions.
 *  - ESoC (European Summer of Code): batch 1 applications 18 Feb - 18 Mar,
 *    batch 2 19 Mar - 16 Apr, per a community-maintained list, not the program's own page.
 *  - SSoC (Social Summer of Code): applications 1-10 Jun, results 15 Jun, per a
 *    community page; the 2025 registration deadline was 10 Jun.
 *  - Outreachy: May 2026 cohort applications 6-13 Feb (outreachy.org). The December
 *    2026 cohort's internship period (7 Dec - 8 Mar) is confirmed on its own page.
 *  - LFX Mentorship: 2026 spring term mentee applications 26 Jan - 10 Feb and fall
 *    term 3-18 Aug (CNCF and Kubeflow pages).
 *  - Summer of Bitcoin: 2026 applications 5-15 Feb, proposals due 20 Apr (its guide).
 *  - Hacktoberfest: runs every October. The 2026 format changed (MLH and DEV, no
 *    PR counting), so treat the 2027 shape as unknown.
 *
 * Not listed because no dated source was found: C4GT's mentoring program and the
 * winter programs (SWOC, KWoC, JWOC). Add them here once their pages publish dates.
 */

const GSOC_URL = "https://developers.google.com/open-source/gsoc/timeline";
const GSSOC_URL = "https://gssoc.girlscript.org/";
const ESOC_URL = "https://www.esoc.dev/";
const SSOC_URL = "https://socialsummerofcode.com/";
const OUTREACHY_URL = "https://www.outreachy.org/";
const LFX_URL = "https://mentorship.lfx.linuxfoundation.org/";
const SOB_URL = "https://www.summerofbitcoin.org/";
const HACKTOBERFEST_URL = "https://hacktoberfest.com/";

function program(
    id: string,
    category: EventCategory,
    title: string,
    start: string,
    end: string,
    description: string,
    url: string,
    confirmed = false,
): CalendarEvent {
    return { id, title, category, group: "program", start, end, description, confirmed, url };
}

const CHECK = "Projected from the 2026 edition; check the official page for the real date.";

export const PROGRAM_EVENTS: CalendarEvent[] = [
    program("gsoc-2027-orgs", "gsoc", "GSoC: mentoring organizations announced", "2027-02-19", "2027-02-19",
        `Start reading the organization list and picking one to contribute to. ${CHECK}`, GSOC_URL),
    program("gsoc-2027-discuss", "gsoc", "GSoC: talk to organizations", "2027-02-19", "2027-03-15",
        `Join the org's chat, find a good first issue and send small PRs before applying. ${CHECK}`, GSOC_URL),
    program("gsoc-2027-apply", "gsoc", "GSoC: contributor applications", "2027-03-16", "2027-03-31",
        `Submit your proposal, ideally three days before the deadline (18:00 UTC is 11:30 pm IST). ${CHECK}`, GSOC_URL),
    program("gsoc-2027-results", "gsoc", "GSoC: accepted contributors announced", "2027-04-30", "2027-04-30",
        `Results day. ${CHECK}`, GSOC_URL),
    program("gsoc-2027-coding", "gsoc", "GSoC: coding begins", "2027-05-25", "2027-05-25",
        `Coding period starts after community bonding. ${CHECK}`, GSOC_URL),

    program("esoc-2027-batch1", "esoc", "ESoC: batch 1 applications", "2027-02-18", "2027-03-18",
        `European Summer of Code, first application batch. ${CHECK}`, ESOC_URL),
    program("esoc-2027-batch2", "esoc", "ESoC: batch 2 applications", "2027-03-19", "2027-04-16",
        `European Summer of Code, second application batch. ${CHECK}`, ESOC_URL),

    program("gssoc-2027-apply", "gssoc", "GSSoC: applications", "2027-04-01", "2027-04-14",
        `GirlScript Summer of Code has opened applications for about two weeks in April. ${CHECK}`, GSSOC_URL),
    program("gssoc-2027-contribute", "gssoc", "GSSoC: contribution period", "2027-05-01", "2027-08-31",
        `Contribution period for the summer edition. ${CHECK}`, GSSOC_URL),

    program("ssoc-2027-apply", "ssoc", "SSoC: applications", "2027-06-01", "2027-06-10",
        `Social Summer of Code registration. ${CHECK}`, SSOC_URL),
    program("ssoc-2027-results", "ssoc", "SSoC: selection results", "2027-06-15", "2027-06-15",
        `Selection results. ${CHECK}`, SSOC_URL),

    program("outreachy-dec-2026-internship", "outreachy", "Outreachy: December 2026 internships", "2026-12-07", "2027-03-08",
        "This round's interns are working now. Applications for it closed in November, so use the time to plan for the next round.", OUTREACHY_URL, true),
    program("outreachy-2027-apply", "outreachy", "Outreachy: May 2027 round applications", "2027-02-06", "2027-02-13",
        `Initial applications are short and first-come-first-served. ${CHECK}`, OUTREACHY_URL),

    program("lfx-2027-spring-apply", "lfx", "LFX Mentorship: spring term applications", "2027-01-26", "2027-02-10",
        `Linux Foundation and CNCF mentorships. Browse projects on the LFX platform before the window opens. ${CHECK}`, LFX_URL),
    program("lfx-2027-fall-apply", "lfx", "LFX Mentorship: fall term applications", "2027-08-03", "2027-08-18",
        `Application windows are only about two weeks. ${CHECK}`, LFX_URL),

    program("sob-2027-apply", "sob", "Summer of Bitcoin: applications", "2027-02-05", "2027-02-15",
        `Bitcoin open-source program with a challenge round before project proposals. ${CHECK}`, SOB_URL),
    program("sob-2027-proposals", "sob", "Summer of Bitcoin: proposals due", "2027-04-20", "2027-04-20",
        `Project proposals are submitted on the program's portal. ${CHECK}`, SOB_URL),

    program("hacktoberfest-2027", "hacktoberfest", "Hacktoberfest", "2027-10-01", "2027-10-31",
        "Runs every October. The 2026 edition changed its format, so check what counts before planning around it.", HACKTOBERFEST_URL),
];
