export function setEmptyMessage(container, message) {
  container.replaceChildren();
  const p = document.createElement("p");
  p.className = "empty";
  p.textContent = message;
  container.appendChild(p);
}

export function renderAlertItems(container, alerts) {
  container.replaceChildren();
  for (const alert of alerts) {
    const p = alert.players ?? {};
    const item = document.createElement("div");
    item.className = "item";
    item.dataset.alertId = alert.id;

    const info = document.createElement("div");
    info.className = "item-info";
    const strong = document.createElement("strong");
    strong.textContent = `${p.display_name ?? ""} #${p.character_suffix ?? ""}`;
    const span = document.createElement("span");
    const pastNames = (alert.past_names ?? []).slice(0, 5);
    const pastNamesText = pastNames.length ? ` · Names: ${pastNames.join(", ")}` : "";
    span.textContent = `${p.server_name ?? ""} · ${alert.vote_count} votes in 1h · ${new Date(alert.created_at).toLocaleString("en")}${pastNamesText}`;
    info.append(strong, span);

    const actions = document.createElement("div");
    actions.className = "item-actions";
    const dismissBtn = document.createElement("button");
    dismissBtn.className = "btn-dismiss";
    dismissBtn.dataset.action = "dismiss_brigade";
    dismissBtn.dataset.id = alert.id;
    dismissBtn.textContent = "Legit (keep)";
    const confirmBtn = document.createElement("button");
    confirmBtn.className = "btn-confirm";
    confirmBtn.dataset.action = "confirm_brigade";
    confirmBtn.dataset.id = alert.id;
    confirmBtn.textContent = "Brigade (invalidate)";
    actions.append(dismissBtn, confirmBtn);

    item.append(info, actions);
    container.appendChild(item);
  }
}

export function renderFlaggedItems(container, players) {
  container.replaceChildren();
  for (const entry of players) {
    const p = entry.players ?? {};
    const item = document.createElement("div");
    item.className = "item";

    const info = document.createElement("div");
    info.className = "item-info";
    const strong = document.createElement("strong");
    const severity = ["none", "suspect", "avoid", "confirmed"].includes(entry.severity)
      ? entry.severity
      : "none";
    strong.className = `severity-${severity}`;
    strong.textContent = `${p.display_name ?? ""} #${p.character_suffix ?? ""}`;
    const span = document.createElement("span");
    const pastNames = (entry.past_names ?? []).slice(0, 5);
    const pastNamesText = pastNames.length ? ` · Names: ${pastNames.join(", ")}` : "";
    span.textContent = `${p.server_name ?? ""} · Score: ${Number(entry.weighted_score ?? 0).toFixed(1)} · 👎${entry.downvote_count ?? 0} 👍${entry.upvote_count ?? 0}${pastNamesText}`;
    info.append(strong, span);

    const comments = entry.recent_comments ?? [];
    if (comments.length > 0) {
      const commentsWrap = document.createElement("div");
      commentsWrap.className = "comments";
      const meta = document.createElement("div");
      meta.className = "comment-meta";
      meta.textContent = `Recent comments (${comments.length})`;
      commentsWrap.appendChild(meta);
      for (const c of comments) {
        const block = document.createElement("div");
        block.className = "comment";
        const cMeta = document.createElement("div");
        cMeta.className = "comment-meta";
        cMeta.textContent = `${new Date(c.created_at).toLocaleString("en")} · ${c.direction}/${c.category}`;
        const body = document.createElement("div");
        body.textContent = c.comment ?? "";
        block.append(cMeta, body);
        commentsWrap.appendChild(block);
      }
      info.appendChild(commentsWrap);
    }

    const actions = document.createElement("div");
    actions.className = "item-actions";
    const validateBtn = document.createElement("button");
    validateBtn.className = "btn-validate";
    validateBtn.dataset.action = "validate_player";
    validateBtn.dataset.player = entry.player_id;
    validateBtn.dataset.valid = "true";
    validateBtn.textContent = "Confirm reports";
    const clearBtn = document.createElement("button");
    clearBtn.className = "btn-invalidate";
    clearBtn.dataset.action = "validate_player";
    clearBtn.dataset.player = entry.player_id;
    clearBtn.dataset.valid = "false";
    clearBtn.textContent = "Clear (innocent)";
    actions.append(validateBtn, clearBtn);

    item.append(info, actions);
    container.appendChild(item);
  }
}
