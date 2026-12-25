"use client";
// Voice in and out with the browser's own speech APIs (no server, no key).
// Speech in: Web Speech API recognition -> text. That text is sent exactly like typed text,
// so a spoken "yes" goes through the same server-side confirmation gate as a typed one.
// Speech out: speechSynthesis reads Genie's replies when the user turns it on.
import { useCallback, useEffect, useRef, useState } from "react";

type Recognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
};

function recognitionCtor(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Markdown and emoji make poor speech: keep the words. */
export function speakable(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, "")
    .replace(/[*_`#>|]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "")
    .replace(/₹/g, "rupees ")
    .replace(/\s+/g, " ")
    .trim();
}

export function useVoice(onText: (text: string) => void) {
  const [canListen, setCanListen] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakOn, setSpeakOn] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const rec = useRef<Recognition | null>(null);

  useEffect(() => {
    setCanListen(!!recognitionCtor());
    setCanSpeak(typeof window !== "undefined" && "speechSynthesis" in window);
  }, []);

  const listen = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    if (listening) return rec.current?.stop();
    window.speechSynthesis?.cancel();
    const r = new Ctor();
    r.lang = "en-IN"; // Indian English; also transcribes Hinglish words like "haan" in Latin script
    r.interimResults = false;
    r.continuous = false;
    r.maxAlternatives = 1;
    // One utterance = one message. Some browsers (Chrome on Android) fire many results for one sentence,
    // each a longer version of the last ("Some", "Something", "Something spicy"...). So we only remember
    // the newest transcript and send it once, when recognition ends.
    let latest = "";
    let sent = false;
    r.onresult = (e) => {
      const results = Array.from(e.results);
      const last = results[results.length - 1];
      const text = last?.[0]?.transcript?.trim();
      if (text) latest = text;
    };
    r.onerror = (e) => setVoiceError(e.error === "not-allowed" ? "Microphone permission was denied." : e.error === "no-speech" ? "I didn't hear anything." : `Voice input stopped (${e.error}).`);
    r.onend = () => {
      setListening(false);
      if (!sent && latest) {
        sent = true;
        onText(latest);
      }
    };
    rec.current = r;
    setVoiceError("");
    setListening(true);
    r.start();
  }, [listening, onText]);

  const speak = useCallback(
    (md: string) => {
      if (!speakOn || !canSpeak) return;
      const text = speakable(md);
      if (!text) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text.slice(0, 600));
      u.lang = "en-IN";
      window.speechSynthesis.speak(u);
    },
    [speakOn, canSpeak],
  );

  const toggleSpeak = useCallback(() => {
    setSpeakOn((v) => {
      if (v) window.speechSynthesis?.cancel();
      return !v;
    });
  }, []);

  return { canListen, canSpeak, listening, speakOn, voiceError, listen, speak, toggleSpeak };
}
