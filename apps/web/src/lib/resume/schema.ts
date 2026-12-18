import { z } from "zod";

/**
 * Structured CV, stored in resumes.data. The same shape is used by the AI parser (OpenAI structured
 * outputs need every field present, so optional values are nullable), the review and the builder.
 * Dates are "YYYY-MM" or "YYYY" as written in the CV; null when missing.
 */

const date = z.string().nullable().describe('"YYYY-MM" or "YYYY"; null if not stated');

export const ResumeData = z.object({
  basics: z.object({
    name: z.string().nullable(),
    headline: z.string().nullable().describe("Professional title under the name, e.g. 'Senior Java Developer'"),
    email: z.string().nullable(),
    phone: z.string().nullable(),
    location: z.string().nullable().describe("City (and country) as written"),
    links: z.array(z.object({ label: z.string(), url: z.string() })).describe("LinkedIn, GitHub, portfolio..."),
    summary: z.string().nullable().describe("Profile/summary paragraph, verbatim"),
  }),
  experience: z.array(
    z.object({
      company: z.string(),
      title: z.string(),
      location: z.string().nullable(),
      start: date,
      end: date,
      current: z.boolean(),
      bullets: z.array(z.string()).describe("Responsibilities and achievements, verbatim, one item per bullet or sentence"),
    }),
  ),
  education: z.array(
    z.object({
      institution: z.string(),
      degree: z.string().nullable(),
      field: z.string().nullable(),
      start: date,
      end: date,
    }),
  ),
  skills: z.array(z.object({ group: z.string().nullable(), items: z.array(z.string()) })),
  projects: z.array(
    z.object({
      name: z.string(),
      description: z.string().nullable(),
      technologies: z.array(z.string()),
      url: z.string().nullable(),
    }),
  ),
  languages: z.array(z.object({ name: z.string(), level: z.string().nullable() })),
  certifications: z.array(z.object({ name: z.string(), issuer: z.string().nullable(), date })),
});
export type ResumeData = z.infer<typeof ResumeData>;

export const JOB_CATEGORIES = [
  "frontend", "backend", "fullstack", "mobile", "devops_cloud", "data", "ml_ai",
  "qa", "security", "embedded", "game_dev", "product_project", "design_ux", "other_tech",
] as const;
export const SENIORITIES = ["intern", "junior", "mid", "senior", "lead", "unknown"] as const;

export const ParsedResume = z.object({
  language: z.enum(["sr", "en"]).describe("Main language of the CV text"),
  role_category: z.enum(JOB_CATEGORIES).describe("IT field the person works in or targets, from the most recent roles"),
  seniority: z.enum(SENIORITIES).describe("Level from years and kind of experience; 'unknown' if unclear"),
  data: ResumeData,
});
export type ParsedResume = z.infer<typeof ParsedResume>;

/**
 * Whether a technology is named in the text as a whole name: "Java" is not in "JavaScript",
 * "Go" not in "Google", while "C++", "C#", ".NET" and "Node.js" still match.
 */
export function mentionsTechnology(text: string, technology: string): boolean {
  const escaped = technology.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!escaped) return false;
  return new RegExp(`(?<![\\p{L}\\p{N}+#])${escaped}(?![\\p{L}\\p{N}+#])`, "iu").test(text);
}

export function resumeSkills(data: ResumeData): string[] {
  const items = [
    ...data.skills.flatMap((group) => group.items),
    ...data.projects.flatMap((project) => project.technologies),
  ];
  return [...new Map(items.map((item) => [item.trim().toLowerCase(), item.trim()])).values()].filter(Boolean);
}
