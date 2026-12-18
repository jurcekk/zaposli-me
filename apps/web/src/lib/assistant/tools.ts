import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { zodResponsesFunction } from "openai/helpers/zod";
import { z } from "zod";
import type { Locale } from "@/i18n/config";
import type { CurrentUser } from "@/lib/auth";
import type { Database } from "@/lib/database.types";
import { CATEGORIES, CITIES, getJob, listJobs, SENIORITIES, WORK_MODES, type JobListItem } from "@/lib/jobs";
import { marketGaps } from "@/lib/learning/plan";
import { createLetter } from "@/lib/letters/service";
import { LENGTHS, TONES } from "@/lib/letters/text";
import { matchOneJob, primaryResume, readMatch } from "@/lib/matching/service";
import { ResumeData } from "@/lib/resume/schema";
import { marketTechnologies } from "@/lib/resume/service";
import { salaryRanges } from "@/lib/salaries";
import { resumeText } from "@/lib/tailor/changes";
import { createTailoredVersion } from "@/lib/tailor/service";
import { trackJobFor } from "@/lib/tracker/service";
import { getQuota, recordUsage, type UsageKind } from "@/lib/usage";

/**
 * Tools the career assistant can call. Each runs as the signed-in person (RLS client) and returns a
 * compact JSON result; links are site paths the model can put in markdown.
 */

export type ToolContext = { db: SupabaseClient<Database>; user: CurrentUser; locale: Locale };

const slug = z.string().describe("The job's slug, from search_jobs or a /jobs/<slug> link");

function salaryText(job: Pick<JobListItem, "salary_min" | "salary_max" | "salary_currency" | "salary_period" | "salary_type">) {
  if (job.salary_min === null && job.salary_max === null) return null;
  const range = [job.salary_min, job.salary_max].filter((value) => value !== null).join("-");
  return [range, job.salary_currency, job.salary_period && `per ${job.salary_period}`, job.salary_type].filter(Boolean).join(" ");
}

function jobBrief(job: JobListItem, locale: Locale) {
  return {
    title: job.title,
    company: job.company_name,
    seniority: job.seniority,
    cities: job.cities,
    work_mode: job.work_mode,
    technologies: job.technologies.slice(0, 8),
    salary: salaryText(job),
    posted: (job.posted_at ?? job.first_seen_at).slice(0, 10),
    url: `/${locale}/jobs/${job.slug}`,
  };
}

async function jobBySlug(value: string) {
  const clean = value.split("/").filter(Boolean).pop() ?? "";
  return /^[a-z0-9-]{1,200}$/.test(clean) ? getJob(clean) : null;
}

/** Runs a quota-limited action and records one use when it succeeds. */
async function withQuota<T>(ctx: ToolContext, kind: UsageKind, run: () => Promise<T | { error: string }>) {
  if (!(await getQuota(ctx.user, kind)).allowed) return { error: "monthly_limit_reached" };
  const result = await run();
  if (!(result && typeof result === "object" && "error" in result)) await recordUsage(ctx.user.id, kind);
  return result;
}

const nullableEnum = <T extends readonly [string, ...string[]]>(values: T) => z.enum(values).nullable();

const searchJobs = z.object({
  query: z.string().nullable().describe("Words to search in titles and technologies, e.g. 'react' or 'java spring'"),
  category: nullableEnum(CATEGORIES),
  seniority: nullableEnum(SENIORITIES),
  city: z.enum(CITIES).nullable(),
  work_mode: nullableEnum(WORK_MODES),
  remote_abroad: z.boolean().nullable().describe("true: only remote jobs for foreign companies open to people in Serbia"),
});
const bySlug = z.object({ slug });
const salaryArgs = z.object({ category: nullableEnum(CATEGORIES), seniority: nullableEnum(SENIORITIES), city: z.enum([...CITIES, "Remote"]).nullable() });
const marketArgs = z.object({ category: nullableEnum(CATEGORIES).describe("null: the CV's own field") });
const letterArgs = z.object({
  slug,
  tone: z.enum(TONES).nullable().describe("Default friendly"),
  length: z.enum(LENGTHS).nullable().describe("Default standard"),
  language: z.enum(["sr", "en"]).nullable().describe("null: the posting's language"),
});
const noArgs = z.object({});

