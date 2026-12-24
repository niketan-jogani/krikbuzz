import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bucketForRuns,
  buildGroundedMatchContext,
  calculateRunRate,
  computeInningsState,
  computeMatchScorecard,
  formatOvers,
  getNextDeliveryActors,
  scorePrediction,
} from "../src/engine/cricket.js";
import { buildSimulatedDelivery } from "../src/engine/simulator.js";
import { DEMO_TEAMS } from "../src/db.js";

function makeMatch(overrides = {}) {
  return {
    _id: "demo",
    title: "IND vs AUS",
    venue: "Wankhede Stadium",
    series: "Test",
    format: "T5",
    oversPerInnings: 5,
    teams: DEMO_TEAMS,
    round: 1,
    lastSeq: 0,
    status: "live",
    ...overrides,
  };
}

describe("Cricket Engine", () => {
  it("formats overs counting legal balls only (0.5 -> 1.0, never 0.6)", () => {
    assert.equal(formatOvers(0), "0.0");
    assert.equal(formatOvers(1), "0.1");
    assert.equal(formatOvers(5), "0.5");
    assert.equal(formatOvers(6), "1.0");
    assert.equal(formatOvers(11), "1.5");
    assert.equal(formatOvers(30), "5.0");
  });

  it("calculates run rate safely when zero legal balls bowled", () => {
    assert.equal(calculateRunRate(0, 0), 0);
    assert.equal(calculateRunRate(5, 0), 0);
    assert.equal(calculateRunRate(12, 6), 12);
    assert.equal(calculateRunRate(10, 3), 20);
    assert.equal(calculateRunRate(15, 10), 9);
  });

  it("does not increment legal balls on wides or no-balls, while adding runs", () => {
    const balls = [
      buildSimulatedDelivery({
        matchId: "demo",
        round: 1,
        seq: 1,
        innings: 1,
        battingTeam: "IND",
        bowlingTeam: "AUS",
        batter: "Rohit Sharma",
        nonStriker: "Yashasvi Jaiswal",
        bowler: "Mitchell Starc",
        legalBallsSoFar: 0,
        forcedOutcome: "wide",
        rng: () => 0.9,
      }),
      buildSimulatedDelivery({
        matchId: "demo",
        round: 1,
        seq: 2,
        innings: 1,
        battingTeam: "IND",
        bowlingTeam: "AUS",
        batter: "Rohit Sharma",
        nonStriker: "Yashasvi Jaiswal",
        bowler: "Mitchell Starc",
        legalBallsSoFar: 0,
        forcedOutcome: "noball",
        rng: () => 0.1, // 4 off bat + 1 nb = 5 runs
      }),
      buildSimulatedDelivery({
        matchId: "demo",
        round: 1,
        seq: 3,
        innings: 1,
        battingTeam: "IND",
        bowlingTeam: "AUS",
        batter: "Rohit Sharma",
        nonStriker: "Yashasvi Jaiswal",
        bowler: "Mitchell Starc",
        legalBallsSoFar: 0,
        forcedOutcome: "6",
      }),
    ];

    const state = computeInningsState(balls, {
      battingTeam: "IND",
      bowlingTeam: "AUS",
      oversPerInnings: 5,
    });

    assert.equal(state.runs, 12); // 1 wide + (1 nb + 4 bat) + 6
    assert.equal(state.legalBalls, 1);
    assert.equal(state.overs, "0.1");
    assert.equal(state.extras.wide, 1);
    assert.equal(state.extras.noball, 1);
    assert.equal(state.extras.total, 2);
    assert.equal(state.sixes, 1);
    assert.equal(state.fours, 1);
  });

  it("buckets runs and scores predictions accurately (10 exact, 3 adjacent, 0 opposite)", () => {
    assert.equal(bucketForRuns(0), "0-5");
    assert.equal(bucketForRuns(5), "0-5");
    assert.equal(bucketForRuns(6), "6-10");
    assert.equal(bucketForRuns(10), "6-10");
    assert.equal(bucketForRuns(11), "11+");
    assert.equal(bucketForRuns(24), "11+");

    assert.deepEqual(scorePrediction("0-5", 3), { actualBucket: "0-5", points: 10 });
    assert.deepEqual(scorePrediction("6-10", 4), { actualBucket: "0-5", points: 3 });
    assert.deepEqual(scorePrediction("11+", 4), { actualBucket: "0-5", points: 0 });
    assert.deepEqual(scorePrediction("6-10", 14), { actualBucket: "11+", points: 3 });
    assert.deepEqual(scorePrediction("0-5", 14), { actualBucket: "11+", points: 0 });
    assert.deepEqual(scorePrediction("11+", 18), { actualBucket: "11+", points: 10 });
  });

  it("rotates strike on odd runs and at end of completed over, replaces dismissed batter", () => {
    const teamA = DEMO_TEAMS.a;
    const teamB = DEMO_TEAMS.b;

    const b1 = buildSimulatedDelivery({
      matchId: "demo",
      round: 1,
      seq: 1,
      innings: 1,
      battingTeam: "IND",
      bowlingTeam: "AUS",
      batter: teamA.batters[0],
      nonStriker: teamA.batters[1],
      bowler: teamB.bowlers[0],
      legalBallsSoFar: 0,
      forcedOutcome: "1",
    });
    let actors = getNextDeliveryActors([b1], teamA, teamB);
    assert.equal(actors.striker, teamA.batters[1]);
    assert.equal(actors.nonStriker, teamA.batters[0]);

    const b2 = buildSimulatedDelivery({
      matchId: "demo",
      round: 1,
      seq: 2,
      innings: 1,
      battingTeam: "IND",
      bowlingTeam: "AUS",
      batter: actors.striker,
      nonStriker: actors.nonStriker,
      bowler: actors.bowler,
      legalBallsSoFar: 1,
      forcedOutcome: "wicket",
      rng: () => 0.2, // bowled
    });
    actors = getNextDeliveryActors([b1, b2], teamA, teamB);
    assert.equal(actors.striker, teamA.batters[2]); // Virat Kohli walks in
    assert.equal(actors.nonStriker, teamA.batters[0]);
  });

  it("completes innings 1 after 5 overs and exposes openPrediction for innings 2 over 1", () => {
    const match = makeMatch({ oversPerInnings: 2 });
    const balls = [];
    for (let i = 0; i < 12; i += 1) {
      const actors = getNextDeliveryActors(balls, DEMO_TEAMS.a, DEMO_TEAMS.b);
      balls.push(
        buildSimulatedDelivery({
          matchId: "demo",
          round: 1,
          seq: i + 1,
          innings: 1,
          battingTeam: "IND",
          bowlingTeam: "AUS",
          batter: actors.striker,
          nonStriker: actors.nonStriker,
          bowler: actors.bowler,
          legalBallsSoFar: i,
          forcedOutcome: i % 2 === 0 ? "4" : "1",
        })
      );
    }

    const scorecard = computeMatchScorecard(match, balls);
    assert.equal(scorecard.innings1.isComplete, true);
    assert.equal(scorecard.innings1.overs, "2.0");
    assert.equal(scorecard.innings1.runs, 30);
    assert.equal(scorecard.target, 31);
    assert.equal(scorecard.activeInnings, 2);
    assert.deepEqual(scorecard.openPrediction, { innings: 2, over: 1 });

    const { context } = buildGroundedMatchContext(match, balls);
    assert.equal(context.totals.totalRuns, 30);
    assert.equal(context.totals.totalFours, 6);
    assert.equal(context.match.target, 31);
  });
});
