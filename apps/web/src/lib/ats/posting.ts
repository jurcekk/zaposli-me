import "server-only";
import type { TaskReporter } from "@/lib/ai/reporter";
import { fetchJobText } from "./fetch-job";

/** A posting from outside our listings: its text and, when it came from a link, the page's address. */
export type Posting = { text: string; url: string | null };

const MIN_CHARS = 200; // less than this can't be a whole posting
export const MAX_POSTING_CHARS = 20_000;

/** Reads the posting the person gave, as pasted text or as a link (the "fetch" step). Null when it's too short. */
export async function readPosting(input: { text: string; url: string }, reporter?: TaskReporter): Promise<Posting | null> {
  let posting: Posting = { text: input.text.trim(), url: null };
  if (!posting.text && input.url.trim()) {
    reporter?.step("fetch");
    const page = await fetchJobText(input.url.trim());
    posting = { text: [page.title, page.text].filter(Boolean).join("\n"), url: page.url };
  } else {
    reporter?.skip("fetch");
  }
  return posting.text.length < MIN_CHARS ? null : { ...posting, text: posting.text.slice(0, MAX_POSTING_CHARS) };
}
