import { describe, expect, it } from "vitest";
import type { AiEvent } from "@/lib/ai/events";
import { previewAts, previewLetter, previewMatch, previewParsed, previewReview, previewTailor } from "@/lib/ai/previews";
import { streamTask, TaskError, TaskReporter } from "@/lib/ai/reporter";
import { plainBlocks } from "@/components/job-posting";

const PLAN = [
  { key: "read", weight: 10 },
  { key: "write", weight: 90 },
];

function collect() {
  const events: AiEvent[] = [];
  return { events, reporter: new TaskReporter(PLAN, (event) => events.push(event)) };
}

const progress = (events: AiEvent[]) => events.flatMap((event) => (event.type === "progress" ? [event.value] : []));

describe("TaskReporter", () => {
  it("reports steps, phases and progress that only moves forward", () => {
    const { events, reporter } = collect();
    reporter.step("read");
    reporter.step("write");
    const ai = reporter.ai((partial) => ({ seen: partial }));
    ai.thinking();
    ai.writing(0.5, { a: 1 });
    ai.writing(0.2, { a: 2 }); // a smaller fraction never moves the bar back

    expect(events.filter((e) => e.type === "step").map((e) => (e as { step: string }).step)).toEqual(["read", "write"]);
    expect(events.filter((e) => e.type === "phase").map((e) => (e as { phase: string }).phase)).toEqual([
      "working",
      "working",
      "thinking",
      "writing",
    ]);
    const values = progress(events);
    expect(values).toEqual([...values].sort((a, b) => a - b));
    expect(values.at(-1)).toBeCloseTo(0.1 + 0.9 * 0.5, 3);
    expect(events.filter((e) => e.type === "partial").at(-1)).toEqual({ type: "partial", data: { seen: { a: 2 } } });
  });

  it("gives a skipped step's share to the others", () => {
    const { events, reporter } = collect();
    reporter.skip("read");
    reporter.step("write");
    reporter.fraction(0.5);
    expect(progress(events).at(-1)).toBeCloseTo(0.5, 3);
  });

  it("rejects steps that are not in the plan", () => {
    expect(() => collect().reporter.step("nope")).toThrow(/Unknown step/);
  });
});

async function read(response: Response) {
  return (await response.text())
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as AiEvent);
}

describe("streamTask", () => {
  it("ends with full progress and the result", async () => {
    const events = await read(
      streamTask(PLAN, async (reporter) => {
        reporter.step("read");
        return { href: "/sr/cv/1" };
      }, () => "failed"),
    );
    expect(events.at(-2)).toEqual({ type: "progress", value: 1 });
    expect(events.at(-1)).toEqual({ type: "done", data: { href: "/sr/cv/1" } });
  });

  it("turns a thrown error into an error event", async () => {
    const events = await read(
      streamTask(PLAN, async () => {
        throw new TaskError("no_cv");
      }, (error) => (error instanceof TaskError ? error.code : "failed")),
    );
    expect(events.at(-1)).toEqual({ type: "error", error: "no_cv" });
    expect(events.some((event) => event.type === "done")).toBe(false);
  });
});

describe("previews of partial AI output", () => {
  it("read whatever has arrived without failing on cut-off objects", () => {
    expect(previewParsed({ data: { basics: { name: "Ana" }, experience: [{ title: "Dev", company: "X" }, {}], skills: [{ items: ["a", "b"] }] } })).toEqual({
      name: "Ana",
      headline: null,
      jobs: ["Dev · X"],
      skills: 2,
      schools: 0,
    });
    expect(previewParsed(null)).toEqual({ name: null, headline: null, jobs: [], skills: 0, schools: 0 });
    expect(previewLetter({ greeting: "Poštovani,", body: ["Prvi", null] }).paragraphs).toEqual(["Poštovani,", "Prvi"]);
    expect(previewTailor({ summary: { after: "Novi profil" }, add_skills: [{ skill: "Go" }] })).toEqual({ changes: 2, latest: "+ Go" });
    expect(previewAts({ keywords: [{ keyword: "SQL", in_cv: "yes" }, { keyword: "" }] }).keywords).toEqual([
      { keyword: "SQL", importance: null, inCv: "yes" },
    ]);
  });

  it("caps review scores like the final review does", () => {
    const preview = previewReview({ scores: { ats_format: { score: 5 }, impact: { score: 3.6 } } }, { ats_format: 3 });
    expect(preview.scores.slice(0, 3)).toEqual([
      { key: "ats_format", score: 3 },
      { key: "impact", score: 4 },
      { key: "market_skills", score: null },
    ]);
  });

  it("shows a match score only once it is complete", () => {
    expect(previewMatch({ score: 7 }).score).toBeNull();
    expect(previewMatch({ score: 75, verdict: "" }).score).toBe(75);
  });
});

describe("plainBlocks", () => {
  it("finds lists and headings in a plain-text posting", () => {
    expect(plainBlocks("Uvod o firmi.\n\nŠta tražimo:\n- Java\n- SQL\n\nNudimo platu.")).toEqual([
      { kind: "paragraph", text: "Uvod o firmi." },
      { kind: "heading", text: "Šta tražimo:" },
      { kind: "list", items: ["Java", "SQL"] },
      { kind: "paragraph", text: "Nudimo platu." },
    ]);
  });
});
