import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  aggregateScores,
  BRIGADE_THRESHOLD,
  BRIGADE_WINDOW_MS,
  computeVoteWeight,
  MAX_VOTES_PER_DAY,
  MIN_VOTE_INTERVAL_MS,
  VoteCategory,
  VoteDirection,
} from "../_shared/scoring.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface VotePayload {
  server_id: number;
  server_name: string;
  character_suffix: string;
  display_name: string;
  direction: VoteDirection;
  category: VoteCategory;
  comment?: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return json({ error: "Unauthorized" }, 401);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) {
      return json({ error: "Invalid token" }, 401);
    }

    const payload: VotePayload = await req.json();
    validatePayload(payload);

    const profileId = user.id;

    let { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", profileId)
      .single();

    if (!profile) {
      const { data: newProfile, error: createError } = await supabase
        .from("profiles")
        .insert({
          id: profileId,
          discord_id: user.user_metadata.provider_id ?? user.id,
          discord_username: user.user_metadata.full_name ?? user.user_metadata.name ?? "Unknown",
          avatar_url: user.user_metadata.avatar_url,
        })
        .select()
        .single();

      if (createError) throw createError;
      profile = newProfile;
      await supabase.from("vote_rate_limits").insert({ profile_id: profileId });
    }

    const rateCheck = await checkRateLimit(supabase, profileId, profile.is_moderator === true);
    if (!rateCheck.allowed) {
      return json({ error: rateCheck.reason }, 429);
    }

    const { data: player, error: playerError } = await supabase
      .from("players")
      .upsert(
        {
          server_id: payload.server_id,
          server_name: payload.server_name,
          character_suffix: payload.character_suffix,
          display_name: payload.display_name,
        },
        { onConflict: "server_id,character_suffix" },
      )
      .select()
      .single();

    if (playerError) throw playerError;

    // Keep history of names for this (server, hashtag)
    await upsertPlayerName(supabase, player.id, payload.display_name);

    const brigadeInfo = await detectBrigade(supabase, player.id);
    const isBrigade = brigadeInfo.count >= BRIGADE_THRESHOLD;

    const weight = computeVoteWeight(
      profile.trust_score ?? 1.0,
      payload.direction,
      isBrigade,
    );

    const { error: voteError } = await supabase.from("votes").upsert(
      {
        profile_id: profileId,
        player_id: player.id,
        direction: payload.direction,
        category: payload.category,
        comment: payload.comment?.trim() || null,
        weight_applied: weight,
        is_brigade_flagged: isBrigade,
        // If a moderator previously invalidated/validated, a new vote should be re-evaluated.
        is_moderator_validated: null,
      },
      { onConflict: "profile_id,player_id" },
    );

    if (voteError) throw voteError;

    await updateRateLimit(supabase, profileId);
    await updateTrustScore(supabase, profileId, isBrigade);
    await recalculatePlayerScore(supabase, player.id);

    if (isBrigade) {
      const { data: existingAlert } = await supabase
        .from("brigade_alerts")
        .select("id")
        .eq("player_id", player.id)
        .eq("status", "pending")
        .maybeSingle();

      if (existingAlert) {
        await supabase.from("brigade_alerts").update({
          vote_count: brigadeInfo.count + 1,
          window_start: brigadeInfo.windowStart,
        }).eq("id", existingAlert.id);
      } else {
        await supabase.from("brigade_alerts").insert({
          player_id: player.id,
          vote_count: brigadeInfo.count + 1,
          window_start: brigadeInfo.windowStart,
          status: "pending",
        });
      }

      await supabase
        .from("player_scores")
        .update({ has_active_brigade: true })
        .eq("player_id", player.id);
    }

    const { data: score } = await supabase
      .from("player_scores")
      .select("*")
      .eq("player_id", player.id)
      .single();

    return json({ success: true, score, brigade_warning: isBrigade });
  } catch (err) {
    console.error(err);
    return json({ error: err.message ?? "Internal error" }, 500);
  }
});

function validatePayload(payload: VotePayload) {
  if (!payload.server_id || !payload.character_suffix || !payload.display_name) {
    throw new Error("Missing player identification");
  }
  if (!["up", "down"].includes(payload.direction)) {
    throw new Error("Invalid direction");
  }
  if (payload.direction === "down" && payload.category === "vouch") {
    throw new Error("Category required for downvote");
  }
  if (payload.direction === "down") {
    const comment = (payload.comment ?? "").trim();
    if (comment.length === 0) {
      throw new Error("Comment is required for reports");
    }
  }
  if (payload.direction === "up" && !payload.category) {
    payload.category = "vouch";
  }
}