export const TOOL_DEFINITIONS = [
  zodResponsesFunction({ name: "search_jobs", parameters: searchJobs, description: "Search active IT job postings in Serbia (and remote ones open to Serbia). Returns up to 8, newest first, with the total." }),
  zodResponsesFunction({ name: "get_job", parameters: bySlug, description: "Details of one posting: summary, technologies, salary, link to the original, and what the person already made for it." }),
  zodResponsesFunction({ name: "get_my_cv", parameters: noArgs, description: "The person's primary CV as text, with its latest review score (1-5) if any." }),
  zodResponsesFunction({ name: "check_match", parameters: bySlug, description: "How well the person's CV fits a posting (0-100) with what matches, what's missing and tips. Scores it if not scored yet." }),
  zodResponsesFunction({ name: "my_matches", parameters: noArgs, description: "The person's best-scored active postings so far." }),
  zodResponsesFunction({ name: "salary_insights", parameters: salaryArgs, description: "Monthly salary ranges in EUR from postings that state a salary (only for groups of 5+ postings)." }),
  zodResponsesFunction({ name: "market_skills", parameters: marketArgs, description: "Technologies most requested by active postings in a field, with the share of postings, and which ones the person's CV shows." }),
  zodResponsesFunction({ name: "list_applications", parameters: noArgs, description: "The person's application tracker: jobs saved or applied to, with status and dates." }),
  zodResponsesFunction({ name: "add_to_tracker", parameters: bySlug, description: "Save a posting to the person's application tracker. Only when the person asks for it." }),
  zodResponsesFunction({ name: "tailor_cv", parameters: bySlug, description: "Propose a version of the person's CV tailored to a posting (uses a monthly credit). Only when the person asks for it. The person reviews and accepts each change on the returned page." }),
  zodResponsesFunction({ name: "write_cover_letter", parameters: letterArgs, description: "Write a cover letter for a posting (uses a monthly credit). Only when the person asks for it. Returns the editor page." }),
].map(({ type, name, parameters, strict, description }) => ({ type, name, parameters, strict, description }));

const SCHEMAS = {
  search_jobs: searchJobs,
  get_job: bySlug,
  get_my_cv: noArgs,
  check_match: bySlug,
  my_matches: noArgs,
  salary_insights: salaryArgs,
  market_skills: marketArgs,
  list_applications: noArgs,
  add_to_tracker: bySlug,
  tailor_cv: bySlug,
  write_cover_letter: letterArgs,
} as const;
export type ToolName = keyof typeof SCHEMAS;
export const isToolName = (name: string): name is ToolName => name in SCHEMAS;

