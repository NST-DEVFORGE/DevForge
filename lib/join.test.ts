import { describe, it, expect } from "vitest";
import { joinSchema, pendingMember } from "./join";

const input = joinSchema.parse({ usn: "2202501001", name: "Asha Rao", email: "Asha@Example.com" });

describe("pendingMember", () => {
    it("keeps students the portal doesn't list, flagged unverified", () => {
        expect(pendingMember(input, null, "now")).toMatchObject({ name: "Asha Rao", email: "asha@example.com", unverified: true, status: "pending" });
    });

    it("ignores the form's identity when the portal knows the USN", () => {
        expect(pendingMember(input, { name: "Real Name", email: "real@x.test" }, "now")).toMatchObject({ name: "Real Name", email: "real@x.test", unverified: false });
    });
});

describe("joinSchema", () => {
    it("refuses USNs that would break a document path, and markup in names", () => {
        expect(joinSchema.safeParse({ ...input, usn: "a/b/c" }).success).toBe(false);
        expect(joinSchema.safeParse({ ...input, name: "<a>x" }).success).toBe(false);
    });
});
