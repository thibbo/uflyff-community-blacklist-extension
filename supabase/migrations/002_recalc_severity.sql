-- Recalculate severity for players already reported (after threshold updates)
UPDATE player_scores
SET severity = (
  CASE
    WHEN downvote_count >= 10 OR weighted_score <= -15 THEN 'confirmed'
    WHEN downvote_count >= 5 OR weighted_score <= -8 THEN 'avoid'
    WHEN downvote_count >= 1 OR weighted_score <= -1 THEN 'suspect'
    ELSE 'none'
  END
)::severity_level
WHERE downvote_count > 0 OR weighted_score < 0;
