export const PREDICTION_BUCKETS = ["0-5", "6-10", "11+"];

export function formatOvers(legalBalls) {
  const safe = Math.max(0, Number(legalBalls) || 0);
  const completedOvers = Math.floor(safe / 6);
  const ballsInCurrent = safe % 6;
  return `${completedOvers}.${ballsInCurrent}`;
}

export function calculateRunRate(runs, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return 0;
  return Number(((runs / legalBalls) * 6).toFixed(2));
}

export function bucketForRuns(runs) {
  const r = Number(runs) || 0;
  if (r <= 5) return "0-5";
  if (r <= 10) return "6-10";
  return "11+";
}

/**
 * Prediction scoring (M4):
 * - 10 pts for exact bucket
 * - 3 pts for adjacent bucket ("0-5" <-> "6-10" <-> "11+")
 * - 0 pts otherwise
 */
export function scorePrediction(predictedBucket, actualRuns) {
  const actualBucket = bucketForRuns(actualRuns);
  const pIdx = PREDICTION_BUCKETS.indexOf(predictedBucket);
  const aIdx = PREDICTION_BUCKETS.indexOf(actualBucket);
  if (pIdx === -1 || aIdx === -1) {
    return { actualBucket, points: 0 };
  }
  const diff = Math.abs(pIdx - aIdx);
  const points = diff === 0 ? 10 : diff === 1 ? 3 : 0;
  return { actualBucket, points };
}

export function getEventTag(ball) {
  if (ball.isWicket) return "W";
  if (ball.extraType === "wide") return ball.runsTotal > 1 ? `${ball.runsTotal}WD` : "WD";
  if (ball.extraType === "noball") return ball.runsBatter > 0 ? `${ball.runsTotal}NB` : "NB";
  if (ball.extraType === "bye") return `${ball.runsExtras}B`;
  if (ball.extraType === "legbye") return `${ball.runsExtras}LB`;
  return String(ball.runsBatter);
}

/**
 * Deterministically computes full innings stats from an ordered list of ball documents.
 */
