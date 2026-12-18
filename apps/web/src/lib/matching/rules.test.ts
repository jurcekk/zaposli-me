import { describe, expect, it } from "vitest";
import { emptyResume } from "@/lib/resume/document";
import { fitsPreferences, isCandidate, matchLevel, resumeEmbeddingText, seniorityFits } from "./rules";

const anyPrefs = { cities: [], workModes: [], remoteAbroad: true };
const job = { seniority: "mid", work_mode: "hybrid", remote_abroad: false, cities: ["Beograd"] };

describe("seniorityFits", () => {
  it("allows one level up or down and any senior-or-above pair", () => {
    expect(seniorityFits("mid", "senior")).toBe(true);
    expect(seniorityFits("junior", "senior")).toBe(false);
    expect(seniorityFits("intern", "mid")).toBe(false);
    expect(seniorityFits("lead", "senior")).toBe(true);
    expect(seniorityFits("senior", "lead")).toBe(true);
  });
  it("treats unknown as fitting", () => {
    expect(seniorityFits(null, "lead")).toBe(true);
    expect(seniorityFits("junior", "unknown")).toBe(true);
  });
});

describe("fitsPreferences", () => {
  it("accepts everything with no preferences", () => {
    expect(fitsPreferences({ ...job, remote_abroad: true }, anyPrefs)).toBe(true);
  });
  it("filters by work mode, but not jobs with an unknown one", () => {
    const prefs = { ...anyPrefs, workModes: ["remote"] };
    expect(fitsPreferences(job, prefs)).toBe(false);
    expect(fitsPreferences({ ...job, work_mode: "remote" }, prefs)).toBe(true);
    expect(fitsPreferences({ ...job, work_mode: null }, prefs)).toBe(true);
  });
  it("filters by city; remote jobs and jobs without a city stay", () => {
    const prefs = { ...anyPrefs, cities: ["Novi Sad"] };
    expect(fitsPreferences(job, prefs)).toBe(false);
    expect(fitsPreferences({ ...job, cities: ["Beograd", "Novi Sad"] }, prefs)).toBe(true);
    expect(fitsPreferences({ ...job, work_mode: "remote" }, prefs)).toBe(true);
    expect(fitsPreferences({ ...job, cities: [] }, prefs)).toBe(true);
  });
  it("drops remote work abroad when not wanted", () => {
    expect(fitsPreferences({ ...job, remote_abroad: true }, { ...anyPrefs, remoteAbroad: false })).toBe(false);
  });
  it("isCandidate also checks the level", () => {
    expect(isCandidate({ ...job, seniority: "lead" }, "junior", anyPrefs)).toBe(false);
    expect(isCandidate(job, "junior", anyPrefs)).toBe(true);
  });
});

describe("matchLevel", () => {
  it("follows the rubric bands", () => {
    expect([90, 85, 84, 70, 69, 50, 49, 0].map(matchLevel)).toEqual(
      ["strong", "strong", "good", "good", "partial", "partial", "weak", "weak"],
    );
  });
});

describe("resumeEmbeddingText", () => {
  it("has the same shape as the crawler's job text and skips empty lines", () => {
    const data = emptyResume();
    data.basics.headline = "Backend Developer";
    data.skills = [{ group: "Languages", items: ["Java", "SQL"] }];
    data.projects = [{ name: "Shop", description: "Online shop", url: null, technologies: ["Java", "React"] }];
    const text = resumeEmbeddingText(data, "backend", "mid");
    expect(text.split("\n").slice(0, 3)).toEqual([
      "Backend Developer",
      "Category: backend; seniority: mid",
      "Technologies: Java, SQL, React",
    ]);
    expect(text).not.toMatch(/\n\n/);
  });

  it("puts the desired position first when there is one", () => {
    const data = emptyResume();
    data.basics.headline = "Backend Developer";
    const text = resumeEmbeddingText(data, "backend", "mid", "Looking for: Data engineer; data");
    expect(text.split("\n").slice(0, 2)).toEqual(["Looking for: Data engineer; data", "Backend Developer"]);
  });
});
