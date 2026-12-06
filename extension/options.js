// SPDX-License-Identifier: AGPL-3.0-or-later
// Vocavi – https://github.com/QCG5OLF5ZU9L2W/Vocavi
"use strict";

const msg = (key, subs) => browser.i18n.getMessage(key, subs);
const DEFAULTS = {
  mode: "pbx", serverUrl: "", token: "",
  phoneHost: "", phoneUser: "admin", phonePass: "", countryCode: "49", outboundPrefix: "",
  interceptLinks: true
};
const TEXT_FIELDS = ["serverUrl", "token", "phoneHost", "phoneUser", "phonePass", "countryCode", "outboundPrefix"];

const form = document.getElementById("options-form");
const status = document.getElementById("status");
const $ = (id) => document.getElementById(id);

function show(text, ok) {
  status.className = ok ? "ok" : "error";
  status.textContent = text;
}

function currentMode() {
  const checked = form.querySelector('input[name="mode"]:checked');
  return checked ? checked.value : "pbx";
}

function updateVisibility() {
  const mode = currentMode();
  $("pbx-fields").hidden = mode !== "pbx";
  $("phone-fields").hidden = mode === "pbx";
  $("hint-snom").hidden = mode !== "snom";
  $("hint-yealink").hidden = mode !== "yealink";
}

function readForm() {
  const s = { mode: currentMode(), interceptLinks: $("interceptLinks").checked };
  for (const f of TEXT_FIELDS) s[f] = $(f).value.trim();
  return s;
}

// URL of the device the add-on will talk to in the selected mode
function targetUrl(s) {
  if (s.mode === "pbx") return s.serverUrl;
  const h = s.phoneHost;
  if (!h) return "";
  return /^https?:\/\//i.test(h) ? h : `http://${h}`;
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

// Make sure the add-on may contact the configured server or phone (the user can
// revoke host permissions in about:addons). Must run inside a user gesture.
async function ensurePermission(url) {
  const pattern = originPattern(url);
  if (!pattern) { show(msg("optInvalidUrl"), false); return false; }
  const granted = await browser.permissions.request({ origins: [pattern] });
  if (!granted) show(msg("optPermissionDenied"), false);
  return granted;
}

browser.storage.local.get(DEFAULTS).then((s) => {
  for (const f of TEXT_FIELDS) $(f).value = s[f];
  $("interceptLinks").checked = s.interceptLinks;
  const radio = form.querySelector(`input[name="mode"][value="${s.mode}"]`) || form.querySelector('input[name="mode"]');
  radio.checked = true;
  updateVisibility();
});

form.addEventListener("change", (event) => {
  if (event.target.name === "mode") { updateVisibility(); show("", true); }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const s = readForm();
  if (!(await ensurePermission(targetUrl(s)))) return;
  await browser.storage.local.set(s);
  show(msg("optSaved"), true);
});

$("test").addEventListener("click", async () => {
  const s = readForm();
  if (!(await ensurePermission(targetUrl(s)))) return;
  show("…", true);
  const result = await browser.runtime.sendMessage({ type: "test", settings: s });
  show(result.message, result.ok);
});