export function computeInningsState(balls, { battingTeam, bowlingTeam, oversPerInnings, target = null }) {
  const sorted = [...balls].sort((a, b) => a.seq - b.seq);

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let fours = 0;
  let sixes = 0;
  let dotBalls = 0;
  const extras = { total: 0, wide: 0, noball: 0, bye: 0, legbye: 0 };

  const battersMap = new Map();
  const bowlersMap = new Map();
  const oversMap = new Map();
  const fallOfWickets = [];

  const ensureBatter = (name) => {
    if (!battersMap.has(name)) {
      battersMap.set(name, {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        isOut: false,
        dismissal: "not out",
        order: battersMap.size,
      });
    }
    return battersMap.get(name);
  };

  const ensureBowler = (name) => {
    if (!bowlersMap.has(name)) {
      bowlersMap.set(name, {
        name,
        legalBalls: 0,
        runs: 0,
        wickets: 0,
        wides: 0,
        noBalls: 0,
        order: bowlersMap.size,
      });
    }
    return bowlersMap.get(name);
  };

  let partnershipRuns = 0;
  let partnershipBalls = 0;
  let currentOverBalls = [];
  let currentOverNum = 1;
  let maxStartedOver = 0;

  for (const ball of sorted) {
    maxStartedOver = Math.max(maxStartedOver, ball.over);
    runs += ball.runsTotal;
    extras.total += ball.runsExtras;
    if (ball.extraType === "wide") extras.wide += ball.runsExtras;
    if (ball.extraType === "noball") extras.noball += 1; // no-ball penalty run
    if (ball.extraType === "bye") extras.bye += ball.runsExtras;
    if (ball.extraType === "legbye") extras.legbye += ball.runsExtras;

    if (ball.isLegal) {
      legalBalls += 1;
    }

    if (ball.runsBatter === 4) fours += 1;
    if (ball.runsBatter === 6) sixes += 1;
    if (ball.isLegal && ball.runsTotal === 0 && !ball.isWicket) dotBalls += 1;

    // Batter stats
    const bat = ensureBatter(ball.batter);
    ensureBatter(ball.nonStriker);
    if (ball.extraType !== "wide") {
      bat.balls += 1;
      partnershipBalls += 1;
    }
    bat.runs += ball.runsBatter;
    if (ball.runsBatter === 4) bat.fours += 1;
    if (ball.runsBatter === 6) bat.sixes += 1;
    partnershipRuns += ball.runsTotal;

    // Bowler stats
    const bowl = ensureBowler(ball.bowler);
    if (ball.isLegal) {
      bowl.legalBalls += 1;
    }
    if (ball.extraType === "wide") {
      bowl.wides += 1;
      bowl.runs += ball.runsTotal;
    } else if (ball.extraType === "noball") {
      bowl.noBalls += 1;
      bowl.runs += ball.runsTotal;
    } else if (ball.extraType === "none") {
      bowl.runs += ball.runsBatter;
    }
    // Byes & legbyes do not charge to bowler.

    // Wicket handling
    if (ball.isWicket) {
      wickets += 1;
      const dismissedName = ball.dismissedBatter || ball.batter;
      const outBatter = ensureBatter(dismissedName);
      outBatter.isOut = true;
      const wLabel =
        ball.wicketType === "run_out"
          ? "run out"
          : ball.wicketType === "stumped"
            ? `st b ${ball.bowler}`
            : ball.wicketType === "caught"
              ? `c field b ${ball.bowler}`
              : ball.wicketType === "lbw"
                ? `lbw b ${ball.bowler}`
                : `b ${ball.bowler}`;
      outBatter.dismissal = wLabel;

      if (ball.wicketType !== "run_out") {
        bowl.wickets += 1;
      }

      fallOfWickets.push({
        wicket: wickets,
        runs,
        overs: formatOvers(legalBalls),
        batter: dismissedName,
        bowler: ball.bowler,
        over: ball.over,
      });

      partnershipRuns = 0;
      partnershipBalls = 0;
    }

    // Over summary tracking
    if (!oversMap.has(ball.over)) {
      oversMap.set(ball.over, {
        over: ball.over,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        balls: [],
        bowler: ball.bowler,
      });
    }
    const ov = oversMap.get(ball.over);
    ov.runs += ball.runsTotal;
    if (ball.isWicket) ov.wickets += 1;
    if (ball.isLegal) ov.legalBalls += 1;
    ov.balls.push({
      seq: ball.seq,
      tag: ball.eventTag || getEventTag(ball),
      runsTotal: ball.runsTotal,
      isLegal: ball.isLegal,
      isWicket: ball.isWicket,
    });
  }

  const maxLegalBalls = oversPerInnings * 6;
  const completedAllOvers = legalBalls >= maxLegalBalls;
  const allOut = wickets >= 10;
  const targetChased = target !== null && runs >= target;
  const isComplete = completedAllOvers || allOut || targetChased;

  currentOverNum =
    sorted.length === 0
      ? 1
      : isComplete
        ? Math.min(oversPerInnings, Math.ceil(legalBalls / 6))
        : Math.min(oversPerInnings, Math.floor(legalBalls / 6) + 1);

  currentOverBalls = oversMap.get(currentOverNum)?.balls || [];

  const battingCard = [...battersMap.values()]
    .sort((a, b) => a.order - b.order)
    .map((b) => ({
      name: b.name,
      runs: b.runs,
      balls: b.balls,
      fours: b.fours,
      sixes: b.sixes,
      strikeRate: b.balls > 0 ? Number(((b.runs / b.balls) * 100).toFixed(1)) : 0,
      isOut: b.isOut,
      dismissal: b.dismissal,
    }));

  const bowlingCard = [...bowlersMap.values()]
    .sort((a, b) => a.order - b.order)
    .map((bw) => ({
      name: bw.name,
      legalBalls: bw.legalBalls,
      overs: formatOvers(bw.legalBalls),
      runs: bw.runs,
      wickets: bw.wickets,
      wides: bw.wides,
      noBalls: bw.noBalls,
      economy: calculateRunRate(bw.runs, bw.legalBalls),
    }));

  const overSummaries = [...oversMap.values()]
    .sort((a, b) => a.over - b.over)
    .map((ov) => ({
      over: ov.over,
      runs: ov.runs,
      wickets: ov.wickets,
      legalBalls: ov.legalBalls,
      complete: ov.legalBalls >= 6 || (isComplete && ov.over === maxStartedOver),
      bucket: bucketForRuns(ov.runs),
      bowler: ov.bowler,
      balls: ov.balls,
    }));

  const runRate = calculateRunRate(runs, legalBalls);
  const remainingBalls = Math.max(0, maxLegalBalls - legalBalls);
  const runsNeeded = target !== null ? Math.max(0, target - runs) : null;
  const requiredRunRate =
    target !== null && runsNeeded > 0 && remainingBalls > 0
      ? Number(((runsNeeded / remainingBalls) * 6).toFixed(2))
      : target !== null && runsNeeded === 0
        ? 0
        : null;

  const lastBall = sorted[sorted.length - 1] || null;
  const startedOvers = [...oversMap.keys()].sort((a, b) => a - b);

  return {
    battingTeam,
    bowlingTeam,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    scoreText: `${runs}/${wickets}`,
    runRate,
    target,
    runsNeeded,
    remainingBalls,
    requiredRunRate,
    fours,
    sixes,
    dotBalls,
    extras,
    totalDeliveries: sorted.length,
    startedOvers,
    maxStartedOver,
    currentOver: currentOverNum,
    currentOverBalls,
    isComplete,
    completedAllOvers,
    allOut,
    targetChased,
    partnership: {
      runs: partnershipRuns,
      balls: partnershipBalls,
    },
    battingCard,
    bowlingCard,
    overSummaries,
    fallOfWickets,
    lastBall: lastBall
      ? {
          seq: lastBall.seq,
          batter: lastBall.batter,
          nonStriker: lastBall.nonStriker,
          bowler: lastBall.bowler,
          over: lastBall.over,
          isLegal: lastBall.isLegal,
          isWicket: lastBall.isWicket,
          dismissedBatter: lastBall.dismissedBatter,
          eventTag: lastBall.eventTag,
        }
      : null,
  };
}

