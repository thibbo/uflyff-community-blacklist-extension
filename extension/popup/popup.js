const loginBtn = document.getElementById("login-btn");
const logoutBtn = document.getElementById("logout-btn");
const modBtn = document.getElementById("mod-btn");
const loggedOut = document.getElementById("logged-out");
const loggedIn = document.getElementById("logged-in");
const errorEl = document.getElementById("error");
const blacklistBtn = document.getElementById("blacklist-btn");
const blacklistBtn2 = document.getElementById("blacklist-btn2");
const rankingBtn = document.getElementById("ranking-btn");
const rankingBtn2 = document.getElementById("ranking-btn2");

const RANKING_URL = "https://universe.flyff.com/sniegu/ranking/characters";
const ext = globalThis.browser ?? globalThis.chrome;
const runtime = ext.runtime;
const storage = ext.storage?.local;

function showError(message) {
  errorEl.textContent = message;
  errorEl.hidden = false;
}

function clearError() {
  errorEl.hidden = true;
  errorEl.textContent = "";
}

function sendMessage(msg) {
  return new Promise((resolve, reject) => {
    if (!runtime?.id) {
      reject(new Error("Extension runtime unavailable. Reload the extension."));
      return;
    }
    try {
      runtime.sendMessage(msg, (response) => {
        const err = runtime.lastError ?? globalThis.chrome?.runtime?.lastError;
        if (err) {
          reject(new Error(err.message));
          return;
        }
        resolve(response ?? {});
      });
    } catch (e) {
      reject(e);
    }
  });
}

async function readStorage() {
  if (!storage) {
    throw new Error("Storage API unavailable. Reload the extension.");
  }
  const data = await storage.get(["session", "profile"]);
  return { session: data.session ?? null, profile: data.profile ?? null };
}

function showLoggedOut() {
  loggedOut.hidden = false;
  loggedIn.hidden = true;
}

function showLoggedIn(profile) {
  loggedOut.hidden = true;
  loggedIn.hidden = false;
  document.getElementById("username").textContent = profile?.username ?? "User";
  const avatar = document.getElementById("avatar");
  if (profile?.avatar) {
    avatar.hidden = false;
    avatar.src = profile.avatar;
  } else {
    avatar.hidden = true;
  }
}

function updateModeratorUI(profile) {
  const isMod = profile?.is_moderator === true;
  modBtn.hidden = !isMod;
  document.getElementById("mod-badge").hidden = !isMod;
  document.getElementById("limits-text").textContent = isMod
    ? "Moderator: unlimited votes"
    : "Limits: 1 vote/hour · 5 votes/day";
}

async function init() {
  clearError();
  showLoggedOut();

  try {
    let session = null;
    let profile = null;

    try {
      const remote = await sendMessage({ type: "GET_SESSION" });
      session = remote.session;
      profile = remote.profile;
    } catch {
      const local = await readStorage();
      session = local.session;
      profile = local.profile;
    }

    if (!session?.access_token) {
      showLoggedOut();
      return;
    }

    try {
      const refreshed = await sendMessage({ type: "REFRESH_PROFILE" });
      if (refreshed?.profile) {
        showLoggedIn(refreshed.profile);
        updateModeratorUI(refreshed.profile);
        return;
      }
    } catch {
      // Background unavailable or token invalid — use cached profile if any
    }

    if (profile) {
      showLoggedIn(profile);
      updateModeratorUI(profile);
    } else {
      showLoggedOut();
    }
  } catch (err) {
    showLoggedOut();
    showError(err.message ?? String(err));
  }
}

loginBtn.addEventListener("click", async () => {
  clearError();
  loginBtn.disabled = true;
  loginBtn.textContent = "Signing in...";

  try {
    const result = await sendMessage({ type: "LOGIN" });
    if (result?.error) throw new Error(result.error);
    if (!result?.profile) throw new Error("Sign-in failed.");
    showLoggedIn(result.profile);
    updateModeratorUI(result.profile);
  } catch (err) {
    showLoggedOut();
    showError(err.message ?? String(err));
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = "Sign in with Discord";
  }
});

logoutBtn.addEventListener("click", async () => {
  try {
    await sendMessage({ type: "LOGOUT" });
  } catch {
    if (storage) await storage.remove(["session", "profile"]);
  }
  showLoggedOut();
});

modBtn.addEventListener("click", () => {
  const tabs = globalThis.chrome?.tabs ?? globalThis.browser?.tabs;
  tabs.create({ url: runtime.getURL("moderator/moderator.html") });
});

function openBlacklist() {
  const tabs = ext.tabs;
  tabs.create({ url: runtime.getURL("blacklist/blacklist.html") });
}

function openCharacterRanking() {
  ext.tabs.create({ url: RANKING_URL });
}

blacklistBtn?.addEventListener("click", openBlacklist);
blacklistBtn2?.addEventListener("click", openBlacklist);
rankingBtn?.addEventListener("click", openCharacterRanking);
rankingBtn2?.addEventListener("click", openCharacterRanking);

init();
