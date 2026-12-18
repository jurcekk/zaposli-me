import { describe, expect, it } from "vitest";
import { mentionsTechnology } from "./schema";

describe("mentionsTechnology", () => {
  const text = "Built apps in JavaScript and TypeScript on Node.js; used C++ and C#, deployed to Google Cloud via GitHub Actions.";

  it("matches whole technology names, case-insensitively", () => {
    for (const tech of ["JavaScript", "typescript", "Node.js", "C++", "C#"]) expect(mentionsTechnology(text, tech), tech).toBe(true);
  });

  it("doesn't match a name inside a longer one", () => {
    for (const tech of ["Java", "Go", "C", "Git", "Type"]) expect(mentionsTechnology(text, tech), tech).toBe(false);
  });

  it("handles names with dots and spaces", () => {
    expect(mentionsTechnology("Experience with .NET and Power BI", ".NET")).toBe(true);
    expect(mentionsTechnology("Experience with .NET and Power BI", "Power BI")).toBe(true);
    expect(mentionsTechnology("anything", "  ")).toBe(false);
  });
});
