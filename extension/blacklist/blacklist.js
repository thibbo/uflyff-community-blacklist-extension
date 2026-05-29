const filterHashtag = document.getElementById("filter-hashtag");
const filterName = document.getElementById("filter-name");
const filterComment = document.getElementById("filter-comment");
const filterServer = document.getElementById("filter-server");
const rowsEl = document.getElementById("rows");
const statusEl = document.getElementById("status");
const refreshBtn = document.getElementById("refresh");
const clearBtn = document.getElementById("clear");

let allItems = [];

function api() {
  if (typeof FlyffBL === "undefined") {
    throw new Error("Extension config not loaded. Reload the extension and try again.");
  }
  return FlyffBL;
}

function showError(message) {
  statusEl.textContent = message;
  statusEl.hidden = false;
}

function clearError() {
  statusEl.hidden = true;
  statusEl.textContent = "";
}

function severityClass(sev) {
  const allowed = new Set(["none", "suspect", "avoid", "confirmed"]);
  return `sev-${allowed.has(sev) ? sev : "none"}`;
}

function appendTextCell(row, text, className) {
  const td = document.createElement("td");
  if (className) td.className = className;
  td.textContent = text;
  row.appendChild(td);
}

function normalizeHashtag(q) {
  const s = (q ?? "").trim();
  if (!s) return "";
  const m = s.match(/#\s*([0-9A-Za-z]+)\s*$/) ?? s.match(/^([0-9A-Za-z]+)$/);
  return (m?.[1] ?? "").toUpperCase();
}

function matchesItem(item, f) {
  if (f.serverId && String(item.players?.server_id ?? "") !== String(f.serverId)) return false;
  if (f.hashtag && String(item.players?.character_suffix ?? "").toUpperCase() !== f.hashtag) return false;

  if (f.name) {
    const current = `${item.players?.display_name ?? ""}`.toLowerCase();
    const past = (item.past_names ?? []).join(" ").toLowerCase();
    if (!current.includes(f.name) && !past.includes(f.name)) return false;
  }

  if (f.comment) {
    const comments = (item.comments ?? []).map((c) => c.comment ?? "").join(" ").toLowerCase();
    if (!comments.includes(f.comment)) return false;
  }

  return true;
}

function render(items) {
  const frag = document.createDocumentFragment();

  for (const item of items) {
    const p = item.players ?? {};
    const pastNames = (item.past_names ?? []).slice(0, 10);
    const comments = (item.comments ?? []).slice(0, 10);
    const tr = document.createElement("tr");

    appendTextCell(tr, String(p.server_name ?? p.server_id ?? ""));
    appendTextCell(tr, String(p.display_name ?? ""));
    appendTextCell(tr, `#${p.character_suffix ?? ""}`);
    appendTextCell(tr, String(item.severity ?? "none"), severityClass(item.severity));
    appendTextCell(tr, Number(item.weighted_score ?? 0).toFixed(1));
    appendTextCell(tr, String(item.downvote_count ?? 0));
    appendTextCell(tr, String(item.upvote_count ?? 0));

    const pastTd = document.createElement("td");
    if (pastNames.length === 0) {
      const empty = document.createElement("span");
      empty.className = "muted";
      empty.textContent = "—";
      pastTd.appendChild(empty);
    } else {
      for (const name of pastNames) {
        const pill = document.createElement("span");
        pill.className = "pill";
        pill.textContent = name;
        pastTd.appendChild(pill);
      }
    }
    tr.appendChild(pastTd);

    const commentsTd = document.createElement("td");
    if (comments.length === 0) {
      const empty = document.createElement("span");
      empty.className = "muted";
      empty.textContent = "—";
      commentsTd.appendChild(empty);
    } else {
      for (const c of comments) {
        const block = document.createElement("div");
        block.className = "comment";
        const meta = document.createElement("div");
        meta.className = "meta";
        meta.textContent = `${new Date(c.created_at).toLocaleString("en")} · ${c.category}`;
        const body = document.createElement("div");
        body.textContent = c.comment ?? "";
        block.append(meta, body);
        commentsTd.appendChild(block);
      }
    }
    tr.appendChild(commentsTd);

    appendTextCell(
      tr,
      item.updated_at ? new Date(item.updated_at).toLocaleString("en") : "—",
      "muted",
    );
    frag.appendChild(tr);
  }

  rowsEl.replaceChildren(frag);
}

function applyFilters() {
  const f = {
    hashtag: normalizeHashtag(filterHashtag.value),
    name: (filterName.value ?? "").trim().toLowerCase(),
    comment: (filterComment.value ?? "").trim().toLowerCase(),
    serverId: (filterServer.value ?? "").trim(),
  };

  const filtered = allItems.filter((it) => matchesItem(it, f));
  render(filtered);
}

async function load() {
  clearError();
  const loadingRow = document.createElement("tr");
  const loadingCell = document.createElement("td");
  loadingCell.colSpan = 10;
  loadingCell.className = "muted";
  loadingCell.textContent = "Loading…";
  loadingRow.appendChild(loadingCell);
  rowsEl.replaceChildren(loadingRow);

  try {
    const serverId = (filterServer.value ?? "").trim();
    const params = new URLSearchParams();
    if (serverId) params.set("server_id", serverId);
    params.set("min_downvotes", "1");
    params.set("limit", "500");

    const result = await api().apiFetchPublic(`list-blacklist?${params.toString()}`, { method: "GET" });
    allItems = result.items ?? [];
    applyFilters();
  } catch (err) {
    showError(err?.message ?? String(err));
    rowsEl.replaceChildren();
  }
}

filterHashtag.addEventListener("input", applyFilters);
filterName.addEventListener("input", applyFilters);
filterComment.addEventListener("input", applyFilters);
filterServer.addEventListener("change", load);
refreshBtn.addEventListener("click", load);
clearBtn.addEventListener("click", () => {
  filterHashtag.value = "";
  filterName.value = "";
  filterComment.value = "";
  applyFilters();
});

load();
