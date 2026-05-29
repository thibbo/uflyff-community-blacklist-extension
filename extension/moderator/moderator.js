import { renderAlertItems, renderFlaggedItems, setEmptyMessage } from "./moderator-dom.js";

const alertsList = document.getElementById("alerts-list");
const flaggedList = document.getElementById("flagged-list");
const alertCount = document.getElementById("alert-count");
const accessDenied = document.getElementById("access-denied");
const modContent = document.getElementById("mod-content");
const modError = document.getElementById("mod-error");
const modErrorText = document.getElementById("mod-error-text");
const modSuccess = document.getElementById("mod-success");
const modSuccessText = document.getElementById("mod-success-text");

function api() {
  const bl = globalThis.FlyffBL;
  if (!bl) {
    throw new Error("Extension config not loaded. Reload the extension and try again.");
  }
  return bl;
}

async function modFetch() {
  return api().apiFetch("moderator", { method: "GET" });
}

async function modAction(action, payload) {
  return api().apiFetch(`moderator?action=${encodeURIComponent(action)}`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

function showError(message) {
  if (!modError || !modErrorText) return;
  modErrorText.textContent = message;
  modError.hidden = false;
}

function clearError() {
  if (!modError) return;
  modError.hidden = true;
}

function showSuccess(message) {
  if (!modSuccess || !modSuccessText) return;
  modSuccessText.textContent = message;
  modSuccess.hidden = false;
  setTimeout(() => {
    modSuccess.hidden = true;
  }, 2500);
}

async function loadData() {
  try {
    clearError();
    const data = await modFetch();
    accessDenied.hidden = true;
    modContent.hidden = false;
    renderAlerts(data.alerts ?? []);
    renderFlagged(data.flagged_players ?? []);
  } catch (err) {
    showError(err?.message ?? String(err));
    accessDenied.hidden = false;
    modContent.hidden = true;
  }
}

function renderAlerts(alerts) {
  alertCount.textContent = alerts.length;
  if (alerts.length === 0) {
    setEmptyMessage(alertsList, "No pending alerts");
    return;
  }
  renderAlertItems(alertsList, alerts);
}

function renderFlagged(players) {
  if (players.length === 0) {
    setEmptyMessage(flaggedList, "No reported players");
    return;
  }
  renderFlaggedItems(flaggedList, players);
}

document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;

  const action = btn.dataset.action;
  let payload = {};

  if (action === "dismiss_brigade" || action === "confirm_brigade") {
    payload = { alert_id: btn.dataset.id };
  } else if (action === "validate_player") {
    payload = { player_id: btn.dataset.player, validated: btn.dataset.valid === "true" };
  }

  btn.disabled = true;
  const oldText = btn.textContent;
  btn.textContent = "…";
  try {
    clearError();
    await modAction(action, payload);
    await loadData();
    showSuccess("Action applied.");
  } catch (err) {
    showError(err?.message ?? String(err));
  } finally {
    btn.disabled = false;
    btn.textContent = oldText;
  }
});

document.getElementById("mod-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const discordId = document.getElementById("discord-id").value.trim();
  const isModerator = document.getElementById("is-mod").checked;

  try {
    clearError();
    await modAction("set_moderator", { discord_id: discordId, is_moderator: isModerator });
    document.getElementById("discord-id").value = "";
    showSuccess("Whitelist updated.");
  } catch (err) {
    showError(err?.message ?? String(err));
  }
});

loadData();

document.getElementById("override-form").addEventListener("submit", async (e) => {
  e.preventDefault();

  const serverId = parseInt(document.getElementById("override-server").value, 10);
  const suffix = document.getElementById("override-suffix").value.trim();
  const down = document.getElementById("override-down").value;
  const up = document.getElementById("override-up").value;
  const score = document.getElementById("override-score").value;
  const severity = document.getElementById("override-severity").value;

  const payload = {
    server_id: serverId,
    character_suffix: suffix,
    ...(down !== "" ? { downvote_count: parseInt(down, 10) } : {}),
    ...(up !== "" ? { upvote_count: parseInt(up, 10) } : {}),
    ...(score !== "" ? { weighted_score: parseFloat(score) } : {}),
    ...(severity !== "" ? { severity } : {}),
  };

  try {
    clearError();
    await modAction("set_score_override", payload);
    showSuccess("Override applied. Reload the ranking page if needed.");
  } catch (err) {
    showError(err?.message ?? String(err));
  }
});

document.getElementById("override-clear").addEventListener("click", async () => {
  const serverId = parseInt(document.getElementById("override-server").value, 10);
  const suffix = document.getElementById("override-suffix").value.trim();
  if (!serverId || !suffix) {
    alert("Fill Server ID and Hashtag to clear.");
    return;
  }

  try {
    clearError();
    await modAction("clear_score_override", { server_id: serverId, character_suffix: suffix });
    showSuccess("Override cleared.");
  } catch (err) {
    showError(err?.message ?? String(err));
  }
});
