(function () {
  "use strict";

  const SEVERITY = {
    none: { flag: "", label: "", color: "" },
    suspect: { flag: "🟡", label: "Suspect", color: "#f59e0b" },
    avoid: { flag: "🟠", label: "Avoid", color: "#f97316" },
    confirmed: { flag: "🔴", label: "Confirmed", color: "#ef4444" },
  };

  const CATEGORIES = {
    scam: "Scam",
    toxicity: "Toxicity",
    rmt: "RMT",
    griefing: "Griefing",
  };

  // Robust parser for "Name #HASH". Name can contain any Unicode characters.
  // HASH is alphanumeric (as shown by the site).
  const NAME_PATTERN = /^(.*?)\s*#\s*([0-9A-Za-z]+)\s*$/;
  const ext = globalThis.browser ?? globalThis.chrome;
  const runtime = ext.runtime;
  let scoreCache = {};

  function sendExtensionMessage(msg) {
    return new Promise((resolve, reject) => {
      if (!runtime?.id) {
        reject(new Error("Extension inactive — reload it in your browser's extension page."));
        return;
      }
      try {
        runtime.sendMessage(msg, (response) => {
          const lastErr = runtime.lastError ?? globalThis.chrome?.runtime?.lastError;
          if (lastErr) {
            reject(new Error(lastErr.message));
            return;
          }
          if (response?.error) {
            reject(new Error(response.error));
            return;
          }
          resolve(response ?? {});
        });
      } catch (e) {
        reject(e);
      }
    });
  }
  let observer = null;
  let initAttempts = 0;
  let lastLocalFilter = "";

  function getServerId() {
    return new URLSearchParams(window.location.search).get("server") ?? "0";
  }

  function parsePlayerName(text) {
    // Normalize whitespace (handles NBSP etc.)
    const cleaned = text
      .replace(/[♂♀]/g, "")
      .replace(/\u00A0/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const match = cleaned.match(NAME_PATTERN);
    if (!match) return null;

    const displayName = (match[1] ?? "").trim();
    const suffix = (match[2] ?? "").trim().toUpperCase();
    if (!displayName || !suffix) return null;

    return { displayName, suffix };
  }

  function findRankingTable() {
    const tables = document.querySelectorAll("table");
    for (const table of tables) {
      const headers = [...table.querySelectorAll("th, thead td")].map((el) =>
        el.textContent.trim().toLowerCase(),
      );
      if (headers.includes("name") && (headers.includes("server") || headers.includes("level"))) {
        return table;
      }
    }
    return null;
  }

  function getTableRows(table) {
    const bodyRows = table.querySelectorAll("tbody tr");
    if (bodyRows.length > 0) return [...bodyRows];
    return [...table.querySelectorAll("tr")].filter((tr) => tr.querySelectorAll("td").length >= 5);
  }

  function getColumnIndices(table) {
    const headers = [...table.querySelectorAll("th, thead td")].map((el) =>
      el.textContent.trim().toLowerCase(),
    );
    return {
      name: headers.indexOf("name"),
      server: headers.indexOf("server"),
    };
  }

  function extractRowData(row, colIndices) {
    const cells = row.querySelectorAll("td");
    if (cells.length < 5) return null;

    let nameCell = colIndices.name >= 0 ? cells[colIndices.name] : cells[1];
    let nameText = nameCell?.textContent?.trim() ?? "";

    if (!parsePlayerName(nameText)) {
      for (const cell of cells) {
        const text = cell.textContent.trim();
        if (parsePlayerName(text)) {
          nameCell = cell;
          nameText = text;
          break;
        }
      }
    }

    const parsed = parsePlayerName(nameText);
    if (!parsed) return null;

    const serverName =
      (colIndices.server >= 0 ? cells[colIndices.server]?.textContent.trim() : null) ??
      cells[cells.length - 1]?.textContent.trim() ??
      "";

    return {
      suffix: parsed.suffix,
      displayName: parsed.displayName,
      serverId: parseInt(getServerId(), 10),
      serverName,
      nameCell,
      row,
    };
  }

  // Local filter: allow searching by hashtag (#166) even if site doesn't support it.
  // This only hides rows client-side; it doesn't change server-side pagination.
  function hookLocalSearchFilter() {
    const input = document.getElementById("searchInput");
    if (!input || input.dataset.flyffBlHooked) return;
    input.dataset.flyffBlHooked = "true";

    const apply = () => {
      const q = (input.value ?? "").trim();
      if (q === lastLocalFilter) return;
      lastLocalFilter = q;
      applyLocalFilter(q);
    };

    input.addEventListener("input", apply);
    apply();
  }

  function applyLocalFilter(query) {
    const table = findRankingTable();
    if (!table) return;

    const colIndices = getColumnIndices(table);
    const rows = getTableRows(table);

    const normalized = query.trim();
    if (!normalized) {
      for (const tr of rows) tr.style.display = "";
      return;
    }

    // Hashtag mode: "#166" or "166#" or "秦牧 #166"
    const m = normalized.match(/#\s*([A-Za-z0-9]+)\s*$/) ?? normalized.match(/^([A-Za-z0-9]+)\s*#$/);
    const wantedSuffix = m ? m[1].toUpperCase() : null;
    const wantedText = normalized.toLowerCase();

    for (const tr of rows) {
      const data = extractRowData(tr, colIndices);
      if (!data) continue;

      const matches = wantedSuffix
        ? data.suffix === wantedSuffix
        : (data.displayName + " #" + data.suffix).toLowerCase().includes(wantedText);

      tr.style.display = matches ? "" : "none";
    }
  }

  function createFlagOverlay(severity, score) {
    const info = SEVERITY[severity] ?? SEVERITY.none;
    if (severity === "none") return null;

    const overlay = document.createElement("span");
    overlay.className = "flyff-bl-flag";
    overlay.title = buildTooltip(score);
    const icon = document.createElement("span");
    icon.className = "flyff-bl-flag-icon";
    icon.textContent = info.flag;
    overlay.append(icon);
    overlay.style.setProperty("--flag-color", info.color);
    return overlay;
  }

  function buildTooltip(score) {
    if (!score) return "";
    const lines = [`Score: ${score.weighted_score?.toFixed(1) ?? 0}`];
    lines.push(`👎 ${score.downvote_count ?? 0}  👍 ${score.upvote_count ?? 0}`);
    if (score.category_breakdown) {
      for (const [cat, weight] of Object.entries(score.category_breakdown)) {
        if (CATEGORIES[cat]) {
          lines.push(`${CATEGORIES[cat]}: ${weight.toFixed(1)}`);
        }
      }
    }
    if (score.has_active_brigade) {
      lines.push("⚠️ Suspected brigade under review");
    }
    return lines.join("\n");
  }

  function createVoteControls(playerData) {
    const container = document.createElement("div");
    container.className = "flyff-bl-votes";

    const upBtn = document.createElement("button");
    upBtn.type = "button";
    upBtn.className = "flyff-bl-btn flyff-bl-btn-up";
    upBtn.title = "Vouch (counter-vote)";
    upBtn.textContent = "▲";
    upBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openVoteModal(playerData, "up");
    });

    const downBtn = document.createElement("button");
    downBtn.type = "button";
    downBtn.className = "flyff-bl-btn flyff-bl-btn-down";
    downBtn.title = "Report";
    downBtn.textContent = "▼";
    downBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openVoteModal(playerData, "down");
    });

    container.append(upBtn, downBtn);
    return container;
  }

  function openVoteModal(playerData, direction) {
    closeModal();

    sendExtensionMessage({ type: "GET_SESSION" })
      .then(({ session, profile }) => {
        if (!session?.access_token) {
          showToast("Sign in with Discord via the extension icon before voting");
          return;
        }
        showVoteModal(playerData, direction, profile?.is_moderator === true);
      })
      .catch((err) => {
        const msg = err.message?.includes("Receiving end does not exist")
          ? "Background unreachable — reload the extension"
          : err.message;
        showToast(msg);
      });
  }

  function showVoteModal(playerData, direction, isModerator) {
    closeModal();

    const modal = document.createElement("div");
    modal.className = "flyff-bl-modal-overlay";
    modal.id = "flyff-bl-modal";

    const isDown = direction === "down";
    const panel = document.createElement("div");
    panel.className = "flyff-bl-modal";

    const title = document.createElement("h3");
    title.textContent = `${isDown ? "Report" : "Vouch"} — ${playerData.displayName} #${playerData.suffix}`;
    panel.appendChild(title);

    const categoryLabel = document.createElement("label");
    categoryLabel.textContent = "Category ";
    const categorySelect = document.createElement("select");
    categorySelect.id = "flyff-bl-category";
    if (isDown) {
      for (const [key, label] of Object.entries(CATEGORIES)) {
        const opt = document.createElement("option");
        opt.value = key;
        opt.textContent = label;
        categorySelect.appendChild(opt);
      }
    } else {
      const opt = document.createElement("option");
      opt.value = "vouch";
      opt.textContent = "Vouch / Counter-vote";
      categorySelect.appendChild(opt);
    }
    categoryLabel.appendChild(categorySelect);
    panel.appendChild(categoryLabel);

    const commentLabel = document.createElement("label");
    commentLabel.textContent = isDown ? "Comment (required) " : "Comment (optional) ";
    const commentArea = document.createElement("textarea");
    commentArea.id = "flyff-bl-comment";
    commentArea.maxLength = 500;
    commentArea.placeholder = isDown
      ? "Explain why you are reporting this player..."
      : "Additional details...";
    commentLabel.appendChild(commentArea);
    panel.appendChild(commentLabel);

    const hint = document.createElement("p");
    hint.className = "flyff-bl-hint";
    hint.textContent = isModerator
      ? "Moderator: unlimited votes"
      : "Limits: 1 vote/hour · 5 votes/day";
    panel.appendChild(hint);

    const actions = document.createElement("div");
    actions.className = "flyff-bl-modal-actions";
    const cancelBtn = document.createElement("button");
    cancelBtn.className = "flyff-bl-btn-cancel";
    cancelBtn.textContent = "Cancel";
    const submitBtn = document.createElement("button");
    submitBtn.className = "flyff-bl-btn-submit";
    submitBtn.textContent = isDown ? "Report" : "Vote";
    actions.append(cancelBtn, submitBtn);
    panel.appendChild(actions);

    const errorEl = document.createElement("p");
    errorEl.className = "flyff-bl-error";
    errorEl.hidden = true;
    panel.appendChild(errorEl);

    modal.appendChild(panel);
    document.body.appendChild(modal);

    cancelBtn.addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });

    submitBtn.addEventListener("click", async () => {
      const category = categorySelect.value;
      const comment = commentArea.value.trim();

      try {
        errorEl.hidden = true;
        if (isDown && comment.length === 0) {
          throw new Error("A comment is required for reports.");
        }
        const result = await sendExtensionMessage({
          type: "SUBMIT_VOTE",
          payload: {
            server_id: playerData.serverId,
            server_name: playerData.serverName,
            character_suffix: playerData.suffix,
            display_name: playerData.displayName,
            direction,
            category,
            comment: comment || undefined,
          },
        });

        if (result.score) {
          scoreCache[playerData.suffix] = result.score;
        }

        if (result.brigade_warning) {
          showToast("⚠️ Brigade activity detected — vote weight reduced");
        } else {
          showToast("✅ Vote saved");
        }

        closeModal();
        // Update UI immediately for this row, then refresh everything in background.
        injectUI(playerData.row, playerData);
        await refreshScores();
        await processTable();
      } catch (err) {
        const msg = err.message?.includes("Receiving end does not exist")
          ? "Background unreachable — reload the extension (about:debugging)"
          : err.message;
        errorEl.textContent = msg;
        errorEl.hidden = false;
      }
    });
  }

  function closeModal() {
    document.getElementById("flyff-bl-modal")?.remove();
  }

  function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "flyff-bl-toast";
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
  }

  function injectUI(row, playerData) {
    const score = scoreCache[playerData.suffix];
    const severity = score?.severity ?? "none";
    const nameCell = playerData.nameCell;

    row.classList.remove("flyff-bl-flagged", "flyff-bl-severity-suspect", "flyff-bl-severity-avoid", "flyff-bl-severity-confirmed");
    if (severity !== "none") {
      row.classList.add("flyff-bl-flagged", `flyff-bl-severity-${severity}`);
    }

    if (row.dataset.flyffBlInjected) {
      updateExistingUI(nameCell, severity, score);
      return;
    }
    row.dataset.flyffBlInjected = "true";

    const wrapper = document.createElement("div");
    wrapper.className = "flyff-bl-name-wrapper";

    // Keep original row content (gender icon, name link, etc.)
    while (nameCell.firstChild) {
      wrapper.appendChild(nameCell.firstChild);
    }

    const flag = createFlagOverlay(severity, score);
    if (flag) wrapper.insertBefore(flag, wrapper.firstChild);

    wrapper.appendChild(createVoteControls(playerData));
    nameCell.appendChild(wrapper);
  }

  function updateExistingUI(nameCell, severity, score) {
    const wrapper = nameCell.querySelector(".flyff-bl-name-wrapper");
    if (!wrapper) return;

    wrapper.querySelector(".flyff-bl-flag")?.remove();

    const flag = createFlagOverlay(severity, score);
    if (flag) wrapper.insertBefore(flag, wrapper.firstChild);
  }

  async function fetchScoresForRows(rows) {
    const suffixes = [...new Set(rows.map((r) => r.suffix))];
    if (suffixes.length === 0) return;

    try {
      const serverId = rows[0].serverId;
      const result = await sendExtensionMessage({
        type: "GET_SCORES",
        serverId,
        suffixes,
      });
      if (result.scores) {
        scoreCache = { ...scoreCache, ...result.scores };
      }
    } catch (err) {
      console.warn("[FlyFF Community Blacklist] Failed to fetch scores:", err);
    }
  }

  async function refreshScores() {
    const table = findRankingTable();
    if (!table) return;

    const colIndices = getColumnIndices(table);
    const rows = getTableRows(table)
      .map((row) => extractRowData(row, colIndices))
      .filter(Boolean);

    await fetchScoresForRows(rows);
  }

  async function processTable() {
    const table = findRankingTable();
    if (!table) return;

    const colIndices = getColumnIndices(table);
    const rowDataList = getTableRows(table)
      .map((row) => extractRowData(row, colIndices))
      .filter(Boolean);

    if (rowDataList.length === 0) return;

    await fetchScoresForRows(rowDataList);

    for (const data of rowDataList) {
      injectUI(data.row, data);
    }
  }

  function startObserver() {
    if (observer) observer.disconnect();

    observer = new MutationObserver(() => {
      clearTimeout(observer._debounce);
      observer._debounce = setTimeout(processTable, 300);
    });

    observer.observe(document.body, { childList: true, subtree: true });
  }

  function init() {
    processTable().then(() => {
      const table = findRankingTable();
      if (!table && initAttempts < 20) {
        initAttempts++;
        setTimeout(init, 500);
      }
    });
    startObserver();
    setInterval(refreshScores, 60_000);
    hookLocalSearchFilter();
    injectBlacklistFloatingButton();
  }

  function injectBlacklistFloatingButton() {
    if (document.getElementById("flyff-bl-blacklist-fab")) return;

    const btn = document.createElement("button");
    btn.id = "flyff-bl-blacklist-fab";
    btn.className = "flyff-bl-fab";
    btn.type = "button";
    btn.textContent = "View blacklist";
    btn.title = "Open the community blacklist";
    btn.addEventListener("click", async () => {
      const url = runtime.getURL("blacklist/blacklist.html");
      try {
        await sendExtensionMessage({ type: "OPEN_BLACKLIST" });
      } catch {
        const opened = window.open(url, "_blank", "noopener,noreferrer");
        if (!opened) {
          showToast("Could not open blacklist — allow popups for universe.flyff.com");
        }
      }
    });

    document.body.appendChild(btn);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
