import { describe, expect, it } from "vitest";
import { withDistinctLabels } from "./options";

describe("withDistinctLabels", () => {
  it("adds the time only to CVs that share a name", () => {
    const options = withDistinctLabels([
      { id: "1", label: "Frontend developer", isPrimary: true, added: "18. dec 19:05" },
      { id: "2", label: "Backend, English", isPrimary: false, added: "18. dec 19:30" },
      { id: "3", label: "Frontend developer", isPrimary: false, added: "19. dec 08:12" },
    ]);
    expect(options).toEqual([
      { id: "1", label: "Frontend developer (18. dec 19:05)", isPrimary: true },
      { id: "2", label: "Backend, English", isPrimary: false },
      { id: "3", label: "Frontend developer (19. dec 08:12)", isPrimary: false },
    ]);
  });
});
