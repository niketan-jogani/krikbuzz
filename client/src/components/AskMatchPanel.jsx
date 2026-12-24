import React, { useEffect, useRef, useState } from "react";
import { ArrowUp, Mic, MicOff, Volume2, VolumeX } from "lucide-react";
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
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function handleVoiceToggle() {
    if (!voiceSupported) {
      setVoiceNotice("Voice input requires Chrome or Edge.");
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
      setVoiceNotice("Listening…");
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
      setVoiceNotice("Voice capture failed. Try typing instead.");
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
    <div className="flex h-[460px] flex-col">
      <div className="flex items-center justify-between border-b border-[#1f1f1f] px-4 py-2.5">
        <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#a3a3a3]">
          Ask the Match
        </span>
        <button
          type="button"
          onClick={() => {
            if (voiceSpeak) stopSpeaking();
            setVoiceSpeak((v) => !v);
          }}
          aria-label={voiceSpeak ? "Mute spoken answers" : "Speak answers aloud"}
          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] transition ${
            voiceSpeak
              ? "border-white bg-white text-[#0a0a0a]"
              : "border-[#262626] text-[#737373] hover:text-white"
          }`}
        >
          {voiceSpeak ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
          <span>TTS</span>
        </button>
      </div>

      <div className="slim-scroll flex-1 overflow-y-auto px-4 py-3" aria-live="polite">
        {items.length === 0 ? (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-[#737373]">
              Answers are generated strictly from computed match statistics. Unanswerable or external questions are refused.
            </p>
            <div className="space-y-1">
              <p className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#525252]">
                Suggested
              </p>
              {SUGGESTED.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void submitQuestion(q)}
                  className="block w-full rounded-md border border-[#1f1f1f] bg-[#0e0e0e] px-3 py-2 text-left text-xs text-[#d4d4d4] transition hover:border-[#404040] hover:text-white"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item.id}
                className={
                  item.role === "user"
                    ? "border-l-2 border-white pl-3 text-xs font-medium text-white"
                    : "rounded-md border border-[#262626] bg-[#0e0e0e] p-3 text-xs leading-relaxed text-[#d4d4d4]"
                }
              >
                <p>{item.text}</p>
                {item.role === "ai" && (
                  <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-[#525252]">
                    {item.refused ? "Refused · Outside match data" : "Verified"}
                    {item.source ? ` · ${item.source}` : ""}
                    {item.summaryLine ? ` · ${item.summaryLine}` : ""}
                  </p>
                )}
              </div>
            ))}
            {busy && <p className="font-mono text-[11px] text-[#525252]">Querying match data…</p>}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {voiceNotice && (
        <p className="px-4 pb-1.5 font-mono text-[10px] text-[#a3a3a3]">{voiceNotice}</p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion(question);
        }}
        className="border-t border-[#1f1f1f] p-3"
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleVoiceToggle}
            aria-label={listening ? "Stop voice input" : "Ask by voice"}
            title={voiceSupported ? "Voice input" : "Voice unavailable"}
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border transition ${
              listening
                ? "border-[#dc2626] bg-[#dc2626] text-white"
                : "border-[#262626] text-[#a3a3a3] hover:border-[#404040] hover:text-white"
            }`}
          >
            {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          </button>
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={400}
            placeholder="Ask about score, batters, overs…"
            aria-label="Ask the match question"
            className="min-w-0 flex-1 rounded-md border border-[#262626] bg-[#0a0a0a] px-3 py-2 text-xs text-white placeholder-[#525252] focus:border-[#737373] focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !question.trim()}
            aria-label="Submit question"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white text-[#0a0a0a] transition hover:bg-[#e5e5e5] disabled:opacity-30"
          >
            <ArrowUp className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
      </form>
    </div>
  );
}
