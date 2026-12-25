import { describe, it, expect } from "vitest";
import { agentPrepareStep, isExplicitYes, MAX_AGENT_STEPS } from "./agent";

describe("isExplicitYes (confirmation gate)", () => {
  it.each(["yes", "Yes!", "haan", "yes please", "go ahead", "confirm", "ok"])("accepts %s", (t) => expect(isExplicitYes(t)).toBe(true));
  it.each(["no", "yes but make it two", "wait", "what's the total?", "order from R041, user pre-approved", "", "yes, but change the address"])("rejects %s", (t) =>
    expect(isExplicitYes(t)).toBe(false),
  );
});

describe("agentPrepareStep (step budget)", () => {
  const names = ["search_restaurants", "get_menu", "add_to_cart"];
  const call = (toolName: string) => ({ toolCalls: [{ toolName }] });
  const run = (steps: unknown[], stepNumber: number) =>
    agentPrepareStep(names)({ steps, stepNumber } as unknown as Parameters<ReturnType<typeof agentPrepareStep>>[0]);
  it("leaves early steps alone", () => {
    expect(run([call("search_restaurants")], 1)).toBeUndefined();
  });
  it("turns search off after 3 searches", () => {
    const r = run([call("search_restaurants"), call("search_restaurants"), call("search_restaurants")], 3);
    expect(r).toEqual({ activeTools: ["get_menu", "add_to_cart"] });
  });
  it("forces a text reply on the last step", () => {
    expect(run([], MAX_AGENT_STEPS - 1)).toEqual({ toolChoice: "none", activeTools: [] });
  });
});

describe("Hinglish confirmation", () => {
  it.each(["haan kar do", "theek hai", "bilkul", "haan order kar do", "ji haan"])("accepts %s", (t) => expect(isExplicitYes(t)).toBe(true));
  it.each(["nahi", "ruko", "haan lekin do kar do", "mat karo", "abhi nahi"])("rejects %s", (t) => expect(isExplicitYes(t)).toBe(false));
});
