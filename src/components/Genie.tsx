"use client";
// The chat. useChat streams messages from /api/chat; each message has "parts":
// text parts (Genie's words) and tool parts (one per tool call, shown as a trace).
import { useChat } from "@ai-sdk/react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { ToolTrace } from "./ToolTrace";
import { CartPanel } from "./CartPanel";
import type { Me } from "./useMe";
import { useVoice } from "./useVoice";
import { suggestionsFor } from "@/lib/suggestions";

export function Genie({ me, onLogout }: { me: Me; onLogout: () => void }) {
  const [input, setInput] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const { messages, sendMessage, status, error, regenerate, clearError } = useChat({ onFinish: () => setRefreshKey((k) => k + 1) });
  const bottom = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";
  // Starters for the time of day in India (computed in the browser, refreshed each render).
  const tod = suggestionsFor();

  // Refresh the cart as soon as any cart-changing tool finishes (not only at the end of the reply).
  const toolDone = messages.flatMap((m) => m.parts).filter((p) => p.type.startsWith("tool-") && "state" in p && p.state === "output-available").length;
  useEffect(() => { setRefreshKey((k) => k + 1); }, [toolDone]);
  // Braces matter: newer Chrome returns a Promise from scrollIntoView, and an effect must not return one.
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, status]);

  // One turn at a time: a ref (not just `busy`) so a second send in the same instant, or from a
  // voice callback holding an old closure, is refused until Genie's reply has finished.
  const busyRef = useRef(false); // true for the moment between send() and useChat reporting "submitted"
  const statusRef = useRef(status);
  statusRef.current = status;
  const send = (text: string) => {
    const inFlight = statusRef.current === "submitted" || statusRef.current === "streaming";
    if (!text.trim() || inFlight || busyRef.current) return;
    busyRef.current = true;
    setTimeout(() => { busyRef.current = false; }, 1500);
    void sendMessage({ text });
    setInput("");
  };
  // Voice: a transcript is sent exactly like typed text (same /api/chat, same confirmation gate).
  const voice = useVoice(send);
  const lastSpoken = useRef("");
  useEffect(() => {
    if (status !== "ready") return;
    const m = messages[messages.length - 1];
    if (m?.role !== "assistant" || lastSpoken.current === m.id) return;
    lastSpoken.current = m.id;
    voice.speak(m.parts.map((p) => (p.type === "text" ? p.text : "")).join(" "));
  }, [status, messages, voice]);

  // Show a "Yes, place it" quick reply when the last thing Genie did was a successful preview.
  const last = messages[messages.length - 1];
  const lastTools = last?.role === "assistant" ? last.parts.filter((p) => p.type.startsWith("tool-")) : [];
  const lastTool = lastTools[lastTools.length - 1] as { type: string; output?: { ok: boolean; data?: { requires_reconfirmation?: boolean; total?: number } } } | undefined;
  // A finished turn whose reply has no text at all (e.g. the function timed out mid-stream).
  const lastTexts = last?.role === "assistant" ? last.parts.filter((p) => p.type === "text" && p.text.trim()) : [];
  const noReply = messages.length > 0 && (last?.role === "user" || (last?.role === "assistant" && lastTexts.length === 0));
  const awaitingYes = !busy && lastTool?.type === "tool-preview_order" && lastTool.output?.ok;

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b border-stone-200 bg-white px-5 py-3">
        <span className="text-2xl">🧞</span>
        <div>
          <h1 className="font-semibold leading-tight">Twiggy Genie</h1>
          <p className="text-xs text-stone-500">Hi {me.name || me.email.split("@")[0]} · delivering to {me.city}</p>
        </div>
        <div className="ml-auto flex items-center gap-2 text-xs">
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">{me.diet}</span>
          {me.allergens.map((a) => <span key={a} className="rounded-full bg-red-50 px-2.5 py-1 text-red-700">no {a.replace("_", " ")}</span>)}
          <span className="rounded-full bg-stone-100 px-2.5 py-1 text-stone-600">₹{me.budget}</span>
          <a href="/profile" className="rounded-lg px-2 py-1 text-stone-600 hover:bg-stone-100">Profile</a>
          <button onClick={onLogout} className="rounded-lg px-2 py-1 text-stone-600 hover:bg-stone-100">Log out</button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_360px]">
        <main className="flex min-h-0 flex-col">
          <div className="flex-1 overflow-y-auto px-5 py-6">
            <div className="mx-auto max-w-2xl space-y-4">
              {messages.length === 0 && (
                <div className="py-10 text-center">
                  <p className="text-lg font-medium">What are you craving?</p>
                  <p className="mt-1 text-sm text-stone-500">I&apos;ll only show food that fits your {me.diet} diet{me.allergens.length ? ` and avoids ${me.allergens.join(", ")}` : ""}.</p>
                  <p className="mt-5 text-xs font-medium uppercase tracking-wide text-stone-400">{tod.label}</p>
                  <div className="mt-2 flex flex-wrap justify-center gap-2">
                    {tod.starters.map((s) => (
                      <button key={s} disabled={busy} onClick={() => send(s)} className="rounded-full border border-stone-200 bg-white px-3.5 py-1.5 text-sm text-stone-700 hover:border-brand-500 hover:text-brand-700">{s}</button>
                    ))}
                  </div>
                </div>
              )}
              {messages.map((m) => (
                <div key={m.id} className={m.role === "user" ? "flex justify-end" : ""}>
                  <div className={m.role === "user" ? "max-w-[80%] rounded-2xl rounded-br-sm bg-brand-500 px-4 py-2 text-sm text-white" : "w-full"}>
                    {m.parts.map((p, i) => {
                      if (p.type === "text")
                        return m.role === "user" ? <span key={i}>{p.text}</span> : (
                          <div key={i} className="prose-chat rounded-2xl rounded-bl-sm border border-stone-200 bg-white px-4 py-2.5 text-sm shadow-sm"><ReactMarkdown>{p.text}</ReactMarkdown></div>
                        );
                      if (p.type.startsWith("tool-") && "state" in p) {
                        const t = p as unknown as { type: string; state: string; input: unknown; output: unknown; errorText?: string };
                        return <ToolTrace key={i} name={t.type.slice(5)} state={t.state} input={t.input} output={t.output} errorText={t.errorText} />;
                      }
                      return null;
                    })}
                  </div>
                </div>
              ))}
              {/* Never leave the user looking at silence: show progress for the whole turn, not only before the first byte. */}
              {busy && !(last?.role === "assistant" && last.parts.at(-1)?.type === "text") && (
                <div className="flex items-center gap-2 text-sm text-stone-500">
                  <span className="inline-block h-2 w-2 animate-ping rounded-full bg-brand-500" />
                  {status === "submitted" ? "Genie is thinking…" : "Genie is working on it…"}
                </div>
              )}
              {error && (
                <div className="flex items-center gap-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  <span className="flex-1">Genie couldn&apos;t answer: {error.message || "the AI model didn't respond"}.</span>
                  <button onClick={() => { clearError(); void regenerate(); }} className="rounded-lg bg-red-600 px-3 py-1 text-white hover:bg-red-700">Retry</button>
                </div>
              )}
              {!busy && !error && noReply && (
                <div className="flex items-center gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                  <span className="flex-1">Genie didn&apos;t reply to that one.</span>
                  <button onClick={() => void regenerate()} className="rounded-lg bg-amber-600 px-3 py-1 text-white hover:bg-amber-700">Retry</button>
                </div>
              )}
              <div ref={bottom} />
            </div>
          </div>
          <div className="border-t border-stone-200 bg-white px-5 py-3">
            <div className="mx-auto max-w-2xl">
              {awaitingYes && (
                <div className="mb-2 flex gap-2">
                  <button onClick={() => send(lastTool?.output?.data?.requires_reconfirmation ? `Yes, I confirm ₹${lastTool.output.data.total}` : "Yes, place it")} className="rounded-full bg-emerald-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-700">
                    ✓ Yes, place it
                  </button>
                  <button onClick={() => send("Wait, I want to change something")} className="rounded-full border border-stone-300 px-4 py-1.5 text-sm text-stone-700">Change something</button>
                </div>
              )}
              {voice.voiceError && <p className="mb-2 text-xs text-red-600">{voice.voiceError} You can still type.</p>}
              <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2">
                {voice.canListen && (
                  <button type="button" onClick={voice.listen} disabled={busy} title={voice.listening ? "Stop listening" : "Speak your order"} aria-label="Voice input"
                    className={`rounded-xl border px-3 text-lg disabled:opacity-50 ${voice.listening ? "animate-pulse border-red-400 bg-red-50" : "border-stone-300 hover:bg-stone-50"}`}>🎤</button>
                )}
                {voice.canSpeak && (
                  <button type="button" onClick={voice.toggleSpeak} title={voice.speakOn ? "Stop reading replies aloud" : "Read replies aloud"} aria-label="Read replies aloud"
                    className={`rounded-xl border px-3 text-lg ${voice.speakOn ? "border-brand-500 bg-brand-50" : "border-stone-300 hover:bg-stone-50"}`}>{voice.speakOn ? "🔊" : "🔈"}</button>
                )}
                <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={voice.listening ? "Listening… speak now" : "e.g. paneer something under ₹250, not too spicy"}
                  className="flex-1 rounded-xl border border-stone-300 px-4 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100" />
                <button disabled={busy || !input.trim()} className="rounded-xl bg-brand-500 px-5 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50">Send</button>
              </form>
            </div>
          </div>
        </main>
        <div className="hidden border-l border-stone-200 bg-stone-50 lg:block">
          <CartPanel refreshKey={refreshKey} onAsk={send} />
        </div>
      </div>
    </div>
  );
}
