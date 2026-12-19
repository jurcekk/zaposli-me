"use client";

import { ScoreRing } from "@/components/fx";
import { Stars } from "@/components/ui";
import type { Dictionary } from "@/i18n";
import { fill } from "@/i18n/fill";
import type {
  AtsPreview,
  BatchPreview,
  LetterPreview,
  MatchPreview,
  ParsePreview,
  ReviewPreview,
  TailorPreview,
} from "@/lib/ai/previews";

/** Live views of AI results while they arrive (inside AiLoader). New items pop in as the stream adds them. */

export type AiDict = Dictionary["ai"];
export type AiTaskKey = keyof AiDict["steps"];

/** The task's steps with their labels, in plan order. */
export function aiSteps(ai: AiDict, task: AiTaskKey) {
  return Object.entries(ai.steps[task]).map(([key, label]) => ({ key, label: label as string }));
}

/** Error text for a task's error code: the page's own message, else a general one. */
export function aiError(ai: AiDict, errors: Record<string, string>, code: string): string {
  return errors[code] ?? (ai.errors as Record<string, string>)[code] ?? ai.errors.failed;
}

const Heading = ({ children }: { children: React.ReactNode }) => (
  <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-violet-500">{children}</p>
);

export function ParsePreviewView({ data, ai }: { data: ParsePreview; ai: AiDict }) {
  return (
    <div className="space-y-3">
      <Heading>{ai.preview.found}</Heading>
      {(data.name || data.headline) && (
        <div className="animate-pop">
          {data.name && <p className="text-xl font-black text-slate-800">{data.name}</p>}
          {data.headline && <p className="font-bold text-slate-500">{data.headline}</p>}
        </div>
      )}
      {data.jobs.length > 0 && (
        <ul className="space-y-1.5">
          {data.jobs.map((job, i) => (
            <li key={`${i}-${job}`} className="flex animate-rise items-center gap-2 text-sm font-semibold text-slate-700">
              <span aria-hidden>💼</span>
              {job}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {data.skills > 0 && <span className="chip animate-pop bg-brand-100 text-brand-800">🛠️ {fill(ai.preview.skills, { n: data.skills })}</span>}
        {data.schools > 0 && <span className="chip animate-pop bg-amber-100 text-amber-800">🎓 {fill(ai.preview.schools, { n: data.schools })}</span>}
      </div>
    </div>
  );
}

export function ReviewPreviewView({
  data,
  ai,
  categories,
}: {
  data: ReviewPreview;
  ai: AiDict;
  categories: Record<string, string>;
}) {
  return (
    <div className="space-y-3">
      <Heading>{ai.preview.scores}</Heading>
      <ul className="grid gap-2 sm:grid-cols-2">
        {data.scores.map(({ key, score }) => (
          <li key={key} className="flex items-center justify-between gap-2 rounded-2xl bg-slate-50 px-3 py-2">
            <span className="text-sm font-bold text-slate-600">{categories[key] ?? key}</span>
            {score === null ? (
              <span className="skeleton h-5 w-24" />
            ) : (
              <span className="animate-pop">
                <Stars value={score} size="sm" />
              </span>
            )}
          </li>
        ))}
      </ul>
      {data.suggestions > 0 && (
        <span className="chip animate-pop bg-violet-100 text-violet-700">💡 {fill(ai.preview.suggestions, { n: data.suggestions })}</span>
      )}
    </div>
  );
}

const MET_ICON = { yes: "✅", partly: "🟡", no: "❌" } as const;

export function MatchPreviewView({ data, ai }: { data: MatchPreview; ai: AiDict }) {
  return (
    <div className="flex flex-wrap items-start gap-4">
      <div className="min-w-0 flex-1 space-y-2">
        <Heading>{ai.preview.requirements}</Heading>
        <ul className="space-y-1.5">
          {data.requirements.map((item, i) => (
            <li key={i} className="flex animate-rise items-start gap-2 text-sm font-semibold text-slate-700">
              <span aria-hidden className={item.met ? "animate-pop" : "opacity-40"}>{item.met ? MET_ICON[item.met] : "⏳"}</span>
              <span className="min-w-0">{item.requirement}</span>
            </li>
          ))}
        </ul>
      </div>
      {data.score !== null && (
        <div className="animate-pop">
          <ScoreRing score={data.score} size={88} />
        </div>
      )}
    </div>
  );
}

export function BatchPreviewView({ data, ai }: { data: BatchPreview; ai: AiDict }) {
  return (
    <div className="space-y-2">
      <Heading>{fill(ai.preview.scored, { done: data.items.length, total: data.total })}</Heading>
      <ul className="space-y-2">
        {data.items.map((item, i) => (
          <li key={i} className="flex animate-rise items-center gap-3 rounded-2xl bg-slate-50 px-3 py-2">
            <ScoreRing score={item.score} size={44} stroke={5} />
            <div className="min-w-0">
              <p className="truncate font-bold text-slate-800">{item.title}</p>
              <p className="truncate text-xs font-semibold text-slate-500">{item.company}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TailorPreviewView({ data, ai }: { data: TailorPreview; ai: AiDict }) {
  return (
    <div className="space-y-2">
      <Heading>{fill(ai.preview.changes, { n: data.changes })}</Heading>
      {data.latest && (
        <p key={data.changes} className="animate-rise rounded-2xl bg-violet-50 px-3 py-2 text-sm font-semibold text-violet-900">
          ✍️ {data.latest}
        </p>
      )}
    </div>
  );
}

export function LetterPreviewView({ data, ai }: { data: LetterPreview; ai: AiDict }) {
  return (
    <div className="space-y-2">
      <Heading>{ai.preview.letter}</Heading>
      <div className="max-h-72 space-y-3 overflow-y-auto rounded-2xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">
        {data.paragraphs.map((paragraph, i) => (
          <p key={i} className="animate-rise whitespace-pre-line">
            {paragraph}
            {i === data.paragraphs.length - 1 && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-violet-400 align-middle" />}
          </p>
        ))}
      </div>
    </div>
  );
}

const IN_CV = { yes: "bg-emerald-100 text-emerald-800", related: "bg-amber-100 text-amber-800", no: "bg-rose-100 text-rose-800" } as const;

export function AtsPreviewView({ data, ai }: { data: AtsPreview; ai: AiDict }) {
  return (
    <div className="space-y-2">
      <Heading>
        {data.title ? `${data.title} · ` : ""}
        {fill(ai.preview.keywords, { n: data.keywords.length })}
      </Heading>
      <ul className="flex flex-wrap gap-1.5">
        {data.keywords.map((keyword, i) => (
          <li key={i} className={`chip animate-pop ${keyword.inCv ? IN_CV[keyword.inCv] : "bg-slate-100 text-slate-500"}`}>
            {keyword.inCv === "yes" ? "✓ " : keyword.inCv === "no" ? "✗ " : keyword.inCv === "related" ? "≈ " : ""}
            {keyword.keyword}
          </li>
        ))}
      </ul>
    </div>
  );
}
