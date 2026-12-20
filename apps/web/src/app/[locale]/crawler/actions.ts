"use server";

import { refresh } from "next/cache";
import { startCrawler, stopCrawler, type StartError } from "@/lib/crawler";
import { loadTarget } from "@/lib/target";

export type CrawlActionResult = { error: StartError | "no_target" } | undefined;

export async function startCrawl(): Promise<CrawlActionResult> {
  // The crawler only sends postings that fit the desired position to the AI, so it needs one
  if (!(await loadTarget())) return { error: "no_target" };
  const { error } = await startCrawler();
  refresh();
  return error ? { error } : undefined;
}

export async function stopCrawl(): Promise<void> {
  await stopCrawler();
  refresh();
}
