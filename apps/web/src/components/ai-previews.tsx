"use client";

import { Briefcase, Check, CircleCheck, CircleDashed, CircleMinus, CircleX, GraduationCap, Lightbulb, PenLine, Wrench, X } from "lucide-react";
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
  <p className="eyebrow mb-2 text-violet-300">{children}</p>
);

export function ParsePreviewView({ data, ai }: { data: ParsePreview; ai: AiDict }) {
  return (
    <div className="space-y-3">
      <Heading>{ai.preview.found}</Heading>
      {(data.name || data.headline) && (
        <div className="animate-pop">
          {data.name && <p className="text-lg font-semibold text-fg">{data.name}</p>}
          {data.headline && <p className="text-fg-muted">{data.headline}</p>}
        </div>
      )}
      {data.jobs.length > 0 && (
        <ul className="space-y-1.5">
          {data.jobs.map((job, i) => (
            <li key={`${i}-${job}`} className="flex animate-rise items-center gap-2 text-sm text-fg-muted">
              <Briefcase aria-hidden className="size-3.5 shrink-0 text-fg-subtle" />
              {job}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {data.skills > 0 && <span className="chip tone-brand animate-pop"><Wrench aria-hidden />{fill(ai.preview.skills, { n: data.skills })}</span>}
        {data.schools > 0 && <span className="chip animate-pop"><GraduationCap aria-hidden />{fill(ai.preview.schools, { n: data.schools })}</span>}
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
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {data.scores.map(({ key, score }) => (
          <li key={key} className="flex items-center justify-between gap-2 rounded-lg bg-raised px-3 py-2">
            <span className="text-sm text-fg-muted">{categories[key] ?? key}</span>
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
        <span className="chip tone-ai animate-pop"><Lightbulb aria-hidden />{fill(ai.preview.suggestions, { n: data.suggestions })}</span>
      )}
    </div>
  );
}

const MET_ICON = {
  yes: { icon: CircleCheck, className: "text-emerald-400" },
  partly: { icon: CircleMinus, className: "text-amber-400" },
  no: { icon: CircleX, className: "text-rose-400" },
} as const;

/** Whether the CV meets a requirement: a check, a half or a cross once the AI has decided; a dashed ring until then. */
function MetIcon({ met }: { met: keyof typeof MET_ICON | null | undefined }) {
  if (!met) return <CircleDashed aria-hidden className="mt-0.5 size-4 shrink-0 text-fg-subtle" />;
  const { icon: Icon, className } = MET_ICON[met];
  return <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 animate-pop ${className}`} />;
}

export function MatchPreviewView({ data, ai }: { data: MatchPreview; ai: AiDict }) {
  return (
    <div className="flex flex-wrap items-start gap-4">
      <div className="min-w-0 flex-1 space-y-2">
        <Heading>{ai.preview.requirements}</Heading>
        <ul className="space-y-1.5">
          {data.requirements.map((item, i) => (
            <li key={i} className="flex animate-rise items-start gap-2 text-sm text-fg-muted">
              <MetIcon met={item.met} />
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
          <li key={i} className="flex animate-rise items-center gap-3 rounded-lg bg-raised px-3 py-2">
            <ScoreRing score={item.score} size={44} stroke={5} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-fg">{item.title}</p>
              <p className="truncate text-xs text-fg-subtle">{item.company}</p>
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
        <p key={data.changes} className="tone-ai flex animate-rise gap-2 rounded-lg px-3 py-2 text-sm">
          <PenLine aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          {data.latest}
        </p>
      )}
    </div>
  );
}

export function LetterPreviewView({ data, ai }: { data: LetterPreview; ai: AiDict }) {
  return (
    <div className="space-y-2">
      <Heading>{ai.preview.letter}</Heading>
      <div className="max-h-72 space-y-3 overflow-y-auto rounded-lg bg-raised p-4 text-sm leading-relaxed text-fg-muted">
        {data.paragraphs.map((paragraph, i) => (
          <p key={i} className="animate-rise whitespace-pre-line">
            {paragraph}
            {i === data.paragraphs.length - 1 && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-violet-300 align-middle" />}
          </p>
        ))}
      </div>
    </div>
  );
}

const IN_CV = { yes: "tone-success", related: "tone-warning", no: "tone-danger" } as const;

export function AtsPreviewView({ data, ai }: { data: AtsPreview; ai: AiDict }) {
  return (
    <div className="space-y-2">
      <Heading>
        {data.title ? `${data.title} · ` : ""}
        {fill(ai.preview.keywords, { n: data.keywords.length })}
      </Heading>
      <ul className="flex flex-wrap gap-1.5">
        {data.keywords.map((keyword, i) => (
          <li key={i} className={`chip animate-pop ${keyword.inCv ? IN_CV[keyword.inCv] : ""}`}>
            {keyword.inCv === "yes" ? <Check aria-hidden /> : keyword.inCv === "no" ? <X aria-hidden /> : keyword.inCv === "related" ? <span aria-hidden>≈</span> : null}
            {keyword.keyword}
          </li>
        ))}
      </ul>
    </div>
  );
}
