import { formatOvers, getEventTag } from "./cricket.js";

const WICKET_TYPES = ["caught", "bowled", "lbw", "caught", "stumped", "run_out"];

const OUTCOME_WEIGHTS = [
  { outcome: "dot", weight: 22 },
  { outcome: "1", weight: 28 },
  { outcome: "2", weight: 10 },
  { outcome: "3", weight: 2 },
  { outcome: "4", weight: 14 },
  { outcome: "6", weight: 9 },
  { outcome: "wicket", weight: 6 },
  { outcome: "wide", weight: 5 },
  { outcome: "noball", weight: 2 },
  { outcome: "bye", weight: 1 },
  { outcome: "legbye", weight: 1 },
];

const TOTAL_WEIGHT = OUTCOME_WEIGHTS.reduce((sum, item) => sum + item.weight, 0);

export function pickWeightedOutcome(rng = Math.random) {
  let r = rng() * TOTAL_WEIGHT;
  for (const item of OUTCOME_WEIGHTS) {
    r -= item.weight;
    if (r <= 0) return item.outcome;
  }
  return "1";
}

/**
 * Generates a ball event payload from the current crease actors and an optional forced outcome.
 */
export function buildSimulatedDelivery({
  matchId,
  round,
  seq,
  innings,
  battingTeam,
  bowlingTeam,
  batter,
  nonStriker,
  bowler,
  legalBallsSoFar,
  forcedOutcome = null,
  rng = Math.random,
}) {
  const outcome = forcedOutcome || pickWeightedOutcome(rng);

  let runsBatter = 0;
  let runsExtras = 0;
  let extraType = "none";
  let isLegal = true;
  let isWicket = false;
  let wicketType = "none";
  let dismissedBatter = null;

  switch (outcome) {
    case "dot":
    case "0":
      break;
    case "1":
    case "2":
    case "3":
    case "4":
    case "6":
      runsBatter = Number(outcome);
      break;
    case "wide":
      isLegal = false;
      extraType = "wide";
      runsExtras = rng() < 0.15 ? 2 : 1;
      break;
    case "noball":
      isLegal = false;
      extraType = "noball";
      runsExtras = 1;
      runsBatter = rng() < 0.35 ? 4 : rng() < 0.5 ? 1 : 0;
      break;
    case "bye":
      extraType = "bye";
      runsExtras = rng() < 0.2 ? 4 : 1;
      break;
    case "legbye":
      extraType = "legbye";
      runsExtras = 1;
      break;
    case "wicket":
    case "W":
      isWicket = true;
      wicketType = WICKET_TYPES[Math.floor(rng() * WICKET_TYPES.length)];
      dismissedBatter =
        wicketType === "run_out" && rng() < 0.3 ? nonStriker : batter;
      break;
    default:
      runsBatter = 1;
      break;
  }

  const runsTotal = runsBatter + runsExtras;
  const over = Math.floor(legalBallsSoFar / 6) + 1; // 1-indexed
  const prevInOver = legalBallsSoFar % 6;
  const legalBallInOver = isLegal ? prevInOver + 1 : prevInOver;
  const newLegalTotal = isLegal ? legalBallsSoFar + 1 : legalBallsSoFar;

  const baseLabel = isLegal
    ? formatOvers(newLegalTotal)
    : formatOvers(legalBallsSoFar);
  const ballInOverLabel = isLegal
    ? baseLabel
    : `${baseLabel} (${extraType === "wide" ? "wd" : "nb"})`;

  const draft = {
    matchId,
    round,
    seq,
    innings,
    over,
    legalBallInOver,
    ballInOverLabel,
    battingTeam,
    bowlingTeam,
    batter,
    nonStriker,
    bowler,
    runsBatter,
    runsExtras,
    runsTotal,
    extraType,
    isLegal,
    isWicket,
    wicketType,
    dismissedBatter,
    commentary: "",
    commentarySource: "pending",
    timestamp: new Date(),
  };

  draft.eventTag = getEventTag(draft);
  return draft;
}
