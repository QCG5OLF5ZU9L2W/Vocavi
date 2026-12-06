// SPDX-License-Identifier: AGPL-3.0-or-later
// Vocavi – https://github.com/QCG5OLF5ZU9L2W/Vocavi
"use strict";

// Intercepts clicks on tel:, callto: and sip: links and hands the number to the
// background script, which asks the user's own PBX to place the call.
// Nothing is read from the page except the href of the link the user clicked.

(() => {
  let enabled = true;

  browser.storage.local.get({ interceptLinks: true }).then((s) => { enabled = s.interceptLinks; });
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.interceptLinks) enabled = changes.interceptLinks.newValue;
  });

  const PHONE_LINK = /^\s*(tel|callto|sip):/i;

  document.addEventListener("click", (event) => {
    if (!enabled || event.button !== 0 || event.defaultPrevented) return;
    const target = event.target;
    const link = target && target.closest ? target.closest("a[href]") : null;
    if (!link) return;
    const href = link.getAttribute("href") || "";
    if (!PHONE_LINK.test(href)) return;

    event.preventDefault();
    event.stopPropagation();
    browser.runtime.sendMessage({ type: "dial", number: href }).catch(() => {});
  }, true);
})();