async function upsertPlayerName(
  supabase: ReturnType<typeof createClient>,
  playerId: string,
  displayName: string,
) {
  const trimmed = displayName.trim();
  if (!trimmed) return;

  // Insert if new; otherwise bump last_seen and count
  const { data: existing, error: lookupError } = await supabase
    .from("player_names")
    .select("id, seen_count")
    .eq("player_id", playerId)
    .eq("display_name", trimmed)
    .maybeSingle();

  if (lookupError) throw lookupError;

  if (!existing) {
    const { error } = await supabase.from("player_names").insert({
      player_id: playerId,
      display_name: trimmed,
      first_seen_at: new Date().toISOString(),
      last_seen_at: new Date().toISOString(),
      seen_count: 1,
    });
    if (error) throw error;
    return;
  }

  const { error } = await supabase
    .from("player_names")
    .update({
      last_seen_at: new Date().toISOString(),
      seen_count: (existing.seen_count ?? 1) + 1,
    })
    .eq("id", existing.id);
  if (error) throw error;
}

async function checkRateLimit(
  supabase: ReturnType<typeof createClient>,
  profileId: string,
  isModerator: boolean,
) {
  const { data: limits } = await supabase
    .from("vote_rate_limits")
    .select("*")
    .eq("profile_id", profileId)
    .single();

  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  // Moderators: unlimited votes
  if (isModerator) {
    return { allowed: true };
  }

  if (limits?.last_vote_at) {
    const elapsed = now.getTime() - new Date(limits.last_vote_at).getTime();
    if (elapsed < MIN_VOTE_INTERVAL_MS) {
      const minutesLeft = Math.ceil((MIN_VOTE_INTERVAL_MS - elapsed) / 60000);
      return { allowed: false, reason: `Wait ${minutesLeft} minutes before voting again` };
    }
  }

  let votesToday = limits?.votes_today ?? 0;
  if (limits?.votes_today_date !== today) votesToday = 0;

  if (votesToday >= MAX_VOTES_PER_DAY) {
    return { allowed: false, reason: "Daily vote limit reached (5/day)" };
  }

  return { allowed: true };
}

async function updateRateLimit(supabase: ReturnType<typeof createClient>, profileId: string) {
  const today = new Date().toISOString().slice(0, 10);
  const { data: limits } = await supabase
    .from("vote_rate_limits")
    .select("*")
    .eq("profile_id", profileId)
    .single();

  let votesToday = limits?.votes_today ?? 0;
  if (limits?.votes_today_date !== today) votesToday = 0;

  await supabase.from("vote_rate_limits").upsert({
    profile_id: profileId,
    last_vote_at: new Date().toISOString(),
    votes_today: votesToday + 1,
    votes_today_date: today,
  });
}

async function detectBrigade(supabase: ReturnType<typeof createClient>, playerId: string) {
  const windowStart = new Date(Date.now() - BRIGADE_WINDOW_MS).toISOString();

  const { count } = await supabase
    .from("votes")
    .select("*", { count: "exact", head: true })
    .eq("player_id", playerId)
    .gte("created_at", windowStart);

  return { count: count ?? 0, windowStart };
}

async function updateTrustScore(
  supabase: ReturnType<typeof createClient>,
  profileId: string,
  isBrigade: boolean,
) {
  const { data: profile } = await supabase
    .from("profiles")
    .select("trust_score, created_at")
    .eq("id", profileId)
    .single();

  if (!profile) return;

  let delta = isBrigade ? -0.15 : 0.02;

  const accountAgeWeeks = (Date.now() - new Date(profile.created_at).getTime()) / (7 * 86400000);
  const ageBonus = Math.min(accountAgeWeeks * 0.01, 0.5);

  const newScore = Math.max(0.1, Math.min(5.0, profile.trust_score + delta + (isBrigade ? 0 : ageBonus * 0.01)));

  await supabase.from("profiles").update({ trust_score: newScore }).eq("id", profileId);
}

async function recalculatePlayerScore(
  supabase: ReturnType<typeof createClient>,
  playerId: string,
) {
  const { data: votes } = await supabase
    .from("votes")
    .select("direction, category, weight_applied, is_brigade_flagged, is_moderator_validated")
    .eq("player_id", playerId);

  const aggregated = aggregateScores(votes ?? []);

  await supabase.from("player_scores").upsert({
    player_id: playerId,
    ...aggregated,
    updated_at: new Date().toISOString(),
  });
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
