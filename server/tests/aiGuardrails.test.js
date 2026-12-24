import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { verifyAnswerGrounding } from "../src/engine/cricket.js";
import {
  answerWithFallback,
  buildFallbackCommentary,
  moderateWithFallback,
} from "../src/services/aiService.js";

const SAMPLE_CONTEXT = {
  match: {
    id: "demo",
    title: "IND vs AUS · T5 Thriller",
    venue: "Wankhede Stadium, Mumbai",
    format: "T5",
    oversPerInnings: 5,
    round: 1,
    status: "live",
    resultText: "Match in progress",
    activeInnings: 1,
    target: null,
    totalBallsRecordedInRound: 6,
  },
  totals: {
    totalRuns: 14,
    totalWickets: 1,
    totalFours: 2,
    totalSixes: 1,
    totalExtras: 0,
  },
  topScorer: {
    name: "Rohit Sharma",
    team: "IND",
    runs: 10,
    balls: 3,
    fours: 1,
    sixes: 1,
    strikeRate: 333.3,
  },
  bestBowler: {
    name: "Mitchell Starc",
    team: "AUS",
    wickets: 1,
    runs: 14,
    overs: "1.0",
    economy: 14,
  },
  innings1: {
    team: "IND",
    bowlingTeam: "AUS",
    runs: 14,
    wickets: 1,
    overs: "1.0",
    legalBalls: 6,
    runRate: 14,
    fours: 2,
    sixes: 1,
    dotBalls: 1,
    extras: { total: 0, wide: 0, noball: 0, bye: 0, legbye: 0 },
    batters: [
      {
        name: "Rohit Sharma",
        runs: 10,
        balls: 3,
        fours: 1,
        sixes: 1,
        strikeRate: 333.3,
        dismissal: "not out",
      },
      {
        name: "Yashasvi Jaiswal",
        runs: 4,
        balls: 3,
        fours: 1,
        sixes: 0,
        strikeRate: 133.3,
        dismissal: "b Mitchell Starc",
      },
    ],
    bowlers: [
      {
        name: "Mitchell Starc",
        overs: "1.0",
        runs: 14,
        wickets: 1,
        economy: 14,
      },
    ],
    overSummaries: [{ over: 1, runs: 14, wickets: 1, bucket: "11+", complete: true }],
    fallOfWickets: [],
  },
  innings2: {
    team: "AUS",
    bowlingTeam: "IND",
    runs: 0,
    wickets: 0,
    overs: "0.0",
    legalBalls: 0,
    runRate: 0,
    requiredRunRate: null,
    runsNeeded: null,
    remainingBalls: 30,
    fours: 0,
    sixes: 0,
    dotBalls: 0,
    extras: { total: 0, wide: 0, noball: 0, bye: 0, legbye: 0 },
    batters: [],
    bowlers: [],
    overSummaries: [],
    fallOfWickets: [],
  },
  currentCrease: {
    striker: "Rohit Sharma",
    nonStriker: "Virat Kohli",
    bowler: "Josh Hazlewood",
    partnershipRuns: 0,
    partnershipBalls: 0,
  },
  recentBalls: [],
  inningsSummaries: [],
};

describe("AI Guardrails & Moderation", () => {
  it("flags invented numbers via verifyAnswerGrounding", () => {
    const good = verifyAnswerGrounding(
      "Rohit Sharma leads with 10 runs off 3 balls (SR 333.3).",
      SAMPLE_CONTEXT
    );
    assert.equal(good.grounded, true);
    assert.deepEqual(good.ungroundedNumbers, []);

    const hallucinated = verifyAnswerGrounding(
      "Rohit Sharma has scored 87 runs in the 2011 World Cup.",
      SAMPLE_CONTEXT
    );
    assert.equal(hallucinated.grounded, false);
    assert.ok(hallucinated.ungroundedNumbers.includes("87"));
    assert.ok(hallucinated.ungroundedNumbers.includes("2011"));
  });

  it("answers grounded match stats accurately and refuses out-of-scope questions", () => {
    const top = answerWithFallback("Who is the top scorer?", SAMPLE_CONTEXT);
    assert.equal(top.refused, false);
    assert.ok(top.answer.includes("Rohit Sharma"));
    assert.ok(top.answer.includes("10"));

    const refused1 = answerWithFallback("Who won the 2011 World Cup?", SAMPLE_CONTEXT);
    assert.equal(refused1.refused, true);

    const refused2 = answerWithFallback("What is the weather forecast tomorrow?", SAMPLE_CONTEXT);
    assert.equal(refused2.refused, true);

    const refused3 = answerWithFallback("Who will win this match?", SAMPLE_CONTEXT);
    assert.equal(refused3.refused, true);

    const refused4 = answerWithFallback("What is Virat Kohli's career average?", SAMPLE_CONTEXT);
    assert.equal(refused4.refused, true);
  });

  it("blocks abusive chat messages while allowing enthusiastic cricket slang", () => {
    assert.equal(moderateWithFallback("What a shot, India killed it!").allowed, true);
    assert.equal(moderateWithFallback("Kohli destroyed the bowler that over!").allowed, true);
    assert.equal(moderateWithFallback("Dead ball, good comeback").allowed, true);
    assert.equal(moderateWithFallback("Smashed him for six!").allowed, true);

    assert.equal(moderateWithFallback("fuck you idiot").allowed, false);
    assert.equal(moderateWithFallback("you are a moron").allowed, false);
    assert.equal(moderateWithFallback("go kill yourself").allowed, false);
    assert.equal(moderateWithFallback("chutiya bowler").allowed, false);
  });

  it("generates grounded fallback commentary from ball data only", () => {
    const text = buildFallbackCommentary({
      ballInOverLabel: "1.3",
      batter: "Virat Kohli",
      bowler: "Pat Cummins",
      runsBatter: 6,
      runsExtras: 0,
      runsTotal: 6,
      extraType: "none",
      isWicket: false,
      wicketType: "none",
    });
    assert.ok(text.includes("Virat Kohli"));
    assert.ok(text.includes("Pat Cummins"));
    assert.ok(text.includes("SIX"));
  });
});
