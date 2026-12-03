/** "2026-11-13" → "13 Nov 2026". Fixed locale and UTC so server and client render the same text. */
export function formatDate(iso: string | null | undefined): string {
    if (!iso) return "—";
    const date = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** "3h ago" style age for a sync timestamp, relative to `now`. */
export function ageLabel(iso: string | null, now: Date): string {
    if (!iso) return "never synced from GitHub";
    const minutes = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 60_000));
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 48) return `${hours}h ago`;
    return `${Math.round(hours / 24)}d ago`;
}
