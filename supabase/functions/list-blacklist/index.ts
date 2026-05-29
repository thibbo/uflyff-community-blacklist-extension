import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type Row = Record<string, unknown>;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const url = new URL(req.url);
    const serverIdParam = url.searchParams.get("server_id");
    const minDownvotesParam = url.searchParams.get("min_downvotes");
    const limitParam = url.searchParams.get("limit");

    const serverId = serverIdParam ? parseInt(serverIdParam, 10) : null;
    const minDownvotes = minDownvotesParam ? parseInt(minDownvotesParam, 10) : 1;
    const limit = limitParam ? Math.min(500, Math.max(1, parseInt(limitParam, 10))) : 200;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );

    let q = supabase
      .from("player_scores")
      .select(`
        player_id,
        weighted_score,
        downvote_count,
        upvote_count,
        severity,
        category_breakdown,
        has_active_brigade,
        updated_at,
        players (server_id, server_name, character_suffix, display_name)
      `)
      .gte("downvote_count", minDownvotes)
      .order("weighted_score", { ascending: true })
      .limit(limit);

    if (serverId !== null && !Number.isNaN(serverId)) {
      // filter on joined table
      q = q.eq("players.server_id", serverId);
    }

    const { data: rows, error } = await q;
    if (error) throw error;

    const playerIds = (rows ?? []).map((r: any) => r.player_id).filter(Boolean);
    const uniquePlayerIds = [...new Set(playerIds)];

    const namesByPlayer = await fetchNamesByPlayerId(supabase, uniquePlayerIds);
    const commentsByPlayer = await fetchCommentsByPlayerId(supabase, uniquePlayerIds);

    const items = (rows ?? []).map((r: any) => ({
      ...r,
      past_names: namesByPlayer[r.player_id] ?? [],
      comments: commentsByPlayer[r.player_id] ?? [],
    }));

    return json({ items });
  } catch (err) {
    return json({ error: err.message ?? "Internal error" }, 500);
  }
});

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

async function fetchCommentsByPlayerId(
  supabase: ReturnType<typeof createClient>,
  playerIds: string[],
): Promise<Record<string, { created_at: string; category: string; comment: string }[]>> {
  if (playerIds.length === 0) return {};

  const { data, error } = await supabase
    .from("votes")
    .select("player_id, created_at, category, comment")
    .in("player_id", playerIds)
    .not("comment", "is", null)
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) throw error;

  const out: Record<string, { created_at: string; category: string; comment: string }[]> = {};
  for (const row of data ?? []) {
    const pid = row.player_id as string;
    out[pid] ??= [];
    if (out[pid].length >= 10) continue;
    out[pid].push({
      created_at: row.created_at as string,
      category: row.category as string,
      comment: row.comment as string,
    });
  }
  return out;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

