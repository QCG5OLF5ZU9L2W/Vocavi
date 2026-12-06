// SPDX-License-Identifier: AGPL-3.0-or-later
// Vocavi – https://github.com/QCG5OLF5ZU9L2W/Vocavi
"use strict";

const DEFAULTS = {
  mode: "pbx",            // "pbx" | "snom" | "yealink"
  serverUrl: "",          // pbx: URL of vocavi.php
  token: "",              // pbx: personal token
  phoneHost: "",          // snom/yealink: IP or URL of the phone
  phoneUser: "admin",
  phonePass: "",
  countryCode: "49",      // snom/yealink: own country code for +49… -> 0…
  outboundPrefix: "",     // snom/yealink: trunk access code, usually empty
  interceptLinks: true
};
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
  if (message.type === "test") return testConnection({ ...DEFAULTS, ...(message.settings || {}) });
  return undefined;
});

// ---------- helpers ----------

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

/**
 * Same rules as normalize_number() in server/vocavi.php:
 * "+49 (0)30 123 45-67" -> "0301234567", "+43 1 234" -> "00431234", "0049 30 1" -> "0301".
 */
function normalizeNumber(raw, countryCode, outboundPrefix) {
  const cc = String(countryCode || "").replace(/\D/g, "");
  let s = cleanInput(raw).replace(/\(\s*0\s*\)/g, "");
  const plus = /^\D*\+/.test(s);
  let digits = s.replace(/\D/g, "");
  if (!digits || digits.length > 20) return null;

  if (plus) {
    digits = (cc && digits.startsWith(cc)) ? "0" + digits.slice(cc.length) : "00" + digits;
  } else if (cc && digits.startsWith("00" + cc)) {
    digits = "0" + digits.slice(2 + cc.length);
  }
  if (!/^[0-9]{2,20}$/.test(digits)) return null;
  return String(outboundPrefix || "").replace(/[^0-9*#]/g, "") + digits;
}

function phoneBaseUrl(host) {
  let h = String(host || "").trim();
  if (!h) return null;
  if (!/^https?:\/\//i.test(h)) h = "http://" + h;
  try {
    const u = new URL(h);
    return `${u.protocol}//${u.host}`;
  } catch (_) {
    return null;
  }
}

function basicAuth(user, pass) {
  const bytes = new TextEncoder().encode(`${user}:${pass}`);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return "Basic " + btoa(bin);
}

async function timedFetch(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, credentials: "omit", cache: "no-store", signal: controller.signal });
  } catch (e) {
    const err = new Error(e.name === "AbortError" ? "timeout" : "network");
    err.kind = err.message;
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// ---------- PBX mode (vocavi.php) ----------

async function callServer(serverUrl, token, payload) {
  let response;
  try {
    response = await timedFetch(serverUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Vocavi-Token": token },
      body: JSON.stringify(payload)
    });
  } catch (e) {
    throw new Error(e.kind === "timeout" ? msg("errTimeout") : msg("errNetwork"));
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

// ---------- direct mode (Snom / Yealink HTTP API) ----------

function phoneDialUrl(mode, base, number) {
  const n = encodeURIComponent(number);
  if (mode === "snom") return `${base}/command.htm?number=${n}`;
  if (mode === "yealink") return `${base}/servlet?key=number=${n}`;
  return null;
}

async function callPhone(settings, url) {
  const headers = {};
  if (settings.phoneUser || settings.phonePass) headers.Authorization = basicAuth(settings.phoneUser, settings.phonePass);
  let response;
  try {
    response = await timedFetch(url, { method: "GET", headers });
  } catch (e) {
    throw new Error(e.kind === "timeout" ? msg("errTimeout") : msg("errPhoneNetwork"));
  }
  if (response.status === 401 || response.status === 403) throw new Error(msg("errPhoneAuth"));
  if (!response.ok) throw new Error(msg("errPhone", [`HTTP ${response.status}`]));
  return response;
}

// ---------- core ----------

function isConfigured(s) {
  return s.mode === "pbx" ? Boolean(s.serverUrl && s.token) : Boolean(phoneBaseUrl(s.phoneHost));
}

async function dial(raw) {
  if (!hasEnoughDigits(cleanInput(raw))) {
    notify(msg("errNoNumber"));
    return { ok: false, message: msg("errNoNumber") };
  }

  const settings = await browser.storage.local.get(DEFAULTS);
  if (!isConfigured(settings)) {
    notify(msg("errNotConfigured"));
    browser.runtime.openOptionsPage();
    return { ok: false, message: msg("errNotConfigured") };
  }

  try {
    let text;
    if (settings.mode === "pbx") {
      const data = await callServer(settings.serverUrl, settings.token, { action: "dial", number: cleanInput(raw) });
      text = msg("notifyRinging", [String(data.number || ""), String(data.extension || "?")]);
    } else {
      const number = normalizeNumber(raw, settings.countryCode, settings.outboundPrefix);
      if (!number) throw new Error(msg("errNoNumber"));
      await callPhone(settings, phoneDialUrl(settings.mode, phoneBaseUrl(settings.phoneHost), number));
      text = msg("notifyPhoneDialing", [number]);
    }
    notify(text);
    return { ok: true, message: text };
  } catch (e) {
    notify(e.message);
    return { ok: false, message: e.message };
  }
}

async function testConnection(s) {
  try {
    if (s.mode === "pbx") {
      const data = await callServer(String(s.serverUrl || ""), String(s.token || ""), { action: "test" });
      return { ok: true, message: msg("optTestOk", [String(data.extension || "?")]) };
    }
    const base = phoneBaseUrl(s.phoneHost);
    if (!base) return { ok: false, message: msg("optInvalidUrl") };
    await callPhone(s, `${base}/`);
    return { ok: true, message: msg("optTestPhoneOk") };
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
