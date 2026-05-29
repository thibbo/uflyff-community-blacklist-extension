import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const serverId = url.searchParams.get("server_id");
    const suffixes = url.searchParams.get("suffixes");

    if (!serverId || !suffixes) {
      return json({ error: "server_id and suffixes required" }, 400);
    }

    const suffixList = suffixes.split(",").filter(Boolean);
    if (suffixList.length === 0) {
      return json({ scores: {} });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );

    const { data: players } = await supabase
      .from("players")
      .select("id, character_suffix")
      .eq("server_id", parseInt(serverId))
      .in("character_suffix", suffixList);

    if (!players?.length) {
      return json({ scores: {} });
    }

    const playerIds = players.map((p) => p.id);

    const { data: scores } = await supabase
      .from("player_scores")
      .select("*")
      .in("player_id", playerIds);

    const { data: overrides } = await supabase
      .from("player_score_overrides")
      .select("*")
      .in("player_id", playerIds);

    const scoreMap: Record<string, unknown> = {};
    for (const player of players) {
      const score = scores?.find((s) => s.player_id === player.id);
      const override = overrides?.find((o) => o.player_id === player.id);
      const base = score ?? {
        severity: "none",
        weighted_score: 0,
        downvote_count: 0,
        upvote_count: 0,
        category_breakdown: {},
        has_active_brigade: false,
      };
      scoreMap[player.character_suffix] = override ? { ...base, ...override } : base;
    }

    return json({ scores: scoreMap });
  } catch (err) {
    return json({ error: err.message }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