export async function runTool(name: ToolName, rawArgs: string, ctx: ToolContext): Promise<unknown> {
  const parsed = SCHEMAS[name].safeParse(JSON.parse(rawArgs || "{}"));
  if (!parsed.success) return { error: "invalid_arguments" };
  const args = parsed.data as Record<string, unknown>;
  const { db, user, locale } = ctx;

  switch (name) {
    case "search_jobs": {
      const a = args as z.infer<typeof searchJobs>;
      const { jobs, total } = await listJobs({
        q: a.query ?? undefined,
        category: a.category ?? undefined,
        seniority: a.seniority ?? undefined,
        city: a.city ?? undefined,
        mode: a.work_mode ?? undefined,
        abroad: a.remote_abroad ?? undefined,
        page: 1,
      });
      return { total, jobs: jobs.slice(0, 8).map((job) => jobBrief(job, locale)) };
    }
    case "get_job": {
      const job = await jobBySlug(args.slug as string);
      if (!job) return { error: "job_not_found_or_expired" };
      const resume = await primaryResume(db, user.id);
      const [match, version, letter, application] = await Promise.all([
        resume ? db.from("matches").select("score").eq("resume_id", resume.id).eq("job_id", job.id).maybeSingle() : null,
        resume ? db.from("resume_versions").select("id, resume_id").eq("resume_id", resume.id).eq("job_id", job.id).limit(1).maybeSingle() : null,
        db.from("cover_letters").select("id").eq("job_id", job.id).limit(1).maybeSingle(),
        db.from("applications").select("status").eq("job_id", job.id).maybeSingle(),
      ]);
      return {
        ...jobBrief(job, locale),
        summary: job.summary,
        original: job.job_links[0]?.url ?? null,
        match_score: match?.data?.score ?? null,
        tailored_cv: version?.data ? `/${locale}/cv/${version.data.resume_id}/tailored/${version.data.id}` : null,
        cover_letter: letter.data ? `/${locale}/letters/${letter.data.id}` : null,
        tracker_status: application.data?.status ?? null,
      };
    }
    case "get_my_cv": {
      const resume = await primaryResume(db, user.id);
      if (!resume) return { error: "no_cv", upload: `/${locale}/cv` };
      const { data: review } = await db.from("resume_reviews").select("overall").eq("resume_id", resume.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
      return { cv: resumeText(ResumeData.parse(resume.data)).slice(0, 10_000), review_score: review?.overall ?? null, editor: `/${locale}/cv/${resume.id}` };
    }
    case "check_match": {
      const job = await jobBySlug(args.slug as string);
      if (!job) return { error: "job_not_found_or_expired" };
      const resume = await primaryResume(db, user.id);
      if (!resume) return { error: "no_cv", upload: `/${locale}/cv` };
      const read = () => db.from("matches").select("job_id, score, explanation, created_at").eq("resume_id", resume.id).eq("job_id", job.id).maybeSingle();
      let { data: row } = await read();
      if (!row) {
        const scored = await withQuota(ctx, "match", async () => ((await matchOneJob(db, user.id, job.id, locale)) ? { ok: true } : { error: "scoring_failed" }));
        if ("error" in scored) return scored;
        ({ data: row } = await read());
      }
      if (!row) return { error: "scoring_failed" };
      const { explanation, score } = readMatch(row);
      return { score, verdict: explanation.verdict, matched: explanation.matched, missing: explanation.missing, tips: explanation.tips, job: `/${locale}/jobs/${job.slug}` };
    }
    case "my_matches": {
      const resume = await primaryResume(db, user.id);
      if (!resume) return { error: "no_cv", upload: `/${locale}/cv` };
      const { data } = await db
        .from("matches")
        .select("score, jobs!inner(slug, title, company_name, is_active)")
        .eq("resume_id", resume.id)
        .eq("jobs.is_active", true)
        .order("score", { ascending: false })
        .limit(10);
      return { matches: (data ?? []).map((row) => ({ score: row.score, title: row.jobs.title, company: row.jobs.company_name, url: `/${locale}/jobs/${row.jobs.slug}` })), all: `/${locale}/matches` };
    }
    case "salary_insights": {
      const a = args as z.infer<typeof salaryArgs>;
      const ranges = await salaryRanges({ category: a.category ?? undefined, seniority: a.seniority ?? undefined, city: a.city ?? undefined });
      return { unit: "EUR per month", ranges, note: ranges.length ? null : "not_enough_postings_with_salary", page: `/${locale}/salaries` };
    }
    case "market_skills": {
      const resume = await primaryResume(db, user.id);
      const { data: meta } = resume ? await db.from("resumes").select("role_category").eq("id", resume.id).single() : { data: null };
      const market = await marketTechnologies((args.category as (typeof CATEGORIES)[number] | null) ?? meta?.role_category ?? null);
      const cvText = resume ? resumeText(ResumeData.parse(resume.data)) : "";
      const { have, missing } = marketGaps(cvText, market.technologies.slice(0, 20), market.jobs);
      return { field: market.scope ?? "all IT", postings: market.jobs, cv_shows: resume ? have : null, cv_lacks: resume ? missing : null, all: [...have, ...missing].sort((x, y) => y.share - x.share), learning_plan: `/${locale}/learn` };
    }
    case "list_applications": {
      const { data } = await db.from("applications").select("title, company_name, status, applied_at, remind_at").order("updated_at", { ascending: false }).limit(30);
      return { applications: data ?? [], board: `/${locale}/tracker` };
    }
    case "add_to_tracker": {
      const job = await jobBySlug(args.slug as string);
      if (!job) return { error: "job_not_found_or_expired" };
      const card = await trackJobFor(db, user.id, job.id);
      return card ? { added: card.created, already_tracked: !card.created, board: `/${locale}/tracker` } : { error: "failed" };
    }
    case "tailor_cv": {
      const job = await jobBySlug(args.slug as string);
      if (!job) return { error: "job_not_found_or_expired" };
      return withQuota(ctx, "tailor", async () => {
        const result = await createTailoredVersion(db, user.id, job.id, locale);
        if ("error" in result && result.error) return { error: result.error };
        return { review_page: `/${locale}/cv/${result.version!.resume_id}/tailored/${result.version!.id}`, note: "proposed changes need the person's review" };
      });
    }
    case "write_cover_letter": {
      const a = args as z.infer<typeof letterArgs>;
      const job = await jobBySlug(a.slug);
      if (!job) return { error: "job_not_found_or_expired" };
      return withQuota(ctx, "cover_letter", async () => {
        const result = await createLetter(db, user.id, job.id, { language: a.language, tone: a.tone ?? "friendly", length: a.length ?? "standard" });
        if ("error" in result && result.error) return { error: result.error };
        return { editor: `/${locale}/letters/${result.letterId}` };
      });
    }
  }
}