/**
 * Determines which batter is on strike, non-striker, and bowler for the NEXT ball
 * given the current round's innings balls and team roster.
 */
export function getNextDeliveryActors(inningsBalls, battingTeamObj, bowlingTeamObj) {
  const sorted = [...inningsBalls].sort((a, b) => a.seq - b.seq);
  const legalBallsSoFar = sorted.filter((b) => b.isLegal).length;
  const nextOver = Math.floor(legalBallsSoFar / 6) + 1; // 1-indexed
  const bowler = bowlingTeamObj.bowlers[(nextOver - 1) % bowlingTeamObj.bowlers.length];

  if (sorted.length === 0) {
    return {
      inningsOver: nextOver,
      legalBallsSoFar,
      striker: battingTeamObj.batters[0],
      nonStriker: battingTeamObj.batters[1],
      bowler,
    };
  }

  let striker = battingTeamObj.batters[0];
  let nonStriker = battingTeamObj.batters[1];
  let nextBatterIdx = 2;

  for (const ball of sorted) {
    striker = ball.batter;
    nonStriker = ball.nonStriker;

    // Odd runs swap strike (for wide/bye/legbye, odd extras; for normal/noball, odd batter runs)
    const runSwapCount =
      ball.extraType === "bye" || ball.extraType === "legbye"
        ? ball.runsExtras
        : ball.extraType === "wide"
          ? ball.runsExtras - 1
          : ball.runsBatter;

    if (runSwapCount % 2 === 1) {
      [striker, nonStriker] = [nonStriker, striker];
    }

    if (ball.isWicket) {
      const nextBatter =
        battingTeamObj.batters[nextBatterIdx] || `Batter ${nextBatterIdx + 1}`;
      nextBatterIdx += 1;
      if ((ball.dismissedBatter || ball.batter) === striker) {
        striker = nextBatter;
      } else {
        nonStriker = nextBatter;
      }
    }

    // End of completed legal over rotates strike
    if (ball.isLegal && ball.legalBallInOver === 6) {
      [striker, nonStriker] = [nonStriker, striker];
    }
  }

  return {
    inningsOver: nextOver,
    legalBallsSoFar,
    striker,
    nonStriker,
    bowler,
  };
}

