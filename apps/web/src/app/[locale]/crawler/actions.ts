"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { startCrawler, stopCrawler, type StartError } from "@/lib/crawler";
import { createClient } from "@/lib/supabase/server";
import { loadTarget } from "@/lib/target";

export type CrawlActionResult = { error: StartError | "no_target" | "auth" } | undefined;

export async function startCrawl(): Promise<CrawlActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "auth" };
  // The crawler only sends postings that fit the desired position to the AI, so it needs one
  if (!(await loadTarget(await createClient(), user.id))) return { error: "no_target" };
  const { error } = await startCrawler();
  refresh();
  return error ? { error } : undefined;
}

export async function stopCrawl(): Promise<void> {
  if (!(await getCurrentUser())) return;
  await stopCrawler();
  refresh();
}
