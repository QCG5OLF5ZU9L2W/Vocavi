// SPDX-License-Identifier: AGPL-3.0-or-later
// Vocavi – https://github.com/QCG5OLF5ZU9L2W/Vocavi
"use strict";

const DEFAULTS = { serverUrl: "", token: "", interceptLinks: true };
const REQUEST_TIMEOUT_MS = 10000;
const msg = (key, subs) => browser.i18n.getMessage(key, subs);

// ---------- context menu ----------

function setupMenus() {
  browser.menus.removeAll().then(() => {
    browser.menus.create({
      id: "dial-selection",
      title: msg("menuDialSelection"),
      contexts: ["selection"]
    });
  });
}
browser.runtime.onInstalled.addListener((details) => {
  setupMenus();
  if (details.reason === "install") browser.runtime.openOptionsPage();
});
browser.runtime.onStartup.addListener(setupMenus);

browser.menus.onClicked.addListener((info) => {
  if (info.menuItemId === "dial-selection") dial(info.selectionText || "");
});

// ---------- messages from content script, popup and options ----------

browser.runtime.onMessage.addListener((message) => {
  if (!message || typeof message !== "object") return undefined;
  if (message.type === "dial") return dial(String(message.number || ""));
  if (message.type === "test") return testConnection(message.serverUrl, message.token);
  return undefined;
});

// ---------- core ----------

function cleanInput(raw) {
  let s = String(raw).trim().slice(0, 100);
  s = s.replace(/^(tel|callto|sip):/i, "");
  s = s.split(/[;?@]/)[0]; // drop URI parameters / SIP domain
  try { s = decodeURIComponent(s); } catch (_) { /* keep as is */ }
  return s.trim();
}

function hasEnoughDigits(s) {
  return (s.match(/\d/g) || []).length >= 2;
}

async function callServer(serverUrl, token, payload) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response;
  try {
    response = await fetch(serverUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Vocavi-Token": token },
      body: JSON.stringify(payload),
      credentials: "omit",
      cache: "no-store",
      signal: controller.signal
    });
  } catch (e) {
    throw new Error(e.name === "AbortError" ? msg("errTimeout") : msg("errNetwork"));
  } finally {
    clearTimeout(timer);
  }

  let data = null;
  try { data = await response.json(); } catch (_) { /* not JSON */ }

  if (response.status === 401 || response.status === 403) throw new Error(msg("errUnauthorized"));
  if (!response.ok || !data || data.ok !== true) {
    const detail = (data && data.message) ? String(data.message) : `HTTP ${response.status}`;
    throw new Error(msg("errServer", [detail]));
  }
  return data;
}

async function dial(raw) {
  const number = cleanInput(raw);
  if (!hasEnoughDigits(number)) {
    notify(msg("errNoNumber"));
    return { ok: false, message: msg("errNoNumber") };
  }

  const { serverUrl, token } = await browser.storage.local.get(DEFAULTS);
  if (!serverUrl || !token) {
    notify(msg("errNotConfigured"));
    browser.runtime.openOptionsPage();
    return { ok: false, message: msg("errNotConfigured") };
  }

  try {
    const data = await callServer(serverUrl, token, { action: "dial", number });
    const text = msg("notifyRinging", [String(data.number || number), String(data.extension || "?")]);
    notify(text);
    return { ok: true, message: text };
  } catch (e) {
    notify(e.message);
    return { ok: false, message: e.message };
  }
}

async function testConnection(serverUrl, token) {
  try {
    const data = await callServer(String(serverUrl || ""), String(token || ""), { action: "test" });
    return { ok: true, message: msg("optTestOk", [String(data.extension || "?")]) };
  } catch (e) {
    return { ok: false, message: e.message };
  }
}

function notify(text) {
  browser.notifications.create({
    type: "basic",
    iconUrl: browser.runtime.getURL("icons/icon.svg"),
    title: msg("notifyTitle"),
    message: text
  });
}
