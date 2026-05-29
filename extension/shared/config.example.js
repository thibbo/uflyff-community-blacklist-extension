// Copy this file to config.js and fill in your free Supabase project.
// The database runs on Supabase servers — no PC hosting required.
// Guide: docs/SETUP.md

export const CONFIG = {
  SUPABASE_URL: "https://YOUR_PROJECT.supabase.co",
  SUPABASE_ANON_KEY: "YOUR_ANON_KEY",
};

export const CATEGORIES = {
  scam: { label: "Scam", icon: "🎭" },
  toxicity: { label: "Toxicity", icon: "💢" },
  rmt: { label: "RMT", icon: "💰" },
  griefing: { label: "Griefing", icon: "⚔️" },
  vouch: { label: "Vouch", icon: "✅" },
};

export const SEVERITY = {
  none: { label: "", color: "", flag: "" },
  suspect: { label: "Suspect", color: "#f59e0b", flag: "🟡" },
  avoid: { label: "Avoid", color: "#f97316", flag: "🟠" },
  confirmed: { label: "Confirmed", color: "#ef4444", flag: "🔴" },
};
