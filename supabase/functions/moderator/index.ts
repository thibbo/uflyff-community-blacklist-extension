import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { aggregateScores } from "../_shared/scoring.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Unauthorized" }, 401);

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Unauthorized" }, 401);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: modProfile } = await supabase
      .from("profiles")
      .select("id, is_moderator")
      .eq("id", user.id)
      .single();

    if (!modProfile?.is_moderator) {
      return json({ error: "Forbidden" }, 403);
    }

    const url = new URL(req.url);
    const action = url.searchParams.get("action");

    if (req.method === "GET") {
      const { data: alerts } = await supabase
        .from("brigade_alerts")
        .select(`
          *,
          players (display_name, server_name, character_suffix, server_id)
        `)
        .eq("status", "pending")
        .order("created_at", { ascending: false });

      const { data: flaggedPlayers } = await supabase
        .from("player_scores")
        .select(`
          *,
          players (display_name, server_name, character_suffix, server_id)
        `)
        .gte("downvote_count", 1)
        .order("weighted_score", { ascending: true })
        .limit(50);

      const playerIds = [
        ...(alerts ?? []).map((a) => a.player_id),
        ...(flaggedPlayers ?? []).map((p) => p.player_id),
      ].filter(Boolean);

      const uniquePlayerIds = [...new Set(playerIds)];
      const namesByPlayer = await fetchNamesByPlayerId(supabase, uniquePlayerIds);
      const commentsByPlayer = await fetchRecentCommentsByPlayerId(supabase, uniquePlayerIds);

      const enrich = (row: any) => ({
        ...row,
        past_names: namesByPlayer[row.player_id] ?? [],
        recent_comments: commentsByPlayer[row.player_id] ?? [],
      });

      return json({
        alerts: (alerts ?? []).map(enrich),
        flagged_players: (flaggedPlayers ?? []).map(enrich),
      });
    }

    if (req.method === "POST" && action) {
      const body = await req.json();
      return handleModeratorAction(supabase, modProfile.id, action, body);
    }

    return json({ error: "Invalid request" }, 400);
  } catch (err) {
    return json({ error: err.message }, 500);
  }
});

