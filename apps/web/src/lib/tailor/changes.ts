import { z } from "zod";
import { mentionsTechnology, resumeSkills, type ResumeData } from "@/lib/resume/schema";

/**
 * A CV tailored to a job is the original CV (resume_versions.data, a snapshot taken when tailoring) plus
 * the proposed changes the person accepted (resume_versions.changes). Nothing is applied silently:
 * a change that would add something the original CV doesn't show (a technology, a number, a new skill)
 * starts unaccepted and is flagged, so it goes in only when the person confirms it's true.
 */

const base = {
  id: z.string(),
  accepted: z.boolean(),
  // Technologies or numbers the change adds that the original CV doesn't contain
  flags: z.array(z.string()),
};

export const TailorChange = z.discriminatedUnion("kind", [
  z.object({ ...base, kind: z.literal("headline"), before: z.string().nullable(), after: z.string(), reason: z.string() }),
  z.object({ ...base, kind: z.literal("summary"), before: z.string().nullable(), after: z.string(), reason: z.string() }),
  z.object({
    ...base,
    kind: z.literal("bullet"),
    experience: z.number().int(),
    bullet: z.number().int(),
    before: z.string(),
    after: z.string(),
    reason: z.string(),
  }),
  z.object({
    ...base,
    kind: z.literal("skills_order"),
    before: z.array(z.object({ group: z.string().nullable(), items: z.array(z.string()) })),
    after: z.array(z.object({ group: z.string().nullable(), items: z.array(z.string()) })),
  }),
  z.object({ ...base, kind: z.literal("add_skill"), skill: z.string(), evidence: z.string().nullable() }),
]);
export type TailorChange = z.infer<typeof TailorChange>;
export const TailorChanges = z.array(TailorChange);

// Applied in this order: reordering skills first, so added skills go to the end of the first group
const ORDER: Record<TailorChange["kind"], number> = { headline: 0, summary: 1, bullet: 2, skills_order: 3, add_skill: 4 };

/** The tailored CV: the original with the accepted changes. Changes whose target moved are skipped. */
export function applyChanges(original: ResumeData, changes: TailorChange[]): ResumeData {
  const data = structuredClone(original);
  const accepted = changes.filter((change) => change.accepted).sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
  for (const change of accepted) {
    switch (change.kind) {
      case "headline":
        data.basics.headline = change.after;
        break;
      case "summary":
        data.basics.summary = change.after;
        break;
      case "bullet": {
        const bullets = data.experience[change.experience]?.bullets;
        if (bullets?.[change.bullet] === change.before) bullets[change.bullet] = change.after;
        break;
      }
      case "skills_order":
        if (JSON.stringify(data.skills) === JSON.stringify(change.before)) data.skills = structuredClone(change.after);
        break;
      case "add_skill": {
        const known = data.skills.some((group) => group.items.some((item) => item.toLowerCase() === change.skill.toLowerCase()));
        if (known) break;
        if (data.skills.length) data.skills[0].items.push(change.skill);
        else data.skills.push({ group: null, items: [change.skill] });
        break;
      }
    }
  }
  return data;
}

function normalizeNumber(value: string): string {
  return value.replace(/\s+/g, "").replace(",", ".");
}

/** Numbers (with %, k, +, x…) in the text, as written. */
export function numbersIn(text: string): string[] {
  return [...text.matchAll(/\d+(?:[.,]\d+)?\s?(?:%|k\b|\+|x\b)?/gi)].map((match) => match[0].trim());
}

/**
 * What a rewrite adds that the original CV doesn't contain: technologies from `vocabulary` (the job's and
 * the CV's) and numbers. An empty list means the rewrite only rephrases what's already there.
 */
export function introducedClaims(after: string, before: string, cvText: string, vocabulary: string[]): string[] {
  const known = `${before}\n${cvText}`;
  const knownNumbers = new Set(numbersIn(known).map(normalizeNumber));
  const numbers = numbersIn(after).filter((number) => !knownNumbers.has(normalizeNumber(number)));
  const technologies = vocabulary.filter((tech) => mentionsTechnology(after, tech) && !mentionsTechnology(known, tech));
  return [...new Set([...technologies, ...numbers])];
}

