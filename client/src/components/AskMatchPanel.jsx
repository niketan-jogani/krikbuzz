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
  "Who has taken the most wickets?",
  "What is the current run rate?",
  "How many sixes have been hit?",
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
          text: err.message || "Couldn't answer right now.",
          refused: true,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function handleVoiceToggle() {
    if (!voiceSupported) {
      setVoiceNotice("Voice input is available in Chrome and Edge.");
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
      setVoiceNotice("Couldn't hear that. Try again or type.");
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
    <div className="flex h-[480px] flex-col">
      <div className="slim-scroll flex-1 overflow-y-auto px-5 py-5" aria-live="polite">
        {items.length === 0 ? (
          <div className="space-y-5">
            <div>
              <h3 className="font-['Source_Serif_4'] text-xl font-medium tracking-[-0.01em] text-[#141413]">
                Ask anything about this match
              </h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#666560]">
                Answers come strictly from the recorded ball-by-ball stats. Questions outside this match are declined.
              </p>
            </div>
            <div className="space-y-2">
              {SUGGESTED.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void submitQuestion(q)}
                  className="block w-full rounded-xl border border-[#e6e4dd] bg-[#fafaf8] px-3.5 py-2.5 text-left text-[13px] text-[#2d2c29] transition hover:border-[#c9c7be] hover:bg-white"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <div
                key={item.id}
                className={
                  item.role === "user"
                    ? "ml-6 rounded-2xl bg-[#f1f0eb] px-4 py-2.5 text-[13px] text-[#141413]"
                    : "pr-2 text-[14px] leading-relaxed text-[#2d2c29]"
                }
              >
                <p>{item.text}</p>
                {item.role === "ai" && item.refused && (
                  <p className="mt-1.5 text-xs text-[#8a8982]">
                    Not available in this match&apos;s data.
                  </p>
                )}
              </div>
            ))}
            {busy && <p className="text-xs text-[#8a8982]">Checking match stats…</p>}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {voiceNotice && (
        <p className="px-5 pb-1.5 text-xs text-[#666560]">{voiceNotice}</p>
      )}

      {/* Claude / Google-style clean pill composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion(question);
        }}
        className="border-t border-[#eeede8] p-3.5"
      >
        <div className="flex items-center gap-1.5 rounded-full border border-[#dedcd5] bg-[#fafaf8] py-1 pl-1.5 pr-1 focus-within:border-[#141413] focus-within:bg-white">
          <button
            type="button"
            onClick={handleVoiceToggle}
            aria-label={listening ? "Stop voice input" : "Ask by voice"}
            title={voiceSupported ? "Ask with voice" : "Voice unavailable"}
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
              listening
                ? "bg-[#b91c1c] text-white"
                : "text-[#666560] hover:bg-[#edebe4] hover:text-[#141413]"
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" strokeWidth={1.75} /> : <Mic className="h-4 w-4" strokeWidth={1.75} />}
          </button>

          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={400}
            placeholder="Ask about scores, batters, overs…"
            aria-label="Ask the match question"
            className="min-w-0 flex-1 bg-transparent py-1.5 text-[13px] text-[#141413] placeholder-[#8a8982] focus:outline-none"
          />

          <button
            type="button"
            onClick={() => {
              if (voiceSpeak) stopSpeaking();
              setVoiceSpeak((v) => !v);
            }}
            aria-label={voiceSpeak ? "Turn off spoken answers" : "Read answers aloud"}
            title={voiceSpeak ? "Read aloud on" : "Read answers aloud"}
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
              voiceSpeak
                ? "bg-[#e8e6e0] text-[#141413]"
                : "text-[#8a8982] hover:bg-[#edebe4] hover:text-[#141413]"
            }`}
          >
            {voiceSpeak ? <Volume2 className="h-3.5 w-3.5" strokeWidth={1.75} /> : <VolumeX className="h-3.5 w-3.5" strokeWidth={1.75} />}
          </button>

          <button
            type="submit"
            disabled={busy || !question.trim()}
            aria-label="Send question"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#141413] text-white transition hover:bg-[#2b2a27] disabled:bg-[#d6d4cc]"
          >
            <ArrowUp className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
      </form>
    </div>
  );
}
