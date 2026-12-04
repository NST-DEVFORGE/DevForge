import { describe, it, expect } from "vitest";
import { isPushServiceUrl } from "./push-endpoint";

describe("isPushServiceUrl", () => {
    it("accepts the browser push services", () => {
        for (const u of ["https://fcm.googleapis.com/fcm/send/abc", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/x", "https://wns2-par02p.notify.windows.com/w/?token=x"])
            expect(isPushServiceUrl(u)).toBe(true);
    });

    it("refuses everything else", () => {
        for (const u of ["http://fcm.googleapis.com/x", "https://evil.example/x", "https://fcm.googleapis.com.evil.example/x", "https://evilpush.apple.com/x", "https://fcm.googleapis.com:8443/x", "http://127.0.0.1/x", "nonsense"])
            expect(isPushServiceUrl(u)).toBe(false);
    });
});
