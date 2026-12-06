// SPDX-License-Identifier: AGPL-3.0-or-later
// Vocavi – https://github.com/QCG5OLF5ZU9L2W/Vocavi
"use strict";

// Fills in translated text for elements marked with data-i18n attributes.
for (const el of document.querySelectorAll("[data-i18n]")) {
  el.textContent = browser.i18n.getMessage(el.dataset.i18n);
}
for (const el of document.querySelectorAll("[data-i18n-placeholder]")) {
  el.placeholder = browser.i18n.getMessage(el.dataset.i18nPlaceholder);
}
document.documentElement.lang = browser.i18n.getUILanguage();