async function handleModeratorAction(
  supabase: ReturnType<typeof createClient>,
  moderatorId: string,
  action: string,
  body: Record<string, unknown>,
) {
  switch (action) {
    case "dismiss_brigade": {
      const { alert_id, notes } = body as { alert_id: string; notes?: string };
      await supabase.from("brigade_alerts").update({
        status: "dismissed",
        reviewed_by: moderatorId,
        reviewed_at: new Date().toISOString(),
        notes,
      }).eq("id", alert_id);

      const { data: alert } = await supabase
        .from("brigade_alerts")
        .select("player_id")
        .eq("id", alert_id)
        .single();

      if (alert) {
        await invalidateBrigadeVotes(supabase, alert.player_id, true);
        await recalculateScore(supabase, alert.player_id);
        await supabase.from("player_scores")
          .update({ has_active_brigade: false })
          .eq("player_id", alert.player_id);
      }
      return json({ success: true });
    }

    case "confirm_brigade": {
      const { alert_id, notes } = body as { alert_id: string; notes?: string };
      await supabase.from("brigade_alerts").update({
        status: "confirmed",
        reviewed_by: moderatorId,
        reviewed_at: new Date().toISOString(),
        notes,
      }).eq("id", alert_id);

      const { data: alert } = await supabase
        .from("brigade_alerts")
        .select("player_id")
        .eq("id", alert_id)
        .single();

      if (alert) {
        await invalidateBrigadeVotes(supabase, alert.player_id, false);
        await recalculateScore(supabase, alert.player_id);
      }
      return json({ success: true });
    }

    case "validate_player": {
      const { player_id, validated } = body as { player_id: string; validated: boolean };
      await supabase.from("votes")
        .update({ is_moderator_validated: validated })
        .eq("player_id", player_id);
      await recalculateScore(supabase, player_id);
      return json({ success: true });
    }

    case "set_moderator": {
      const { discord_id, is_moderator } = body as { discord_id: string; is_moderator: boolean };
      await supabase.from("profiles")
        .update({ is_moderator })
        .eq("discord_id", discord_id);
      return json({ success: true });
    }

    case "set_score_override": {
      const {
        server_id,
        character_suffix,
        weighted_score,
        downvote_count,
        upvote_count,
        severity,
      } = body as {
        server_id: number;
        character_suffix: string;
        weighted_score?: number;
        downvote_count?: number;
        upvote_count?: number;
        severity?: "none" | "suspect" | "avoid" | "confirmed";
      };

      const { data: player, error: playerError } = await supabase
        .from("players")
        .select("id")
        .eq("server_id", server_id)
        .eq("character_suffix", character_suffix.toUpperCase())
        .single();
      if (playerError) throw playerError;

      const payload: Record<string, unknown> = {
        player_id: player.id,
        updated_at: new Date().toISOString(),
      };
      if (weighted_score !== undefined) payload.weighted_score = weighted_score;
      if (downvote_count !== undefined) payload.downvote_count = downvote_count;
      if (upvote_count !== undefined) payload.upvote_count = upvote_count;
      if (severity !== undefined) payload.severity = severity;

      const { error } = await supabase.from("player_score_overrides").upsert(payload);
      if (error) throw error;

      return json({ success: true });
    }

    case "clear_score_override": {
      const { server_id, character_suffix } = body as { server_id: number; character_suffix: string };
      const { data: player, error: playerError } = await supabase
        .from("players")
        .select("id")
        .eq("server_id", server_id)
        .eq("character_suffix", character_suffix.toUpperCase())
        .single();
      if (playerError) throw playerError;

      const { error } = await supabase
        .from("player_score_overrides")
        .delete()
        .eq("player_id", player.id);
      if (error) throw error;

      return json({ success: true });
    }

    default:
      return json({ error: "Unknown action" }, 400);
  }
}

async function invalidateBrigadeVotes(
  supabase: ReturnType<typeof createClient>,
  playerId: string,
  validated: boolean,
) {
  await supabase.from("votes")
    .update({ is_moderator_validated: validated })
    .eq("player_id", playerId)
    .eq("is_brigade_flagged", true);
}

async function recalculateScore(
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

async function fetchNamesByPlayerId(
  supabase: ReturnType<typeof createClient>,
  playerIds: string[],
): Promise<Record<string, string[]>> {
  if (playerIds.length === 0) return {};

  const { data, error } = await supabase
    .from("player_names")
    .select("player_id, display_name, last_seen_at")
    .in("player_id", playerIds)
    .order("last_seen_at", { ascending: false });

  if (error) throw error;

  const out: Record<string, string[]> = {};
  for (const row of data ?? []) {
    const pid = row.player_id as string;
    out[pid] ??= [];
    if (!out[pid].includes(row.display_name)) out[pid].push(row.display_name);
  }
  return out;
}

async function fetchRecentCommentsByPlayerId(
  supabase: ReturnType<typeof createClient>,
  playerIds: string[],
): Promise<Record<string, { created_at: string; direction: string; category: string; comment: string }[]>> {
  if (playerIds.length === 0) return {};

  // Pull a capped list; then group + keep first N per player.
  const { data, error } = await supabase
    .from("votes")
    .select("player_id, created_at, direction, category, comment")
    .in("player_id", playerIds)
    .not("comment", "is", null)
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) throw error;

  const out: Record<string, { created_at: string; direction: string; category: string; comment: string }[]> = {};
  for (const row of data ?? []) {
    const pid = row.player_id as string;
    out[pid] ??= [];
    if (out[pid].length >= 5) continue;
    out[pid].push({
      created_at: row.created_at as string,
      direction: row.direction as string,
      category: row.category as string,
      comment: row.comment as string,
    });
  }
  return out;
}
