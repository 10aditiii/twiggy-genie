// One switch for the LLM. Change LLM_PROVIDER / LLM_MODEL in .env, nothing else.
// LLM_FALLBACK_MODELS (comma list) are tried in order if the main model errors,
// e.g. Gemini's free tier returning "high demand" (503) or a quota error (429).
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { wrapLanguageModel, type LanguageModel } from "ai";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_FALLBACKS = "gemini-3.1-flash-lite,gemini-3-flash-preview";

function base(name: string) {
  const provider = process.env.LLM_PROVIDER ?? "google";
  if (provider === "groq") return createGroq({ apiKey: process.env.GROQ_API_KEY })(name);
  return createGoogleGenerativeAI({ apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY })(name);
}

/** How many calls fell back to another model (reported by the eval script). */
export const llmStats = { fallbacks: 0 };

// If a model hasn't started answering within this time, move on to the next one instead of
// leaving the user looking at a silent chat (free-tier models can stall for 20 s or more).
const FIRST_BYTE_TIMEOUT_MS = Number(process.env.LLM_FIRST_BYTE_TIMEOUT_MS ?? 15_000);

function withTimeout<T>(p: PromiseLike<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${label} did not start answering within ${ms / 1000}s`)), ms);
    Promise.resolve(p).then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); },
    );
  });
}

export function getModel(): LanguageModel {
  const primary = process.env.LLM_MODEL || DEFAULT_MODEL;
  const fallbacks = (process.env.LLM_FALLBACK_MODELS ?? DEFAULT_FALLBACKS).split(",").map((s) => s.trim()).filter((s) => s && s !== primary).map(base);
  return wrapLanguageModel({
    model: base(primary),
    middleware: {
      specificationVersion: "v4",
      wrapGenerate: async ({ doGenerate, params }) => {
        try {
          return await doGenerate();
        } catch (e) {
          for (const m of fallbacks) {
            try {
              console.warn(`[llm] ${primary} failed (${(e as Error).message?.slice(0, 80)}), trying ${m.modelId}`);
              llmStats.fallbacks++;
              return await m.doGenerate(params);
            } catch (e2) {
              e = e2;
            }
          }
          throw e;
        }
      },
      wrapStream: async ({ doStream, params }) => {
        try {
          return await withTimeout(doStream(), FIRST_BYTE_TIMEOUT_MS, primary);
        } catch (e) {
          for (const [i, m] of fallbacks.entries()) {
            try {
              console.warn(`[llm] ${primary} stream failed (${(e as Error).message?.slice(0, 80)}), trying ${m.modelId}`);
              llmStats.fallbacks++;
              // The last model gets no timeout: a slow answer beats no answer.
              const call = m.doStream(params);
              return await (i < fallbacks.length - 1 ? withTimeout(call, FIRST_BYTE_TIMEOUT_MS, m.modelId) : call);
            } catch (e2) {
              e = e2;
            }
          }
          throw e;
        }
      },
    },
  });
}

export const modelLabel = () => `${process.env.LLM_PROVIDER ?? "google"}:${process.env.LLM_MODEL || DEFAULT_MODEL}`;

// USD per 1M tokens, used only to REPORT cost in evals (we run on the free tier, so actual cost is $0).
// Approximate Gemini Flash paid rates; update if Google changes prices.
export const PRICE_PER_M = { input: 0.3, output: 2.5 };
