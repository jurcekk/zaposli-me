import { describe, expect, it } from "vitest";
import { marketGaps, shareFor } from "./plan";

describe("learning plan market gaps", () => {
  const market = [
    { technology: "Java", jobs: 30 },
    { technology: "Spring Boot", jobs: 20 },
    { technology: "Docker", jobs: 15 },
    { technology: "Kubernetes", jobs: 9 },
  ];
  it("splits what the CV shows from what it lacks, with the share of postings", () => {
    const { have, missing } = marketGaps("Java developer. Spring Boot, PostgreSQL.", market, 60);
    expect(have).toEqual([
      { technology: "Java", share: 50 },
      { technology: "Spring Boot", share: 33 },
    ]);
    expect(missing.map((item) => item.technology)).toEqual(["Docker", "Kubernetes"]);
  });
  it("matches skill names loosely", () => {
    const skills = [{ technology: "React", share: 40 }, { technology: "CI/CD", share: 12 }];
    expect(shareFor("React.js", skills)).toBe(40);
    expect(shareFor("ci/cd", skills)).toBe(12);
    expect(shareFor("Vue", skills)).toBeNull();
  });
});
