import { z } from "zod";

export const joinSchema = z.object({
    // Becomes a Firestore document id and the sign-in username, so no slashes or spaces.
    usn: z.string().trim().regex(/^[A-Za-z0-9-]{4,32}$/, "Enter your USN (letters and numbers only)"),
    name: z.string().trim().min(2, "Enter your full name").max(80)
        // Goes into emails as HTML.
        .regex(/^[^<>&"]+$/, "Name can't contain < > & or quotes"),
    email: z.string().trim().toLowerCase().email("Enter a valid email").max(120),
    note: z.string().trim().max(500).optional(),
});

/**
 * The pending member to store. The student portal wins over the form whenever it
 * knows the USN, so nobody can redirect a listed student's credentials. Students
 * it doesn't list are kept too, flagged so an admin checks them before approving.
 */
export function pendingMember(
    input: z.infer<typeof joinSchema>,
    student: Record<string, string> | null,
    now: string,
) {
    return {
        usn: input.usn,
        name: student ? (student.name ?? input.usn) : input.name,
        email: student ? student.email || student.institutional_email || "" : input.email,
        unverified: !student,
        role: "member" as const,
        status: "pending" as const,
        passwordHash: "",
        note: input.note ?? "",
        requestedAt: now,
    };
}
