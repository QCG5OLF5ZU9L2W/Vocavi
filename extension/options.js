// SPDX-License-Identifier: AGPL-3.0-or-later
// Vocavi – https://github.com/QCG5OLF5ZU9L2W/Vocavi
"use strict";

const msg = (key, subs) => browser.i18n.getMessage(key, subs);
const form = document.getElementById("options-form");
const serverUrl = document.getElementById("serverUrl");
const token = document.getElementById("token");
const interceptLinks = document.getElementById("interceptLinks");
const status = document.getElementById("status");

function show(text, ok) {
  status.className = ok ? "ok" : "error";
  status.textContent = text;
}

function originPattern(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return `${u.protocol}//${u.hostname}/*`;
  } catch (_) {
    return null;
  }
}

// Make sure the add-on may contact the configured server (the user can revoke
// host permissions in about:addons). Must run inside a user gesture.
async function ensurePermission(url) {
  const pattern = originPattern(url);
  if (!pattern) { show(msg("optInvalidUrl"), false); return false; }
  const granted = await browser.permissions.request({ origins: [pattern] });
  if (!granted) show(msg("optPermissionDenied"), false);
  return granted;
}

browser.storage.local.get({ serverUrl: "", token: "", interceptLinks: true }).then((s) => {
  serverUrl.value = s.serverUrl;
  token.value = s.token;
  interceptLinks.checked = s.interceptLinks;
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const url = serverUrl.value.trim();
  if (!(await ensurePermission(url))) return;
  await browser.storage.local.set({
    serverUrl: url,
    token: token.value.trim(),
    interceptLinks: interceptLinks.checked
  });
  show(msg("optSaved"), true);
});

document.getElementById("test").addEventListener("click", async () => {
  const url = serverUrl.value.trim();
  if (!(await ensurePermission(url))) return;
  show("…", true);
  const result = await browser.runtime.sendMessage({ type: "test", serverUrl: url, token: token.value.trim() });
  show(result.message, result.ok);
});
