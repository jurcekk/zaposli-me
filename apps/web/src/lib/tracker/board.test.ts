import { describe, expect, it } from "vitest";
import { appliedAtFor, daysUntil } from "./board";

describe("tracker helpers", () => {
  const now = new Date("2026-12-18T22:30:00Z"); // 23:30 in Belgrade
  it("dates an application when it leaves 'saved', once", () => {
    expect(appliedAtFor("saved", null, now)).toBeNull();
    expect(appliedAtFor("applied", null, now)).toBe(now.toISOString());
    expect(appliedAtFor("interview", "2026-12-01T10:00:00.000Z", now)).toBe("2026-12-01T10:00:00.000Z");
  });
  it("counts reminder days by the Belgrade calendar", () => {
    expect(daysUntil("2026-12-18T23:10:00Z", now)).toBe(1); // already the 19th in Belgrade
    expect(daysUntil("2026-12-18T08:00:00Z", now)).toBe(0);
    expect(daysUntil("2026-12-16T08:00:00Z", now)).toBe(-2);
  });
});
