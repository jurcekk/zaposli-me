import { describe, expect, it } from "vitest";
import { searchPattern, searchTerms } from "./jobs";

const matches = (q: string, text: string) => searchTerms(q).every((term) => new RegExp(searchPattern(term)).test(text));

describe("job search words", () => {
  const text = "senior full stack .net developer c# asp.net javascript react node.js go ai team scalable systems";
  it("matches whole short words, not parts of longer ones", () => {
    expect(matches("java", text)).toBe(false);
    expect(matches("javascript", text)).toBe(true);
    expect(matches("go", text)).toBe(true);
    expect(matches("ai", "email detail")).toBe(false);
    expect(matches("rust", "trust and safety")).toBe(false);
    expect(matches("scala", text)).toBe(false);
  });
  it("handles symbols in technology names", () => {
    expect(matches("c#", text)).toBe(true);
    expect(matches(".net", text)).toBe(true);
    expect(matches("js", text)).toBe(true);
    expect(matches("c++", text)).toBe(false);
  });
  it("lets longer words match as prefixes", () => {
    expect(matches("develop", text)).toBe(true);
    expect(matches("React Node", text)).toBe(true);
  });
});
