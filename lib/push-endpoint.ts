/** The server POSTs to whatever is stored, so only the browsers' own push services are accepted. */
const PUSH_HOSTS = ["fcm.googleapis.com", "push.services.mozilla.com", "push.apple.com", "notify.windows.com"];

export function isPushServiceUrl(value: string): boolean {
    try {
        const url = new URL(value);
        return url.protocol === "https:" && !url.port && PUSH_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
    } catch {
        return false;
    }
}
