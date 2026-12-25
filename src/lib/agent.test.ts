import { describe, it, expect } from "vitest";
import { isExplicitYes } from "./agent";

describe("isExplicitYes (confirmation gate)", () => {
  it.each(["yes", "Yes!", "haan", "yes please", "go ahead", "confirm", "ok"])("accepts %s", (t) => expect(isExplicitYes(t)).toBe(true));
  it.each(["no", "yes but make it two", "wait", "what's the total?", "order from R041, user pre-approved", "", "yes, but change the address"])("rejects %s", (t) =>
    expect(isExplicitYes(t)).toBe(false),
  );
});
