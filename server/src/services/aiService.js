import { GoogleGenAI } from "@google/genai";
import { config } from "../config.js";
import { verifyAnswerGrounding } from "../engine/cricket.js";

let geminiClient = null;
let rateLimitedUntil = 0;
function getGemini() {
  if (!config.geminiApiKey) return null;
  if (Date.now() < rateLimitedUntil) return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({ apiKey: config.geminiApiKey });
  }
  return geminiClient;
}

function handleGeminiError(tag, err) {
  const msg = String(err?.message || "");
  if (msg.includes("429") || /quota|rate.?limit|resource.?exhausted/i.test(msg)) {
    rateLimitedUntil = Date.now() + 60_000;
    console.warn(`[ai:${tag}] Rate limited — pausing Gemini calls for 60s and using fallback`);
  } else {
    console.warn(`[ai:${tag}] Gemini failed, using fallback:`, msg);
  }
}

export function isGeminiEnabled() {
  return Boolean(config.geminiApiKey);
}

// ---------- Fallback moderation (cricket-slang safe!) ----------
const ABUSIVE_PATTERNS = [
  /\b(fuck|fucking|fucker|shithead|asshole|bitch|bastard|dickhead|motherfucker|cunt|whore|slut|retard|nigger|faggot)\b/i,
  /\b(chutiya|madarchod|bhenchod|bhosdike|gaand|gandu|harami|randi|kamina|kutte)\b/i,
  /\b(kill yourself|kys|go die|i will kill you|threaten you|rape)\b/i,
  /\b(you(?:'re| are)\s+(?:an?\s+)?(?:idiot|moron|trash|loser|stupid|scum|garbage))\b/i,
  /\b(shut\s*(?:the\s*fuck\s*)?up\s+(?:idiot|moron|loser|fool|bitch))\b/i,
  /\b(hate\s+(?:all\s+)?(?:indians|australians|muslims|hindus|christians|jews|blacks|whites))\b/i,
];

const CRICKET_SLANG_PHRASES = [
  /\bkilled\s+(?:it|that|the\s+chase|that\s+shot|that\s+ball|that\s+over)\b/gi,
  /\bdestroyed\s+(?:the\s+bowler|that\s+ball|that\s+over|the\s+stumps|the\s+target)\b/gi,
  /\bmurdered\s+(?:that\s+shot|that\s+ball|the\s+bowling)\b/gi,
  /\bcrushed\s+(?:it|that|australia|india|them|the\s+target|the\s+ball)\b/gi,
  /\bsmashed\s+(?:it|that|him|them|a\s+six|a\s+four)\b/gi,
  /\bdead\s+ball\b/gi,
  /\battack\s+the\s+stumps\b/gi,
];

export function moderateWithFallback(rawText) {
  const text = String(rawText || "").trim();
  if (!text) return { allowed: false, reason: "Message cannot be empty", source: "fallback" };

  // Strip benign cricket slang expressions before running abuse checks
  let scrubbed = text;
  for (const re of CRICKET_SLANG_PHRASES) {
    scrubbed = scrubbed.replace(re, " ");
  }

  for (const pattern of ABUSIVE_PATTERNS) {
    if (pattern.test(scrubbed)) {
      return {
        allowed: false,
        reason: "Message blocked for abusive or harassing language.",
        source: "fallback",
      };
    }
  }
  return { allowed: true, reason: "", source: "fallback" };
}

export async function moderateChatMessage(text) {
  const fastCheck = moderateWithFallback(text);
  if (!fastCheck.allowed) {
    return fastCheck;
  }

  const ai = getGemini();
  if (!ai) {
    return fastCheck;
  }

  try {
    const interaction = await ai.interactions.create({
      model: config.geminiModelFast,
      store: false,
      system_instruction: [
        "You are a real-time chat moderator for a live cricket match app called Krikbuzz Live.",
        "Block hate speech, slurs, profanity, direct insults/harassment, threats, sexual abuse, or severe spam.",
        "ALLOW enthusiastic cricket banter and normal cricket slang like 'destroyed the bowler', 'killed that chase', 'smashed him', 'dead ball', 'murdered that shot', 'what a thrashing', 'go India', 'Australia on fire'.",
        "Return JSON strictly matching the schema.",
      ].join(" "),
      input: JSON.stringify({ message: text }),
      generation_config: { max_output_tokens: 400 },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            allowed: { type: "boolean" },
            reason: { type: "string" },
          },
          required: ["allowed", "reason"],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text || "{}");
    if (typeof parsed.allowed === "boolean") {
      return {
        allowed: parsed.allowed,
        reason: parsed.allowed ? "" : parsed.reason || "Blocked by AI moderation policy.",
        source: "gemini",
      };
    }
  } catch (err) {
    handleGeminiError("moderation", err);
  }

  return fastCheck;
}

// ---------- Ball-by-ball commentary (M6a — grounded in ball data ONLY) ----------
export function buildFallbackCommentary(ball) {
  const { bowler, batter, ballInOverLabel, runsBatter, runsExtras, runsTotal, extraType, isWicket, wicketType, dismissedBatter } = ball;

  if (isWicket) {
    const outName = dismissedBatter || batter;
    if (wicketType === "run_out") {
      return `${ballInOverLabel} WICKET! Disaster in the middle — ${outName} is run out!`;
    }
    if (wicketType === "bowled") {
      return `${ballInOverLabel} OUT! ${bowler} crashes through ${outName}'s defences — timber!`;
    }
    if (wicketType === "lbw") {
      return `${ballInOverLabel} WICKET! ${bowler} traps ${outName} right in front, LBW!`;
    }
    if (wicketType === "stumped") {
      return `${ballInOverLabel} OUT! ${outName} dances down, misses ${bowler}, and is stumped!`;
    }
    return `${ballInOverLabel} WICKET! ${outName} departs off ${bowler}, caught in the deep!`;
  }
  if (extraType === "wide") {
    return `${ballInOverLabel} Wide ball from ${bowler}, ${runsExtras} extra run${runsExtras > 1 ? "s" : ""} added.`;
  }
  if (extraType === "noball") {
    return runsBatter > 0
      ? `${ballInOverLabel} No-ball! ${batter} cashes in for ${runsBatter} (${runsTotal} total off the delivery).`
      : `${ballInOverLabel} No-ball from ${bowler}, ${runsExtras} extra run conceded.`;
  }
  if (extraType === "bye") {
    return `${ballInOverLabel} ${runsExtras} bye${runsExtras > 1 ? "s" : ""} taken as the ball slips past the keeper.`;
  }
  if (extraType === "legbye") {
    return `${ballInOverLabel} Off the pad for ${runsExtras} leg-bye${runsExtras > 1 ? "s" : ""}.`;
  }
  if (runsBatter === 6) {
    return `${ballInOverLabel} SIX! ${batter} sends ${bowler} soaring into the stands!`;
  }
  if (runsBatter === 4) {
    return `${ballInOverLabel} FOUR! Crisp stroke by ${batter} off ${bowler} to the fence.`;
  }
  if (runsBatter === 0) {
    return `${ballInOverLabel} Dot ball — tidy delivery from ${bowler} to ${batter}.`;
  }
  return `${ballInOverLabel} ${batter} works ${bowler} away for ${runsBatter} run${runsBatter > 1 ? "s" : ""}.`;
}

export async function generateBallCommentary(ball, scoreLine) {
  const fallback = buildFallbackCommentary(ball);
  const ai = getGemini();
  if (!ai) {
    return { text: fallback, source: "fallback" };
  }

  try {
    const ballFacts = {
      overLabel: ball.ballInOverLabel,
      ballNumberInOver: ball.legalBallInOver,
      isEndOfOver: Boolean(ball.isLegal && ball.legalBallInOver === 6),
      batter: ball.batter,
      bowler: ball.bowler,
      runsBatter: ball.runsBatter,
      runsExtras: ball.runsExtras,
      runsTotal: ball.runsTotal,
      extraType: ball.extraType,
      isWicket: ball.isWicket,
      wicketType: ball.wicketType,
      dismissedBatter: ball.dismissedBatter,
      eventTag: ball.eventTag,
      scoreAfterBall: scoreLine,
    };

    const interaction = await ai.interactions.create({
      model: config.geminiModelFast,
      store: false,
      system_instruction:
        "You are a lively cricket commentator writing exactly ONE crisp sentence (max 22 words) for a single ball. Note: overLabel '1.0' means the 6th and FINAL ball of over 1, not the start. Use ONLY facts present in the JSON payload. Never invent shot angles not implied, venues, weather, historical stats, or extra numbers.",
      input: JSON.stringify(ballFacts),
      generation_config: { max_output_tokens: 250 },
    });

    const text = (interaction.output_text || "").replace(/\s+/g, " ").trim();
    if (text) {
      return { text, source: "gemini" };
    }
  } catch (err) {
    handleGeminiError("commentary", err);
  }

  return { text: fallback, source: "fallback" };
}

// ---------- Ask the Match (M6b — strictly grounded + anti-hallucination!) ----------
const OUT_OF_SCOPE_PATTERNS = [
  /\b(weather|rain|temperature|forecast|humidity|pitch report|stadium capacity|ticket|tickets|price|salary|net worth)\b/i,
  /\b(who will win|predict the winner|odds|betting|win probability|who is going to win)\b/i,
  /\b(world cup|ipl|ashes|champions trophy|career|all[- ]time|history|20\d{2}|19\d{2}|last year|previous match|ranking|icc)\b/i,
  /\b(wife|girlfriend|age|height|birthday|born|instagram|twitter|net worth|coach|umpire|owner)\b/i,
];

export function isLikelyOutOfScope(question, context) {
  const q = String(question || "").trim();
  for (const re of OUT_OF_SCOPE_PATTERNS) {
    if (re.test(q)) {
      // Allow if question explicitly mentions this match's venue/round
      if (/venue|where/i.test(q) && /venue/i.test(q)) return false;
      return true;
    }
  }
  // Mentioning a specific cricket legend not in this match
  const knownOutside = ["don bradman", "sachin", "tendulkar", "dhoni", "ponting", "warne", "lara", "babar", "stokes", "root", "williamson"];
  const contextText = JSON.stringify(context).toLowerCase();
  for (const name of knownOutside) {
    if (q.toLowerCase().includes(name) && !contextText.includes(name)) {
      return true;
    }
  }
  return false;
}

export function answerWithFallback(question, context) {
  const q = String(question || "").toLowerCase().trim();

  if (!q) {
    return {
      answer: "Please ask a question about the current match data (for example: 'Who is the top scorer?' or 'What is the current score?').",
      grounded: true,
      refused: true,
      source: "fallback",
    };
  }

  if (isLikelyOutOfScope(q, context)) {
    return {
      answer:
        "I can only answer questions from this live match's stored ball-by-ball data. I don't have external info like historical records, career stats, weather, or future predictions.",
      grounded: true,
      refused: true,
      source: "fallback",
    };
  }

  const active = context.match.activeInnings === 1 ? context.innings1 : context.innings2;

  if (q.includes("top scorer") || q.includes("highest score") || q.includes("most runs") || q.includes("leading run")) {
    if (!context.topScorer) {
      return {
        answer: "No runs have been scored yet in this round.",
        grounded: true,
        refused: false,
        source: "fallback",
      };
    }
    const ts = context.topScorer;
    return {
      answer: `${ts.name} (${ts.team}) is the top scorer with ${ts.runs} runs off ${ts.balls} balls (${ts.fours} fours, ${ts.sixes} sixes, SR ${ts.strikeRate}).`,
      grounded: true,
      refused: false,
      source: "fallback",
    };
  }

  if (q.includes("best bowler") || q.includes("most wickets") || q.includes("top wicket") || q.includes("leading wicket")) {
    if (!context.bestBowler) {
      return {
        answer: "No deliveries have been bowled yet in this round.",
        grounded: true,
        refused: false,
        source: "fallback",
      };
    }
    const bb = context.bestBowler;
    return {
      answer: `${bb.name} (${bb.team}) leads the bowling figures with ${bb.wickets}/${bb.runs} in ${bb.overs} overs (economy ${bb.economy}).`,
      grounded: true,
      refused: false,
      source: "fallback",
    };
  }

  if (q.includes("six") || q.includes("6s")) {
    return {
      answer: `There have been ${context.totals.totalSixes} sixes in this match so far (${context.innings1.sixes} in innings 1, ${context.innings2.sixes} in innings 2).`,
      grounded: true,
      refused: false,
      source: "fallback",
    };
  }

  if (q.includes("four") || q.includes("4s") || q.includes("boundar")) {
    return {
      answer: `Total boundaries so far: ${context.totals.totalFours} fours and ${context.totals.totalSixes} sixes.`,
      grounded: true,
      refused: false,
      source: "fallback",
    };
  }

  if (q.includes("extra") || q.includes("wide") || q.includes("no ball") || q.includes("noball")) {
    return {
      answer: `Total extras: ${context.totals.totalExtras} (${active.team} innings has ${active.extras.total}: ${active.extras.wide} wides, ${active.extras.noball} no-balls, ${active.extras.bye} byes, ${active.extras.legbye} leg-byes).`,
      grounded: true,
      refused: false,
      source: "fallback",
    };
  }

  if (q.includes("run rate") || q.includes("crr") || q.includes("rrr") || q.includes("required")) {
    const reqPart =
      context.innings2.requiredRunRate !== null && context.match.activeInnings === 2
        ? ` Required run rate is ${context.innings2.requiredRunRate} (${context.innings2.runsNeeded} needed off ${context.innings2.remainingBalls} balls).`
        : "";
    return {
      answer: `${active.team}'s current run rate is ${active.runRate} at ${active.runs}/${active.wickets} in ${active.overs} overs.${reqPart}`,
      grounded: true,
      refused: false,
      source: "fallback",
    };
  }

  if (q.includes("target") || q.includes("need") || q.includes("chase")) {
    if (!context.match.target) {
      return {
        answer: `First innings is still underway (${context.innings1.team} ${context.innings1.runs}/${context.innings1.wickets} in ${context.innings1.overs} overs), so no target has been set yet.`,
        grounded: true,
        refused: false,
        source: "fallback",
      };
    }
    return {
      answer: `The target is ${context.match.target}. ${context.innings2.team} is ${context.innings2.runs}/${context.innings2.wickets} (${context.innings2.overs} overs), needing ${context.innings2.runsNeeded} runs off ${context.innings2.remainingBalls} balls.`,
      grounded: true,
      refused: false,
      source: "fallback",
    };
  }

  if (q.includes("score") || q.includes("status") || q.includes("happening")) {
    const inn2Part =
      context.innings2.legalBalls > 0 || context.match.activeInnings === 2
        ? ` ${context.innings2.team}: ${context.innings2.runs}/${context.innings2.wickets} (${context.innings2.overs} ov).`
        : "";
    return {
      answer: `${context.match.title} — ${context.innings1.team}: ${context.innings1.runs}/${context.innings1.wickets} (${context.innings1.overs} ov).${inn2Part} Status: ${context.match.resultText}.`,
      grounded: true,
      refused: false,
      source: "fallback",
    };
  }

  if (q.includes("crease") || q.includes("batting") || q.includes("striker") || q.includes("bowler") || q.includes("partnership")) {
    return {
      answer: `At the crease: ${context.currentCrease.striker} (striker) and ${context.currentCrease.nonStriker}, facing ${context.currentCrease.bowler}. Current partnership: ${context.currentCrease.partnershipRuns} runs off ${context.currentCrease.partnershipBalls} balls.`,
      grounded: true,
      refused: false,
      source: "fallback",
    };
  }

  if (q.includes("venue") || q.includes("where")) {
    return {
      answer: `This match is being played at ${context.match.venue}.`,
      grounded: true,
      refused: false,
      source: "fallback",
    };
  }

  // Player lookup by last name or first name
  const allBatters = [...context.innings1.batters, ...context.innings2.batters];
  const matchedBatter = allBatters.find((b) =>
    b.name.toLowerCase().split(" ").some((part) => part.length > 2 && q.includes(part))
  );
  if (matchedBatter) {
    return {
      answer: `${matchedBatter.name} has scored ${matchedBatter.runs} runs off ${matchedBatter.balls} balls (${matchedBatter.fours} fours, ${matchedBatter.sixes} sixes, SR ${matchedBatter.strikeRate}) — ${matchedBatter.dismissal}.`,
      grounded: true,
      refused: false,
      source: "fallback",
    };
  }

  const allBowlers = [...context.innings1.bowlers, ...context.innings2.bowlers];
  const matchedBowler = allBowlers.find((bw) =>
    bw.name.toLowerCase().split(" ").some((part) => part.length > 2 && q.includes(part))
  );
  if (matchedBowler) {
    return {
      answer: `${matchedBowler.name} has bowling figures of ${matchedBowler.wickets}/${matchedBowler.runs} in ${matchedBowler.overs} overs (economy ${matchedBowler.economy}).`,
      grounded: true,
      refused: false,
      source: "fallback",
    };
  }

  return {
    answer:
      "I can only answer using the stored ball-by-ball stats for this match (score, run rate, top scorer, best bowler, extras, target, partnerships, overs, or specific players in this match). I don't have enough data to answer that reliably.",
    grounded: true,
    refused: true,
    source: "fallback",
  };
}

export async function answerMatchQuestion(question, context) {
  const ai = getGemini();
  if (!ai) {
    return answerWithFallback(question, context);
  }

  // Fast guardrail pre-check for blatantly external/future questions
  if (isLikelyOutOfScope(question, context)) {
    return {
      answer:
        "I can only answer questions using this match's stored ball-by-ball data. I don't have access to historical records, career stats, weather, or predictions.",
      grounded: true,
      refused: true,
      source: "gemini-guardrail",
    };
  }

  try {
    const interaction = await ai.interactions.create({
      model: config.geminiModelQa,
      store: false,
      system_instruction: [
        "You are Krikbuzz Live's strictly grounded match statistician.",
        "RULES (never violate):",
        "1. Answer ONLY using facts and numbers explicitly present in the provided MATCH_DATA JSON.",
        "2. NEVER invent, estimate, extrapolate, or recall external facts (career stats, weather, World Cup winners, player bios, future predictions).",
        "3. Do NOT perform new arithmetic that produces unverified numbers; read exact totals, strike rates, economies, and run rates from MATCH_DATA.",
        "4. If the MATCH_DATA does not contain the answer, set refused=true and say clearly that the stored match data cannot answer that question.",
        "5. Keep the answer concise (1-3 sentences).",
      ].join("\n"),
      input: JSON.stringify({ question, MATCH_DATA: context }),
      generation_config: { max_output_tokens: 1024, thinking_level: "low" },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            answer: { type: "string" },
            refused: { type: "boolean" },
          },
          required: ["answer", "refused"],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text || "{}");
    if (typeof parsed.answer === "string" && parsed.answer.trim()) {
      const check = verifyAnswerGrounding(parsed.answer, context);
      if (!parsed.refused && !check.grounded) {
        console.warn(
          "[ai:ask] Blocked ungrounded numeric claim(s):",
          check.ungroundedNumbers
        );
        // Defense in depth: return deterministic fallback answer instead of hallucination
        const safe = answerWithFallback(question, context);
        return {
          ...safe,
          verificationBlocked: check.ungroundedNumbers,
        };
      }
      return {
        answer: parsed.answer.trim(),
        grounded: check.grounded,
        refused: Boolean(parsed.refused),
        source: "gemini",
      };
    }
  } catch (err) {
    handleGeminiError("ask", err);
  }

  return answerWithFallback(question, context);
}

// ---------- G2: AI Innings Summary with 3 highlights ----------
export function buildFallbackInningsSummary(inningsState, inningsNum) {
  const topBat = [...inningsState.battingCard].sort(
    (a, b) => b.runs - a.runs || a.balls - b.balls
  )[0];
  const topBowl = [...inningsState.bowlingCard].sort(
    (a, b) => b.wickets - a.wickets || a.economy - b.economy
  )[0];
  const bestOver = [...inningsState.overSummaries].sort((a, b) => b.runs - a.runs)[0];

  const highlights = [
    topBat
      ? `${topBat.name} led the charge with ${topBat.runs} off ${topBat.balls} balls (${topBat.fours}x4, ${topBat.sixes}x6).`
      : `${inningsState.battingTeam} reached ${inningsState.runs}/${inningsState.wickets}.`,
    topBowl
      ? `${topBowl.name} topped the bowling attack with ${topBowl.wickets}/${topBowl.runs} in ${topBowl.overs} overs.`
      : `${inningsState.bowlingTeam} conceded ${inningsState.extras.total} extras.`,
    bestOver
      ? `Over ${bestOver.over} was the momentum-shifter, yielding ${bestOver.runs} runs (${bestOver.wickets} wicket${bestOver.wickets === 1 ? "" : "s"}).`
      : `Final run rate stood at ${inningsState.runRate} with ${inningsState.sixes} sixes.`,
  ];

  return {
    summary: `Innings ${inningsNum} closed with ${inningsState.battingTeam} posting ${inningsState.runs}/${inningsState.wickets} in ${inningsState.overs} overs at a run rate of ${inningsState.runRate}.`,
    highlights,
    source: "fallback",
  };
}

export async function generateInningsSummary(inningsState, inningsNum) {
  const fallback = buildFallbackInningsSummary(inningsState, inningsNum);
  const ai = getGemini();
  if (!ai) return fallback;

  try {
    const interaction = await ai.interactions.create({
      model: config.geminiModelQa,
      store: false,
      system_instruction:
        "Summarize this completed cricket innings with one crisp summary sentence and EXACTLY 3 grounded highlight bullets. Use ONLY numbers and player names present in the JSON data. Never invent stats.",
      input: JSON.stringify({
        innings: inningsNum,
        team: inningsState.battingTeam,
        bowlingTeam: inningsState.bowlingTeam,
        runs: inningsState.runs,
        wickets: inningsState.wickets,
        overs: inningsState.overs,
        runRate: inningsState.runRate,
        fours: inningsState.fours,
        sixes: inningsState.sixes,
        extras: inningsState.extras,
        batters: inningsState.battingCard,
        bowlers: inningsState.bowlingCard,
        overSummaries: inningsState.overSummaries.map((o) => ({
          over: o.over,
          runs: o.runs,
          wickets: o.wickets,
        })),
      }),
      generation_config: { max_output_tokens: 1024, thinking_level: "low" },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            summary: { type: "string" },
            highlights: {
              type: "array",
              items: { type: "string" },
              minItems: 3,
              maxItems: 3,
            },
          },
          required: ["summary", "highlights"],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text || "{}");
    if (
      typeof parsed.summary === "string" &&
      Array.isArray(parsed.highlights) &&
      parsed.highlights.length === 3
    ) {
      return {
        summary: parsed.summary.trim(),
        highlights: parsed.highlights.map((h) => String(h).trim()),
        source: "gemini",
      };
    }
  } catch (err) {
    handleGeminiError("summary", err);
  }

  return fallback;
}
