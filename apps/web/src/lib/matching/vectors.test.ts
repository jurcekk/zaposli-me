import { describe, expect, it } from "vitest";
import { cosineSimilarity, mostSimilar } from "./vectors";

const v = (...values: number[]) => Float32Array.from(values);

describe("cosineSimilarity", () => {
  it("is 1 for the same direction, 0 for orthogonal and -1 for opposite vectors", () => {
    expect(cosineSimilarity(v(1, 2, 3), v(2, 4, 6))).toBeCloseTo(1);
    expect(cosineSimilarity(v(1, 0), v(0, 1))).toBeCloseTo(0);
    expect(cosineSimilarity(v(1, 1), v(-1, -1))).toBeCloseTo(-1);
  });

  it("is 0 for vectors of different lengths or zero vectors", () => {
    expect(cosineSimilarity(v(1, 0), v(1, 0, 0))).toBe(0);
    expect(cosineSimilarity(v(0, 0), v(1, 0))).toBe(0);
  });
});

describe("mostSimilar", () => {
  it("returns the closest items first, without their vectors", () => {
    const items = [
      { id: "far", embedding: v(0, 1) },
      { id: "close", embedding: v(1, 0.1) },
      { id: "other-model", embedding: v(1, 0, 0) },
      { id: "middle", embedding: v(1, 1) },
    ];
    const found = mostSimilar(v(1, 0), items, 2);
    expect(found.map((item) => item.id)).toEqual(["close", "middle"]);
    expect(found[0]).not.toHaveProperty("embedding");
    expect(found[0].similarity).toBeGreaterThan(found[1].similarity);
  });
});
