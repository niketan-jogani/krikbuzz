import React, { useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  getSpeechRecognition,
  isVoiceInputSupported,
  speakText,
  stopSpeaking,
} from "../lib/voice.js";

const SUGGESTED = [
  "Who is the top scorer?",
  "Who is the best bowler?",
  "What is the run rate?",
  "How many sixes so far?",
  "Who won the 2011 World Cup?",
];

export function AskMatchPanel({ onAsk }) {
  const [question, setQuestion] = useState("");
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceSpeak, setVoiceSpeak] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState("");
  const recognitionRef = useRef(null);
  const endRef = useRef(null);

  const voiceSupported = isVoiceInputSupported();

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [items.length, busy]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort?.();
      stopSpeaking();
    };
  }, []);

  async function submitQuestion(qText) {
    const clean = String(qText || "").trim();
    if (!clean || busy) return;
    setQuestion("");
    setVoiceNotice("");
    setBusy(true);
    setItems((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", text: clean }]);
    try {
      const resp = await onAsk(clean);
      setItems((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "ai",
          text: resp.answer,
          refused: Boolean(resp.refused),
          grounded: resp.grounded !== false,
          source: resp.source,
          summaryLine: resp.matchSnapshot?.summaryLine,
        },
      ]);
      if (voiceSpeak && resp.answer) {
        speakText(resp.answer);
      }
    } catch (err) {
      setItems((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "ai",
          text: err.message || "Could not answer right now.",
          refused: true,
          grounded: false,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function handleVoiceToggle() {
    if (!voiceSupported) {
      setVoiceNotice("Voice recognition is not supported in this browser (try Chrome/Edge).");
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const SR = getSpeechRecognition();
    const recognition = new SR();
    recognition.lang = "en-IN";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    let finalTranscript = "";
    recognition.onstart = () => {
      setListening(true);
      setVoiceNotice("Listening… ask your match question.");
    };
    recognition.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalTranscript += chunk;
        else interim += chunk;
      }
      setQuestion((finalTranscript || interim).trim());
    };
    recognition.onerror = () => {
      setListening(false);
      setVoiceNotice("Could not capture voice input. Try again or type.");
    };
    recognition.onend = () => {
      setListening(false);
      const spoken = finalTranscript.trim();
      if (spoken) {
        setVoiceNotice("");
        void submitQuestion(spoken);
      }
    };
    recognition.start();
  }

  return (
    <div className="flex h-[460px] flex-col rounded-2xl border border-slate-800 bg-slate-950/60">
      <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-400" aria-hidden="true" />
          <h3 className="font-['Space_Grotesk'] text-sm font-bold text-white">Ask the Match</h3>
        </div>
        <button
          type="button"
          onClick={() => {
            if (voiceSpeak) stopSpeaking();
            setVoiceSpeak((v) => !v);
          }}
          aria-label={voiceSpeak ? "Mute spoken answers" : "Speak answers aloud"}
          title={voiceSpeak ? "Spoken reply ON" : "Spoken reply OFF"}
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition ${
            voiceSpeak
              ? "border-indigo-400/50 bg-indigo-500/20 text-indigo-200"
              : "border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200"
          }`}
        >
          {voiceSpeak ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
          <span>{voiceSpeak ? "Voice ON" : "Voice"}</span>
        </button>
      </div>

      {/* History */}
      <div className="slim-scroll flex-1 space-y-2.5 overflow-y-auto p-3" aria-live="polite">
        {items.length === 0 ? (
          <div className="space-y-3 py-2">
            <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/10 p-3 text-xs text-indigo-100">
              <div className="flex items-center gap-1.5 font-bold text-indigo-300">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Grounded in live DB stats — zero guesswork
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-indigo-200/80">
                Ask by text or tap the mic. Every stat is computed deterministically in code before reaching Gemini, and external questions are refused.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void submitQuestion(q)}
                  className="rounded-full border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-indigo-400/50 hover:text-white"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${
                item.role === "user"
                  ? "ml-8 border-indigo-500/35 bg-indigo-500/15 text-white"
                  : item.refused
                    ? "mr-4 border-amber-500/35 bg-amber-500/10 text-amber-100"
                    : "mr-4 border-slate-800 bg-slate-900/80 text-slate-200"
              }`}
            >
              <p>{item.text}</p>
              {item.role === "ai" && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span
                    className={`rounded px-1.5 py-0.5 font-semibold ${
                      item.refused
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-emerald-500/20 text-emerald-300"
                    }`}
                  >
                    {item.refused ? "Refused · Out of data" : "Grounded · Verified"}
                  </span>
                  {item.source && (
                    <span className="font-mono text-slate-500">{item.source}</span>
                  )}
                  {item.summaryLine && (
                    <span className="font-mono text-slate-500">· {item.summaryLine}</span>
                  )}
                </div>
              )}
            </div>
          ))
        )}
        {busy && (
          <div className="mr-8 flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2.5 text-xs text-slate-400">
            <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-400" />
            Checking verified match stats…
          </div>
        )}
        <div ref={endRef} />
      </div>

      {voiceNotice && (
        <p className="mx-3 mb-1.5 rounded-lg bg-indigo-500/15 px-2.5 py-1 text-[11px] text-indigo-200">
          {voiceNotice}
        </p>
      )}

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion(question);
        }}
        className="border-t border-slate-800 p-2.5"
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleVoiceToggle}
            aria-label={listening ? "Stop voice input" : "Ask by voice"}
            title={voiceSupported ? "Voice Ask the Match" : "Voice unavailable in this browser"}
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
              listening
                ? "animate-pulse border-rose-400 bg-rose-500/25 text-rose-200"
                : "border-slate-700/80 bg-slate-900 text-indigo-300 hover:border-indigo-400/50"
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={400}
            placeholder="Ask about score, batters, overs…"
            aria-label="Ask the match question"
            className="min-w-0 flex-1 rounded-xl border border-slate-700/80 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !question.trim()}
            aria-label="Submit question"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500 text-white transition hover:bg-indigo-400 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