/** Skills the job asks for first (in the job's order), the rest as they were; null if nothing moves. */
export function prioritizeSkills(skills: ResumeData["skills"], jobTechnologies: string[]): ResumeData["skills"] | null {
  const rank = (item: string) => {
    const index = jobTechnologies.findIndex((tech) => tech.toLowerCase() === item.toLowerCase() || mentionsTechnology(item, tech));
    return index < 0 ? Infinity : index;
  };
  const reordered = skills.map((group) => ({
    group: group.group,
    // Stable sort: unranked items keep their order
    items: [...group.items].sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b))),
  }));
  // Groups with the most relevant skills first
  const best = (group: ResumeData["skills"][number]) => Math.min(Infinity, ...group.items.map(rank));
  const ordered = [...reordered].sort((a, b) => (best(a) === best(b) ? 0 : best(a) - best(b)));
  return JSON.stringify(ordered) === JSON.stringify(skills) ? null : ordered;
}

/** Every text value of the CV, for checking what it already says. */
export function resumeText(data: ResumeData): string {
  const parts: string[] = [];
  const walk = (value: unknown) => {
    if (typeof value === "string") parts.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") Object.values(value).forEach(walk);
  };
  walk(data);
  return parts.join("\n");
}

/** What the AI proposes (lib/ai/tailor.ts), before checking. */
export type Proposal = {
  headline: { after: string; reason: string } | null;
  summary: { after: string; reason: string } | null;
  bullets: { id: string; after: string; reason: string }[];
  add_skills: { skill: string; evidence: string | null }[];
};

const squash = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Checked changes from a proposal: rewrites that don't change anything or point at a bullet that doesn't
 * exist are dropped; anything that adds a technology or number is flagged and left unaccepted; new skills
 * always wait for confirmation, and their evidence must really be in the CV.
 */
export function buildChanges(proposal: Proposal, data: ResumeData, jobTechnologies: string[]): TailorChange[] {
  const cvText = resumeText(data);
  const vocabulary = [...new Set([...jobTechnologies, ...resumeSkills(data)])];
  const changes: TailorChange[] = [];
  let next = 0;
  const id = () => `c${next++}`;
  const rewrite = (after: string, before: string | null) => {
    const flags = introducedClaims(after, before ?? "", cvText, vocabulary);
    return { flags, accepted: flags.length === 0 };
  };

  for (const kind of ["headline", "summary"] as const) {
    const proposed = proposal[kind];
    const before = data.basics[kind];
    if (!proposed?.after.trim() || squash(proposed.after) === squash(before ?? "")) continue;
    changes.push({ id: id(), kind, before, after: proposed.after.trim(), reason: proposed.reason, ...rewrite(proposed.after, before) });
  }

  const seen = new Set<string>();
  for (const proposed of proposal.bullets.slice(0, 8)) {
    const match = proposed.id.match(/^(\d+)\.(\d+)$/);
    if (!match || seen.has(proposed.id)) continue;
    const [experience, bullet] = [Number(match[1]), Number(match[2])];
    const before = data.experience[experience]?.bullets[bullet];
    if (before === undefined || !proposed.after.trim() || squash(proposed.after) === squash(before)) continue;
    seen.add(proposed.id);
    changes.push({
      id: id(),
      kind: "bullet",
      experience,
      bullet,
      before,
      after: proposed.after.trim(),
      reason: proposed.reason,
      ...rewrite(proposed.after, before),
    });
  }

  const ordered = prioritizeSkills(data.skills, jobTechnologies);
  if (ordered) changes.push({ id: id(), kind: "skills_order", before: data.skills, after: ordered, flags: [], accepted: true });

  // Missing from the skills section (a project's technology can still be proposed, with that as evidence)
  const listed = new Set(data.skills.flatMap((group) => group.items).map((skill) => skill.trim().toLowerCase()));
  for (const { skill, evidence } of proposal.add_skills.slice(0, 6)) {
    const name = skill.trim();
    // A skill is a short name; longer items are requirements ("degree in a related field"), not skills
    if (!name || name.split(/\s+/).length > 4 || listed.has(name.toLowerCase())) continue;
    listed.add(name.toLowerCase());
    const proven = evidence && squash(cvText).includes(squash(evidence)) ? evidence.trim() : null;
    changes.push({ id: id(), kind: "add_skill", skill: name, evidence: proven, flags: proven ? [] : [name], accepted: false });
  }
  return changes;
}
