import { describe, it, expect } from "vitest";
import { mealFor, suggestionsFor } from "./suggestions";

const ist = (hhmm: string) => new Date(`2026-12-25T${hhmm}:00+05:30`);
describe("time-of-day suggestions (India time)", () => {
  it.each([
    ["08:00", "breakfast"],
    ["13:00", "lunch"],
    ["17:00", "snacks"],
    ["20:00", "dinner"],
    ["23:30", "late_night"],
    ["02:00", "late_night"],
  ])("%s IST is %s", (t, meal) => expect(mealFor(ist(t))).toBe(meal));
  it("always offers 'my usual'", () => expect(suggestionsFor(ist("13:00")).starters).toContain("Order my usual"));
});
