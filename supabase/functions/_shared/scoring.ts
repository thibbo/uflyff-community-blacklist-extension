export const CATEGORIES = ["scam", "toxicity", "rmt", "griefing", "vouch"] as const;
export type VoteCategory = (typeof CATEGORIES)[number];
export type VoteDirection = "up" | "down";
export type SeverityLevel = "none" | "suspect" | "avoid" | "confirmed";

export const BRIGADE_THRESHOLD = 10;
export const BRIGADE_WINDOW_MS = 60 * 60 * 1000;
export const BRIGADE_WEIGHT_MULTIPLIER = 0.15;
export const MAX_VOTES_PER_DAY = 5;
export const MIN_VOTE_INTERVAL_MS = 60 * 60 * 1000;

export const SEVERITY_THRESHOLDS = {
  suspect: -1,
  avoid: -8,
  confirmed: -15,
} as const;

export const SEVERITY_DOWNVOTE_COUNTS = {
  suspect: 1,
  avoid: 5,
  confirmed: 10,
} as const;

export interface VoteRecord {
  direction: VoteDirection;
  category: VoteCategory;
  weight_applied: number;
  is_brigade_flagged: boolean;
  is_moderator_validated: boolean | null;
}

export function computeTrustWeight(trustScore: number): number {
  return Math.max(0.1, Math.min(5.0, trustScore));
}

export function computeVoteWeight(
  trustScore: number,
  direction: VoteDirection,
  isBrigade: boolean,
): number {
  const base = computeTrustWeight(trustScore);
  const signed = direction === "down" ? -base : base;
  return isBrigade ? signed * BRIGADE_WEIGHT_MULTIPLIER : signed;
}

export function computeSeverity(weightedScore: number, downvoteCount = 0): SeverityLevel {
  if (weightedScore <= SEVERITY_THRESHOLDS.confirmed || downvoteCount >= SEVERITY_DOWNVOTE_COUNTS.confirmed) {
    return "confirmed";
  }
  if (weightedScore <= SEVERITY_THRESHOLDS.avoid || downvoteCount >= SEVERITY_DOWNVOTE_COUNTS.avoid) {
    return "avoid";
  }
  if (weightedScore <= SEVERITY_THRESHOLDS.suspect || downvoteCount >= SEVERITY_DOWNVOTE_COUNTS.suspect) {
    return "suspect";
  }
  return "none";
}

export function aggregateScores(votes: VoteRecord[]): {
  weighted_score: number;
  downvote_count: number;
  upvote_count: number;
  severity: SeverityLevel;
  category_breakdown: Record<string, number>;
} {
  let weighted_score = 0;
  let downvote_count = 0;
  let upvote_count = 0;
  const category_breakdown: Record<string, number> = {};

  for (const vote of votes) {
    if (vote.is_moderator_validated === false) continue;

    const effectiveWeight =
      vote.is_moderator_validated === true
        ? Math.abs(vote.weight_applied) * (vote.direction === "down" ? -1 : 1)
        : vote.weight_applied;

    weighted_score += effectiveWeight;

    if (vote.direction === "down") {
      downvote_count++;
      category_breakdown[vote.category] =
        (category_breakdown[vote.category] ?? 0) + Math.abs(effectiveWeight);
    } else {
      upvote_count++;
    }
  }

  return {
    weighted_score,
    downvote_count,
    upvote_count,
    severity: computeSeverity(weighted_score, downvote_count),
    category_breakdown,
  };
}

export function computeTrustDelta(
  voteAlignedWithConsensus: boolean,
  participatedInBrigade: boolean,
): number {
  if (participatedInBrigade) return -0.15;
  if (voteAlignedWithConsensus) return 0.05;
  return 0;
}
