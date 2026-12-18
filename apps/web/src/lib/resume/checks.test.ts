import { describe, expect, it } from "vitest";
import { findJmbg, findPersonalData, overallScore, runChecks, scoreCaps, type FileFacts } from "./checks";
import type { ResumeData } from "./schema";

// A made-up JMBG with a valid date (01.01.1990) and control digit
const JMBG = "0101990711233";

const facts: FileFacts = { kind: "pdf", pages: 1, words: 400, hasPhoto: false, links: [], isLinkedInExport: false };

function resume(overrides: Partial<ResumeData> = {}): ResumeData {
  return {
    basics: {
      name: "Ana Test",
      headline: "Backend Developer",
      email: "ana@example.com",
      phone: "+381 64 123 4567",
      location: "Novi Sad",
      links: [{ label: "GitHub", url: "https://github.com/ana-test" }],
      summary: null,
    },
    experience: [
      {
        company: "Firma",
        title: "Developer",
        location: null,
        start: "2021-03",
        end: null,
        current: true,
        bullets: ["Reduced API latency by 40%", "Built payment service in Go", "Mentored 2 juniors", "Wrote docs"],
      },
    ],
    education: [{ institution: "FTN", degree: "BSc", field: "Computer Science", start: "2016", end: "2020" }],
    skills: [{ group: null, items: ["Go", "PostgreSQL"] }],
    projects: [],
    languages: [],
    certifications: [],
    ...overrides,
  };
}

const status = (results: ReturnType<typeof runChecks>, key: string) => results.find((r) => r.key === key)?.status;

describe("findJmbg", () => {
  it("finds a JMBG with a valid control digit", () => {
    expect(findJmbg(`JMBG: ${JMBG}, Beograd`)).toBe(JMBG);
  });
  it("ignores numbers with a wrong control digit or impossible date", () => {
    expect(findJmbg("0101990711234")).toBeNull();
    expect(findJmbg("3816412345678")).toBeNull(); // phone number: day 38
    expect(findJmbg(`${JMBG}9`)).toBeNull(); // 14 digits
  });
});

describe("findPersonalData", () => {
  it("detects Serbian, English and Cyrillic phrasing", () => {
    expect(findPersonalData("Datum rođenja: 12.03.1995.")).toEqual(["birth_date"]);
    expect(findPersonalData("Date of birth: 1995-03-12, Marital status: single")).toEqual(["birth_date", "marital_status"]);
    expect(findPersonalData("Држављанство: српско")).toEqual(["nationality"]);
  });
  it("doesn't flag ordinary CV text", () => {
    expect(findPersonalData("Built a single-page app; born-digital documents; 5 years of Java")).toEqual([]);
  });
});

describe("runChecks", () => {
  it("passes a clean CV", () => {
    const results = runChecks("ana@example.com +381 64 123 4567", facts, resume(), "mid");
    for (const key of ["length", "contact", "links", "sections", "experience_dates", "quantified", "jmbg", "personal_data", "photo"]) {
      expect(status(results, key), key).toBe("pass");
    }
    expect(status(results, "summary")).toBe("pass"); // the headline counts
  });

  it("flags local convention problems", () => {
    const text = `Ana Test, JMBG ${JMBG}, datum rođenja 01.01.1990, bračno stanje: udata`;
    const results = runChecks(text, { ...facts, hasPhoto: true }, resume(), "mid");
    expect(status(results, "jmbg")).toBe("fail");
    expect(results.find((r) => r.key === "personal_data")?.value).toEqual(["birth_date", "marital_status"]);
    expect(status(results, "photo")).toBe("warn");
  });

  it("flags long CVs, missing contact and unquantified bullets", () => {
    const data = resume({
      basics: { ...resume().basics, email: null, phone: null, links: [] },
      experience: [{ ...resume().experience[0], start: null, bullets: ["Worked on backend", "Fixed bugs", "Attended meetings"] }],
      skills: [],
    });
    const results = runChecks("no contact here", { ...facts, pages: 4 }, data, "senior");
    expect(status(results, "length")).toBe("fail");
    expect(status(results, "contact")).toBe("fail");
    expect(status(results, "links")).toBe("warn");
    expect(status(results, "sections")).toBe("fail");
    expect(status(results, "experience_dates")).toBe("warn");
    expect(status(results, "quantified")).toBe("fail");
  });

  it("estimates DOCX length from the word count", () => {
    const results = runChecks("", { ...facts, kind: "docx", pages: null, words: 1200 }, resume(), "mid");
    expect(results.find((r) => r.key === "length")).toEqual({ key: "length", status: "warn", value: 3 });
  });
});

describe("scores", () => {
  it("caps categories the checks rule out", () => {
    const results = runChecks(`JMBG ${JMBG}`, { ...facts, pages: 5 }, resume(), "mid");
    const caps = scoreCaps(results);
    expect(caps.local_conventions).toBe(1);
    expect(caps.ats_format).toBe(3);
    expect(caps.impact).toBe(5);
  });

  it("weights categories and rounds to one decimal", () => {
    expect(overallScore({ ats_format: 4, impact: 3, market_skills: 4, local_conventions: 5 })).toBe(3.8);
    expect(overallScore({ ats_format: 5, impact: 5, market_skills: 5, local_conventions: 5 })).toBe(5);
    expect(overallScore({ ats_format: 1, impact: 1, market_skills: 1, local_conventions: 1 })).toBe(1);
  });
});
