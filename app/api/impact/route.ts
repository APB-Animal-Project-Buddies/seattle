import { NextResponse } from "next/server";
import { graphql } from "@/lib/nhost";

export const dynamic = "force-dynamic";

// Funds raised, entered by hand: $4,126 from Photos for Impact, $11,915 from CMA.
const DOLLARS_RAISED = 4126 + 11915;
// Reach the metrics scraper doesn't track, entered by hand.
const UNTRACKED_REACH = 30_000;
// Shown if Nhost can't be reached: Chicken Nor Egg's reported views on 2026-12-31.
const FALLBACK_TRACKED_VIEWS = 830_000;

type MetricsResponse = {
  latest_project_metrics_aggregate: { aggregate: { sum: { total_views: number | null } } };
};

// Latest tracked views, summed across every project.
async function trackedViews(): Promise<number> {
  try {
    const result = await graphql<MetricsResponse>(
      `query GetImpactMetrics {
        latest_project_metrics_aggregate {
          aggregate {
            sum {
              total_views
            }
          }
        }
      }`,
      { useAdminSecret: true }
    );
    const views = result.data?.latest_project_metrics_aggregate.aggregate.sum.total_views;
    if (!views) throw new Error(result.errors?.[0]?.message ?? "No tracked views returned");
    return Number(views);
  } catch (error) {
    console.error("Impact metrics failed:", error instanceof Error ? error.message : error);
    return FALLBACK_TRACKED_VIEWS;
  }
}

export async function GET() {
  return NextResponse.json({
    metrics: {
      dollarsRaised: DOLLARS_RAISED,
      peopleReached: (await trackedViews()) + UNTRACKED_REACH,
    },
  });
}
