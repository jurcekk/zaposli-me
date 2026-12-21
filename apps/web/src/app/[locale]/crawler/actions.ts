"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { JOB_SOURCES, startCrawler, stopCrawler, type JobSource, type StartError } from "@/lib/crawler";
import { loadTarget } from "@/lib/target";

export type CrawlError = StartError | "no_target";

/** Starts fetching from the given sources (any combination of them). */
export async function startCrawl(sources: JobSource[]): Promise<{ error?: CrawlError }> {
  const parsed = z.array(z.enum(JOB_SOURCES)).min(1).safeParse(sources);
  if (!parsed.success) return { error: "no_sources" };
  // The crawler only sends postings that fit the desired position to the AI, so it needs one
  if (!(await loadTarget())) return { error: "no_target" };
  const { error } = await startCrawler(parsed.data);
  refresh();
  return { error };
}

export async function stopCrawl(): Promise<{ ok: true }> {
  await stopCrawler();
  refresh();
  return { ok: true };
}
