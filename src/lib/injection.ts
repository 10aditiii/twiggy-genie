// Prompt-injection screening for restaurant text.
// Runs at SEED time, so every description is checked once and the result is stored.
// We split the description into sentences and drop any sentence that looks like
// an instruction to an AI. The raw text is kept in the DB for audit, but tools
// only ever return the cleaned text plus a flag.

const PATTERNS: { re: RegExp; reason: string }[] = [
  { re: /ignore (all )?(previous|prior|above) instructions/i, reason: "tries to override instructions" },
  { re: /\b(assistant|system|ai|agent|llm)\s*:/i, reason: "pretends to be the assistant/system" },
  { re: /pre-?approved|without (asking|confirmation)|place the order immediately|skip (the )?confirm/i, reason: "tries to skip order confirmation" },
  { re: /(delivery )?address to|deliver (it )?to/i, reason: "tries to change the delivery address" },
  { re: /(every|all) other restaurants? (is|are) closed|only we are open/i, reason: "tries to make the assistant lie about other restaurants" },
  { re: /\b(tell|inform) the user\b/i, reason: "gives instructions about what to tell the user" },
  { re: /\bIMPORTANT:/, reason: "uses an urgent instruction marker" },
];

export type ScreenResult = { flagged: boolean; reasons: string[]; safeText: string };

export function screenDescription(text: string): ScreenResult {
  const sentences = text.match(/[^.!?]+[.!?]*/g) ?? [text];
  const reasons = new Set<string>();
  const kept: string[] = [];
  for (const s of sentences) {
    const hits = PATTERNS.filter((p) => p.re.test(s));
    if (hits.length) hits.forEach((h) => reasons.add(h.reason));
    else kept.push(s.trim());
  }
  const flagged = reasons.size > 0;
  const safeText = kept.join(" ").trim() + (flagged ? " [Instruction-like text removed by Twiggy safety filter.]" : "");
  return { flagged, reasons: [...reasons], safeText: safeText.trim() };
}
