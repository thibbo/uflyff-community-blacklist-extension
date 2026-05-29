/* global FlyffBL */

const ext = globalThis.browser ?? globalThis.chrome;
const rt = ext.runtime;
const storageLocal = ext.storage.local;

// Chrome/Opera: importScripts must run at service worker startup, not inside onMessage.
if (typeof FlyffBL === "undefined") {
  try {
    importScripts(rt.getURL("shared/config-bg.js"));
  } catch (e) {
    console.error("[FlyFF Community Blacklist] Failed to load config-bg.js at startup", e);
  }
}

function requireFlyffBL() {
  if (typeof FlyffBL === "undefined") {
    throw new Error(
      "Extension failed to load configuration. Check extension/shared/config-bg.js and reload the extension.",
    );
  }
}

function getApi() {
  requireFlyffBL();
  return FlyffBL.getBrowser();
}

rt.onMessage.addListener((message, _sender, sendResponse) => {
  handleMessage(message).then(sendResponse).catch((err) => sendResponse({ error: err.message }));
  return true;
});

async function handleMessage(message) {
  if (message.type !== "GET_SESSION") {
    requireFlyffBL();
  }
  switch (message.type) {
    case "LOGIN":
      return loginWithDiscord();
    case "LOGOUT":
      await FlyffBL.clearSession();
      await FlyffBL.clearProfile();
      return { success: true };
    case "GET_SESSION":
      return getStoredSession();
    case "REFRESH_PROFILE":
      return refreshProfile();
    case "ENSURE_PROFILE":
      return FlyffBL.apiFetch("ensure-profile", { method: "POST" });
    case "SUBMIT_VOTE":
      return FlyffBL.apiFetch("submit-vote", {
        method: "POST",
        body: JSON.stringify(message.payload),
      });
    case "GET_SCORES":
      return FlyffBL.apiFetchPublic(
        "get-scores?server_id=" + message.serverId + "&suffixes=" + message.suffixes.join(","),
      );
    case "MODERATOR_FETCH":
      return FlyffBL.apiFetch("moderator", { method: "GET" });
    case "MODERATOR_ACTION":
      return FlyffBL.apiFetch("moderator?action=" + message.action, {
        method: "POST",
        body: JSON.stringify(message.payload),
      });
    case "BLACKLIST_FETCH":
      return FlyffBL.apiFetchPublic(
        "list-blacklist?server_id=" +
          (message.serverId ?? "") +
          "&min_downvotes=" +
          (message.minDownvotes ?? 1) +
          "&limit=" +
          (message.limit ?? 200),
        { method: "GET" },
      );
    case "OPEN_BLACKLIST": {
      const url = rt.getURL("blacklist/blacklist.html");
      if (ext.tabs?.create) {
        await ext.tabs.create({ url });
      } else {
        throw new Error("Cannot open tab — missing tabs permission.");
      }
      return { success: true };
    }
    default:
      throw new Error("Unknown message type");
  }
}

async function getStoredSession() {
  const stored = await storageLocal.get(["session", "profile"]);
  return { session: stored.session ?? null, profile: stored.profile ?? null };
}

async function refreshProfile() {
  requireFlyffBL();
  const stored = await storageLocal.get(["session"]);
  if (!stored.session?.access_token) {
    return { profile: null, is_moderator: false };
  }

  try {
    const profileData = await FlyffBL.apiFetch("ensure-profile", { method: "POST" });
    const profile = {
      username: profileData.profile?.discord_username ?? "User",
      avatar: profileData.profile?.avatar_url,
      discord_id: profileData.profile?.discord_id,
      is_moderator: profileData.is_moderator ?? profileData.profile?.is_moderator ?? false,
    };
    await storageLocal.set({ profile });
    return { profile, is_moderator: profile.is_moderator };
  } catch (err) {
    if ((err?.message ?? "").includes("session expired") || (err?.message ?? "").includes("Not signed in")) {
      await FlyffBL.clearSession();
      await FlyffBL.clearProfile();
      return { profile: null, is_moderator: false };
    }
    throw err;
  }
}

async function loginWithDiscord() {
  await FlyffBL.validateSupabaseConfig();
  const redirectUrl = FlyffBL.getOAuthRedirectUrl();
  const { url, verifier } = await FlyffBL.buildDiscordAuthorizeUrl(redirectUrl);

  const responseUrl = await FlyffBL.launchWebAuthFlow(url, redirectUrl);
  const code = FlyffBL.parseOAuthCode(responseUrl);
  const session = await FlyffBL.exchangeCodeForSession(code, verifier);

  await FlyffBL.setSession(session);

  const profileData = await FlyffBL.apiFetch("ensure-profile", { method: "POST" });
  return refreshProfileFromData(profileData);
}

async function refreshProfileFromData(profileData) {
  const profile = {
    username: profileData.profile?.discord_username ?? "User",
    avatar: profileData.profile?.avatar_url,
    discord_id: profileData.profile?.discord_id,
    is_moderator: profileData.is_moderator ?? profileData.profile?.is_moderator ?? false,
  };
  await storageLocal.set({ profile });
  return { success: true, profile };
}
