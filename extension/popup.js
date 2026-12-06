// SPDX-License-Identifier: AGPL-3.0-or-later
// Vocavi – https://github.com/QCG5OLF5ZU9L2W/Vocavi
"use strict";

const form = document.getElementById("dial-form");
const input = document.getElementById("number");
const button = document.getElementById("call");
const status = document.getElementById("status");

input.focus();

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  button.disabled = true;
  status.className = "";
  status.textContent = browser.i18n.getMessage("popupCalling");
  const result = await browser.runtime.sendMessage({ type: "dial", number: input.value });
  status.className = result && result.ok ? "ok" : "error";
  status.textContent = result ? result.message : "";
  button.disabled = false;
});

document.getElementById("open-options").addEventListener("click", (event) => {
  event.preventDefault();
  browser.runtime.openOptionsPage();
  window.close();
});