/**
 * Computes the full match scorecard for the active round.
 */
export function computeMatchScorecard(match, roundBalls) {
  const innings1Balls = roundBalls.filter((b) => b.innings === 1).sort((a, b) => a.seq - b.seq);
  const innings2Balls = roundBalls.filter((b) => b.innings === 2).sort((a, b) => a.seq - b.seq);

  const innings1 = computeInningsState(innings1Balls, {
    battingTeam: match.teams.a.code,
    bowlingTeam: match.teams.b.code,
    oversPerInnings: match.oversPerInnings,
    target: null,
  });

  const target = innings1.isComplete ? innings1.runs + 1 : null;
  const innings2 = computeInningsState(innings2Balls, {
    battingTeam: match.teams.b.code,
    bowlingTeam: match.teams.a.code,
    oversPerInnings: match.oversPerInnings,
    target,
  });

  const activeInningsNum = innings1.isComplete ? 2 : 1;
  const activeInnings = activeInningsNum === 1 ? innings1 : innings2;
  const battingTeamObj = activeInningsNum === 1 ? match.teams.a : match.teams.b;
  const bowlingTeamObj = activeInningsNum === 1 ? match.teams.b : match.teams.a;
  const activeBalls = activeInningsNum === 1 ? innings1Balls : innings2Balls;

  const actors = getNextDeliveryActors(activeBalls, battingTeamObj, bowlingTeamObj);

  const strikerStats = activeInnings.battingCard.find((b) => b.name === actors.striker) || {
    name: actors.striker,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    strikeRate: 0,
  };
  const nonStrikerStats = activeInnings.battingCard.find(
    (b) => b.name === actors.nonStriker
  ) || {
    name: actors.nonStriker,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    strikeRate: 0,
  };
  const bowlerStats = activeInnings.bowlingCard.find((bw) => bw.name === actors.bowler) || {
    name: actors.bowler,
    overs: "0.0",
    runs: 0,
    wickets: 0,
    economy: 0,
  };

  let resultText = "";
  let phase = "live";
  if (innings1.isComplete && innings2.isComplete) {
    phase = "completed";
    if (innings2.runs > innings1.runs) {
      const wktsLeft = 10 - innings2.wickets;
      resultText = `${match.teams.b.name} won by ${wktsLeft} wicket${wktsLeft === 1 ? "" : "s"}`;
    } else if (innings1.runs > innings2.runs) {
      const margin = innings1.runs - innings2.runs;
      resultText = `${match.teams.a.name} won by ${margin} run${margin === 1 ? "" : "s"}`;
    } else {
      resultText = "Match tied!";
    }
  } else if (innings1.isComplete && innings2Balls.length === 0 && match.status === "innings_break") {
    phase = "innings_break";
  }

  // Determine the next open prediction over
  let openPrediction = null;
  if (phase !== "completed") {
    if (activeBalls.length === 0) {
      openPrediction = { innings: activeInningsNum, over: 1 };
    } else {
      const nextUnstartedOver = activeInnings.maxStartedOver + 1;
      if (nextUnstartedOver <= match.oversPerInnings) {
        openPrediction = { innings: activeInningsNum, over: nextUnstartedOver };
      } else if (activeInningsNum === 1) {
        openPrediction = { innings: 2, over: 1 };
      } else {
        openPrediction = null;
      }
    }
  }

  return {
    matchId: match._id,
    title: match.title,
    venue: match.venue,
    series: match.series,
    format: match.format,
    oversPerInnings: match.oversPerInnings,
    round: match.round,
    lastSeq: match.lastSeq,
    status: phase,
    resultText: resultText || match.resultText || "",
    activeInnings: activeInningsNum,
    target,
    teams: {
      a: { code: match.teams.a.code, name: match.teams.a.name, color: match.teams.a.color },
      b: { code: match.teams.b.code, name: match.teams.b.name, color: match.teams.b.color },
    },
    innings1,
    innings2,
    currentCrease: {
      striker: strikerStats,
      nonStriker: nonStrikerStats,
      bowler: bowlerStats,
      partnership: activeInnings.partnership,
    },
    openPrediction,
    summaryLine:
      activeInningsNum === 1
        ? `${match.teams.a.code} ${innings1.runs}/${innings1.wickets} (${innings1.overs})`
        : `${match.teams.b.code} ${innings2.runs}/${innings2.wickets} (${innings2.overs}) · Target ${target}`,
  };
}

