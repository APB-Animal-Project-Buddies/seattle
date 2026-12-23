import { NextResponse } from "next/server";

// Temporary stub: impact numbers are entered by hand instead of read from the
// project metrics in Nhost. To go back to live data, restore the
// latest_project_metrics_aggregate query from git history.

// Funds raised: $6,600 + $4,241 + $200 from other sources.
const DOLLARS_RAISED = 6600 + 4241 + 200;
// Live tracked views on 2026-12-23 (236,436) + 30,000 untracked reach.
const PEOPLE_REACHED = 236436 + 30000;

export function GET() {
  return NextResponse.json({
    metrics: {
      dollarsRaised: DOLLARS_RAISED,
      peopleReached: PEOPLE_REACHED,
    },
  });
}
