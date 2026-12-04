import { z } from "zod";
import { can } from "./permissions";

export type ProjectStatus = "draft" | "published";

export interface Project {
    id: string;
    slug: string;
    title: string;
    tagline: string;
    description: string;
    tech: string[];
    repoUrl?: string;
    demoUrl?: string;
    /** USN of the member who created it. Only they (or an admin) may edit. */
    ownerUsn: string;
    ownerName: string;
    /** USNs of members who asked to join and were accepted by the owner. */
    collaborators: string[];
    /**
     * How many collaborators the owner will take. null means open/uncapped, 0
     * means not looking for any. Accepting is blocked once collaborators reach
     * this number.
     */
    collaboratorLimit: number | null;
    status: ProjectStatus;
    createdAt: string;
    updatedAt: string;
}

export type CollabStatus = "pending" | "accepted" | "rejected";

export interface CollabRequest {
    /** `${projectId}:${usn}`, one standing request per member per project. */
    id: string;
    projectId: string;
    projectTitle: string;
    ownerUsn: string;
    /** The member asking to join. */
    usn: string;
    name: string;
    message: string;
    status: CollabStatus;
    createdAt: string;
    updatedAt: string;
}

export function collabId(projectId: string, usn: string): string {
    return `${projectId}:${usn}`;
}

export function collaboratorsFull(project: Pick<Project, "collaborators" | "collaboratorLimit">): boolean {
    return project.collaboratorLimit !== null && project.collaborators.length >= project.collaboratorLimit;
}

/** http(s) only, a javascript: or data: URL here would end up in an href. */
const externalUrl = z
    .string()
    .trim()
    .url("Enter a full URL including https://")
    .refine((v) => /^https?:\/\//i.test(v), "Only http and https links are allowed")
    .max(500)
    .optional()
    .or(z.literal("").transform(() => undefined));

const projectFields = z.object({
    title: z.string().trim().min(3, "Give it a title").max(80),
    tagline: z.string().trim().min(10, "One line on what it does").max(160),
    description: z.string().trim().max(4000),
    tech: z.array(z.string().trim().min(1).max(30)).max(12, "Twelve technologies is plenty"),
    repoUrl: externalUrl,
    demoUrl: externalUrl,
    status: z.enum(["draft", "published"]),
    collaboratorLimit: z.number().int().min(0).max(50).nullable(),
});

export const projectInputSchema = projectFields.extend({
    description: projectFields.shape.description.default(""),
    tech: projectFields.shape.tech.default([]),
    status: projectFields.shape.status.default("draft"),
    collaboratorLimit: projectFields.shape.collaboratorLimit.default(null),
});

/** For PATCH: no defaults, so a field that wasn't sent stays as it is. */
export const projectPatchSchema = projectFields.partial();

export type ProjectInput = z.infer<typeof projectInputSchema>;

/**
 * URL-safe slug. Uniqueness is enforced at write time by suffixing, since two
 * members can reasonably name projects the same thing.
 */
export function slugify(title: string): string {
    const base = title
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60);
    return base || "project";
}

export function canEditProject(
    project: Pick<Project, "ownerUsn">,
    actor: { usn: string; role: string; councilPosition?: string },
): boolean {
    return project.ownerUsn === actor.usn || can(actor, "projects:manageAny");
}

/** What a signed-out visitor may see: USNs double as sign-in names, so they stay inside the club. */
export function publicProject({ ownerUsn: _owner, collaborators, ...rest }: Project) {
    return { ...rest, collaboratorCount: collaborators.length };
}