/**
 * Builds a deterministic, verifiable JSON context for Ask the Match (M6b) and Innings Summary (G2).
 * Every single statistic is computed in code — the LLM never does math on raw ball lists.
 */
export function buildGroundedMatchContext(match, roundBalls, summaries = []) {
  const scorecard = computeMatchScorecard(match, roundBalls);

  const allBatters = [
    ...scorecard.innings1.battingCard.map((b) => ({ ...b, team: match.teams.a.code, innings: 1 })),
    ...scorecard.innings2.battingCard.map((b) => ({ ...b, team: match.teams.b.code, innings: 2 })),
  ];
  const allBowlers = [
    ...scorecard.innings1.bowlingCard.map((bw) => ({ ...bw, team: match.teams.b.code, innings: 1 })),
    ...scorecard.innings2.bowlingCard.map((bw) => ({ ...bw, team: match.teams.a.code, innings: 2 })),
  ];

  const sortedBatters = [...allBatters].sort(
    (a, b) => b.runs - a.runs || a.balls - b.balls || b.sixes - a.sixes
  );
  const sortedBowlers = [...allBowlers].sort(
    (a, b) => b.wickets - a.wickets || a.economy - b.economy || a.runs - b.runs
  );

  const topScorer = sortedBatters[0] || null;
  const bestBowler = sortedBowlers[0] || null;
  const totalSixes = scorecard.innings1.sixes + scorecard.innings2.sixes;
  const totalFours = scorecard.innings1.fours + scorecard.innings2.fours;
  const totalWickets = scorecard.innings1.wickets + scorecard.innings2.wickets;
  const totalRuns = scorecard.innings1.runs + scorecard.innings2.runs;
  const totalExtras = scorecard.innings1.extras.total + scorecard.innings2.extras.total;

  const recentBalls = [...roundBalls]
    .sort((a, b) => b.seq - a.seq)
    .slice(0, 8)
    .reverse()
    .map((b) => ({
      seq: b.seq,
      innings: b.innings,
      overLabel: b.ballInOverLabel,
      batter: b.batter,
      bowler: b.bowler,
      runsTotal: b.runsTotal,
      eventTag: b.eventTag,
      isWicket: b.isWicket,
      wicketType: b.wicketType,
      extraType: b.extraType,
    }));

  const context = {
    match: {
      id: match._id,
      title: match.title,
      venue: match.venue,
      format: match.format,
      oversPerInnings: match.oversPerInnings,
      round: match.round,
      status: scorecard.status,
      resultText: scorecard.resultText || "Match in progress",
      activeInnings: scorecard.activeInnings,
      target: scorecard.target,
      totalBallsRecordedInRound: roundBalls.length,
    },
    totals: {
      totalRuns,
      totalWickets,
      totalFours,
      totalSixes,
      totalExtras,
    },
    topScorer:
      topScorer && (topScorer.runs > 0 || topScorer.balls > 0)
        ? topScorer
        : null,
    bestBowler:
      bestBowler && (bestBowler.wickets > 0 || bestBowler.legalBalls > 0)
        ? bestBowler
        : null,
    innings1: {
      team: scorecard.innings1.battingTeam,
      bowlingTeam: scorecard.innings1.bowlingTeam,
      runs: scorecard.innings1.runs,
      wickets: scorecard.innings1.wickets,
      overs: scorecard.innings1.overs,
      legalBalls: scorecard.innings1.legalBalls,
      runRate: scorecard.innings1.runRate,
      fours: scorecard.innings1.fours,
      sixes: scorecard.innings1.sixes,
      dotBalls: scorecard.innings1.dotBalls,
      extras: scorecard.innings1.extras,
      batters: scorecard.innings1.battingCard,
      bowlers: scorecard.innings1.bowlingCard,
      overSummaries: scorecard.innings1.overSummaries.map((o) => ({
        over: o.over,
        runs: o.runs,
        wickets: o.wickets,
        bucket: o.bucket,
        complete: o.complete,
      })),
      fallOfWickets: scorecard.innings1.fallOfWickets,
    },
    innings2: {
      team: scorecard.innings2.battingTeam,
      bowlingTeam: scorecard.innings2.bowlingTeam,
      runs: scorecard.innings2.runs,
      wickets: scorecard.innings2.wickets,
      overs: scorecard.innings2.overs,
      legalBalls: scorecard.innings2.legalBalls,
      runRate: scorecard.innings2.runRate,
      requiredRunRate: scorecard.innings2.requiredRunRate,
      runsNeeded: scorecard.innings2.runsNeeded,
      remainingBalls: scorecard.innings2.remainingBalls,
      fours: scorecard.innings2.fours,
      sixes: scorecard.innings2.sixes,
      dotBalls: scorecard.innings2.dotBalls,
      extras: scorecard.innings2.extras,
      batters: scorecard.innings2.battingCard,
      bowlers: scorecard.innings2.bowlingCard,
      overSummaries: scorecard.innings2.overSummaries.map((o) => ({
        over: o.over,
        runs: o.runs,
        wickets: o.wickets,
        bucket: o.bucket,
        complete: o.complete,
      })),
      fallOfWickets: scorecard.innings2.fallOfWickets,
    },
    currentCrease: {
      striker: scorecard.currentCrease.striker.name,
      nonStriker: scorecard.currentCrease.nonStriker.name,
      bowler: scorecard.currentCrease.bowler.name,
      partnershipRuns: scorecard.currentCrease.partnership.runs,
      partnershipBalls: scorecard.currentCrease.partnership.balls,
    },
    recentBalls,
    inningsSummaries: summaries.map((s) => ({
      innings: s.innings,
      scoreText: s.scoreText,
      summary: s.summary,
      highlights: s.highlights,
    })),
  };

  return { scorecard, context };
}

