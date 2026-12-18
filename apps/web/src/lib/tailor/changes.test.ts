import { describe, expect, it } from "vitest";
import { emptyResume } from "@/lib/resume/document";
import type { ResumeData } from "@/lib/resume/schema";
import { applyChanges, buildChanges, introducedClaims, numbersIn, prioritizeSkills, type Proposal } from "./changes";

function cv(): ResumeData {
  const data = emptyResume();
  data.basics.headline = "Java programer";
  data.basics.summary = "Programer sa 5 godina iskustva.";
  data.experience = [
    {
      company: "Firma",
      title: "Java programer",
      location: null,
      start: "2019-03",
      end: null,
      current: true,
      bullets: ["Razvoj web servisa u Javi i Spring Boot-u", "Pisanje SQL upita za Oracle bazu", "Održavanje koda"],
    },
  ];
  data.skills = [{ group: null, items: ["Git", "Java", "Spring Boot", "SQL"] }];
  data.projects = [{ name: "Shop", description: "Online prodavnica", technologies: ["Docker"], url: null }];
  return data;
}

const empty: Proposal = { headline: null, summary: null, bullets: [], add_skills: [] };
const jobTech = ["Java", "Spring Boot", "REST", "Kubernetes", "Docker"];

describe("introducedClaims", () => {
  const text = "Razvoj web servisa u Javi i Spring Boot-u. 5 godina iskustva.";
  it("is empty for a rephrasing", () => {
    expect(introducedClaims("Razvijao REST-olike web servise u Spring Boot-u", "Razvoj web servisa", text, ["Spring Boot", "Kubernetes"])).toEqual([]);
  });
  it("flags new technologies and numbers", () => {
    expect(introducedClaims("Deploy na Kubernetes, 30% brže", "Razvoj", text, ["Kubernetes"])).toEqual(["Kubernetes", "30%"]);
  });
  it("accepts numbers the CV already has, however they're written", () => {
    expect(introducedClaims("5 godina iskustva", "", text, [])).toEqual([]);
    expect(numbersIn("3,5 godine, 45%, 200k korisnika, 10+ ljudi")).toEqual(["3,5", "45%", "200k", "10+"]);
  });
});

describe("prioritizeSkills", () => {
  it("puts the job's technologies first, the rest in their order", () => {
    expect(prioritizeSkills([{ group: null, items: ["Git", "SQL", "Spring Boot", "Java"] }], ["Java", "Spring Boot"])).toEqual([
      { group: null, items: ["Java", "Spring Boot", "Git", "SQL"] },
    ]);
  });
  it("moves the most relevant group up and returns null when nothing changes", () => {
    const skills = [
      { group: "Alati", items: ["Git"] },
      { group: "Jezici", items: ["Java"] },
    ];
    expect(prioritizeSkills(skills, ["Java"])?.map((group) => group.group)).toEqual(["Jezici", "Alati"]);
    expect(prioritizeSkills([{ group: null, items: ["Java", "Git"] }], ["Java"])).toBeNull();
  });
});

