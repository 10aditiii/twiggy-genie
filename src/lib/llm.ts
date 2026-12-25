// One switch for the LLM. Change LLM_PROVIDER / LLM_MODEL in .env, nothing else.
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import type { LanguageModel } from "ai";

export function getModel(): LanguageModel {
  const provider = process.env.LLM_PROVIDER ?? "google";
  const model = process.env.LLM_MODEL ?? "gemini-3.6-flash";
  if (provider === "groq") return createGroq({ apiKey: process.env.GROQ_API_KEY })(model);
  return createGoogleGenerativeAI({ apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY })(model);
}

export const modelLabel = () => `${process.env.LLM_PROVIDER ?? "google"}:${process.env.LLM_MODEL ?? "gemini-3.6-flash"}`;

// USD per 1M tokens, used only to REPORT cost in evals (free tier is $0 in practice).
// Update if Google changes prices.
export const PRICE_PER_M = { input: 0.3, output: 2.5 };