/**
 * Collects every valid numeric value present in the grounded context for post-generation anti-hallucination checks.
 */
export function collectAllowedNumbers(context) {
  const allowed = new Set([0, 1, 2, 3, 4, 5, 6]); // small structural cricket numbers (innings, overs, balls/over)

  const visit = (val) => {
    if (typeof val === "number" && Number.isFinite(val)) {
      allowed.add(val);
      allowed.add(Math.round(val));
      allowed.add(Number(val.toFixed(1)));
      allowed.add(Number(val.toFixed(2)));
    } else if (typeof val === "string") {
      // Capture numbers inside strings like "4.2" or "65/3"
      const matches = val.match(/\d+(?:\.\d+)?/g);
      if (matches) {
        for (const m of matches) {
          const n = Number(m);
          if (Number.isFinite(n)) allowed.add(n);
        }
      }
    } else if (Array.isArray(val)) {
      for (const item of val) visit(item);
    } else if (val && typeof val === "object") {
      for (const v of Object.values(val)) visit(v);
    }
  };

  visit(context);
  return allowed;
}

/**
 * Checks whether every number in an AI answer is grounded in the context object.
 * Catches hallucinated scores, years (e.g., 2011), career stats, or invented strike rates.
 */
export function verifyAnswerGrounding(answerText, context) {
  const allowed = collectAllowedNumbers(context);
  const rawNums = answerText.match(/\d+(?:\.\d+)?/g) || [];
  const ungrounded = [];

  for (const token of rawNums) {
    const num = Number(token);
    if (!Number.isFinite(num)) continue;

    let matched = false;
    for (const candidate of allowed) {
      if (Math.abs(candidate - num) <= 0.15) {
        matched = true;
        break;
      }
    }
    if (!matched) {
      ungrounded.push(token);
    }
  }

  return {
    grounded: ungrounded.length === 0,
    ungroundedNumbers: ungrounded,
  };
}
