import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDictionary, getLocale, t, type Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import { getCurrentUser } from "@/lib/auth";
import type { JobCategory, Seniority } from "@/lib/jobs";
import { LearningPlan } from "@/lib/learning/plan";
import { createClient } from "@/lib/supabase/server";
import { StepCheck } from "./step-check";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: dict.learn.title, robots: { index: false } };
}

export default async function PlanPage({ params }: PageProps<"/[locale]/learn/[id]">) {
  const locale = await getLocale();
  const dict = await getDictionary(locale);
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-8">
      <Suspense fallback={<p className="text-sm text-slate-500">{dict.common.loading}</p>}>
        <Plan params={params} locale={locale} dict={dict} />
      </Suspense>
    </div>
  );
}

const PRIORITY_TONE = { high: "bg-red-100 text-red-800", medium: "bg-amber-100 text-amber-800", low: "bg-slate-100 text-slate-700" };

async function Plan({ params, locale, dict }: { params: Promise<{ id: string }>; locale: Locale; dict: Dictionary }) {
  const { id } = await params;
  if (!(await getCurrentUser()) || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: row } = await supabase.from("learning_plans").select("id, plan, completed_steps").eq("id", id).maybeSingle();
  if (!row) notFound();
  const plan = LearningPlan.parse(row.plan);
  const text = dict.learn;
  const done = new Set(row.completed_steps);
  const totalWeeks = plan.steps.reduce((sum, step) => sum + step.weeks, 0);
  const role = `${dict.category[plan.target.category as JobCategory] ?? plan.target.category} · ${dict.seniority[plan.target.seniority as Seniority] ?? plan.target.seniority}`;
  const search = (query: string) => `https://duckduckgo.com/?q=${encodeURIComponent(query)}`;

  return (
    <>
      <header className="space-y-2">
        <Link href={`/${locale}/learn`} className="text-sm text-indigo-700 hover:underline">
          ← {text.title}
        </Link>
        <h1 className="text-2xl font-bold">{t(text.planFor, { role })}</h1>
        <p className="text-sm text-slate-500">
          {t(text.meta, { weeks: totalWeeks, hours: plan.hoursPerWeek })} · {t(text.progress, { done: done.size, total: plan.steps.length })}
        </p>
        <p className="text-slate-700">{plan.summary}</p>
      </header>

      {plan.strengths.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{text.strengths}</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
            {plan.strengths.map((strength) => (
              <li key={strength}>{strength}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{text.gaps}</h2>
        <p className="text-sm text-slate-500">{plan.market.scope ? t(text.marketScope, { count: plan.market.jobs }) : t(text.marketAll, { count: plan.market.jobs })}</p>
        <ul className="space-y-2">
          {plan.gaps.map((gap) => (
            <li key={gap.skill} className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{gap.skill}</span>
                <span className={`rounded px-1.5 py-0.5 text-xs ${PRIORITY_TONE[gap.priority]}`}>{text.priority[gap.priority]}</span>
                {gap.share !== null && <span className="text-xs text-slate-500">{t(text.share, { share: gap.share })}</span>}
              </div>
              <p className="mt-1 text-slate-600">{gap.why}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{text.steps}</h2>
        <ol className="space-y-3">
          {plan.steps.map((step, index) => (
            <li key={index} className={`flex gap-3 rounded-lg border bg-white p-4 text-sm ${done.has(index) ? "border-emerald-200" : "border-slate-200"}`}>
              <StepCheck planId={row.id} step={index} done={done.has(index)} label={t(text.markDone, { step: index + 1 })} />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className={`font-semibold ${done.has(index) ? "text-slate-500 line-through" : ""}`}>
                    {index + 1}. {step.title}
                  </h3>
                  <span className="text-xs text-slate-500">{t(text.weeks, { weeks: step.weeks })}</span>
                </div>
                <p className="text-slate-700">{step.goal}</p>
                <p className="flex flex-wrap gap-1.5">
                  {step.topics.map((topic) => (
                    <span key={topic} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700">
                      {topic}
                    </span>
                  ))}
                </p>
                {step.resources.length > 0 && (
                  <p className="text-xs text-slate-600">
                    {text.resources}:{" "}
                    {step.resources.map((resource, i) => (
                      <span key={resource.name}>
                        {i > 0 && " · "}
                        <a href={search(resource.name)} target="_blank" rel="noopener noreferrer nofollow" className="text-indigo-700 hover:underline">
                          {resource.name}
                        </a>{" "}
                        <span className="text-slate-400">({text.kinds[resource.kind]})</span>
                      </span>
                    ))}
                  </p>
                )}
                <p className="text-xs text-slate-600">
                  <span className="font-medium">{text.doneWhen}:</span> {step.doneWhen}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{text.projects}</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {plan.projects.map((project) => (
            <article key={project.title} className="space-y-2 rounded-lg border border-slate-200 bg-white p-4 text-sm">
              <h3 className="font-semibold">{project.title}</h3>
              <p className="text-slate-700">{project.pitch}</p>
              <p className="flex flex-wrap gap-1.5">
                {project.skills.map((skill) => (
                  <span key={skill} className="rounded bg-indigo-50 px-1.5 py-0.5 text-xs text-indigo-800">
                    {skill}
                  </span>
                ))}
              </p>
              <ul className="list-disc space-y-0.5 pl-5 text-slate-600">
                {project.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
              {project.stretch && (
                <p className="text-xs text-slate-600">
                  <span className="font-medium">{text.stretch}:</span> {project.stretch}
                </p>
              )}
              <p className="text-xs text-slate-500">{project.shows}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