describe("buildChanges", () => {
  it("accepts a safe rewrite and flags one that adds claims", () => {
    const changes = buildChanges(
      {
        ...empty,
        bullets: [
          { id: "0.0", after: "Razvoj REST web servisa u Javi i Spring Boot-u", reason: "REST" },
          { id: "0.1", after: "Optimizacija SQL upita na Kubernetes-u, 40% brže", reason: "x" },
        ],
      },
      cv(),
      jobTech,
    );
    const bullets = changes.filter((change) => change.kind === "bullet");
    // "REST" is a job technology the CV doesn't name: flagged, even though it's only a word
    expect(bullets[0]).toMatchObject({ bullet: 0, flags: ["REST"], accepted: false });
    expect(bullets[1]).toMatchObject({ bullet: 1, flags: ["Kubernetes", "40%"], accepted: false });
  });

  it("drops no-op rewrites, unknown and repeated bullet ids", () => {
    const changes = buildChanges(
      {
        ...empty,
        headline: { after: "  java programer ", reason: "same" },
        bullets: [
          { id: "0.2", after: "Održavanje koda", reason: "same" },
          { id: "3.0", after: "x", reason: "no such job" },
          { id: "0.9", after: "x", reason: "no such bullet" },
          { id: "bad", after: "x", reason: "bad id" },
          { id: "0.1", after: "Pisanje i optimizacija SQL upita za Oracle bazu", reason: "ok" },
          { id: "0.1", after: "Duplikat", reason: "repeat" },
        ],
      },
      cv(),
      jobTech,
    );
    expect(changes.filter((change) => change.kind !== "skills_order")).toEqual([
      expect.objectContaining({ kind: "bullet", bullet: 1, accepted: true, flags: [] }),
    ]);
  });

  it("new skills always wait for confirmation; evidence must be in the CV", () => {
    const changes = buildChanges(
      {
        ...empty,
        add_skills: [
          { skill: "Docker", evidence: "technologies: Docker" },
          { skill: "Docker", evidence: null },
          { skill: "Kubernetes", evidence: "Deploy na Kubernetes" },
          { skill: "java", evidence: null },
        ],
      },
      cv(),
      jobTech,
    );
    const skills = changes.filter((change) => change.kind === "add_skill");
    expect(skills).toEqual([
      expect.objectContaining({ skill: "Docker", evidence: null, flags: ["Docker"], accepted: false }),
      expect.objectContaining({ skill: "Kubernetes", evidence: null, flags: ["Kubernetes"], accepted: false }),
    ]);
  });

  it("keeps evidence that is a real quote", () => {
    const [change] = buildChanges({ ...empty, add_skills: [{ skill: "Oracle", evidence: "sql upita za  ORACLE bazu" }] }, cv(), []);
    expect(change).toMatchObject({ kind: "add_skill", evidence: "sql upita za  ORACLE bazu", flags: [] });
  });
});

describe("applyChanges", () => {
  it("applies only accepted changes, in a safe order", () => {
    const data = cv();
    const changes = buildChanges(
      {
        headline: { after: "Backend Java programer", reason: "" },
        summary: null,
        bullets: [{ id: "0.1", after: "Pisanje i optimizacija SQL upita za Oracle bazu", reason: "" }],
        add_skills: [{ skill: "Docker", evidence: null }],
      },
      data,
      jobTech,
    );
    const tailored = applyChanges(data, changes.map((change) => (change.kind === "add_skill" ? { ...change, accepted: true } : change)));
    expect(tailored.basics.headline).toBe("Backend Java programer");
    expect(tailored.experience[0].bullets[1]).toBe("Pisanje i optimizacija SQL upita za Oracle bazu");
    expect(tailored.skills[0].items).toEqual(["Java", "Spring Boot", "Git", "SQL", "Docker"]);
    // The original is untouched
    expect(data.basics.headline).toBe("Java programer");
    expect(applyChanges(data, changes.map((change) => ({ ...change, accepted: false })))).toEqual(data);
  });

  it("skips a bullet change whose text no longer matches", () => {
    const data = cv();
    const [change] = buildChanges({ ...empty, bullets: [{ id: "0.1", after: "Pisanje i optimizacija SQL upita", reason: "" }] }, data, []);
    data.experience[0].bullets[1] = "Izmenjeno u međuvremenu";
    expect(applyChanges(data, [change]).experience[0].bullets[1]).toBe("Izmenjeno u međuvremenu");
  });
});

describe("buildChanges skill names", () => {
  it("drops long items that are requirements, not skills", () => {
    const changes = buildChanges(
      { ...empty, add_skills: [{ skill: "Degree in software or a related field", evidence: null }, { skill: "CI/CD", evidence: null }] },
      cv(),
      [],
    );
    expect(changes.map((change) => (change.kind === "add_skill" ? change.skill : change.kind))).toEqual(["CI/CD"]);
  });
});
