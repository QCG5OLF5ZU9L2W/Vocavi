# Texte für addons.mozilla.org

## Name (max. 50 Zeichen)
Vocavi – Click-to-Call for FreePBX & Asterisk

Slogan: *Veni, vidi, vocavi.* – I came, I saw, I called.

## Zusammenfassung / Summary (max. 250 Zeichen)

**EN:** Call phone numbers from any web page with your desk phone. Your FreePBX/Asterisk PBX rings your extension first, then connects you to the number. Requires a small PHP script on your PBX.

**DE:** Telefonnummern auf Webseiten mit dem Tischtelefon anrufen. Die FreePBX/Asterisk-Anlage lässt zuerst Ihre Nebenstelle klingeln und verbindet dann. Benötigt ein kleines PHP-Skript auf der Telefonanlage.

## Beschreibung / Description

**EN:**

Veni, vidi, vocavi – I came, I saw, I called.

Vocavi is click-to-call for FreePBX and Asterisk, for people who use a real desk phone (Snom, Yealink, Grandstream, …) or any SIP endpoint on their PBX.

How to call:
• Select a phone number → right-click → "Call … with Vocavi"
• Click a tel:, callto: or sip: link (can be switched off)
• Type a number into the toolbar popup

What happens: the add-on sends the number to a small PHP script on your own PBX. The PBX rings your extension; when you pick up, it dials the number through your normal outbound route. Your phone shows the number being called.

Numbers like "+49 (0)30 123 45-67", "0049 30 …" or "tel:+4930…" are normalised automatically (country code configurable). Blocked number patterns (e.g. premium rate) can be defined on the server.

Requirements:
• FreePBX 16/17 or Asterisk with AMI
• The server script vocavi.php (AGPL-3.0) installed on the PBX: https://github.com/QCG5OLF5ZU9L2W/Vocavi
• A personal token from your PBX administrator

Privacy: the numbers you choose to call are sent only to the server URL you configure (your own PBX). Nothing is sent to the developer or any third party. No tracking, no analytics.

**DE:**

Veni, vidi, vocavi – ich kam, sah und rief an.

Vocavi ist Click-to-Call für FreePBX und Asterisk, für alle, die ein echtes Tischtelefon (Snom, Yealink, Grandstream, …) oder ein anderes SIP-Endgerät an der Telefonanlage nutzen.

So wird gewählt:
• Telefonnummer markieren → Rechtsklick → „… mit Vocavi anrufen“
• Auf einen tel:-, callto:- oder sip:-Link klicken (abschaltbar)
• Nummer im Toolbar-Popup eintippen

Was passiert: Das Add-on schickt die Nummer an ein kleines PHP-Skript auf Ihrer eigenen Telefonanlage. Die Anlage lässt Ihre Nebenstelle klingeln. Sobald Sie abheben, wählt sie die Nummer über die normale ausgehende Route. Ihr Telefon zeigt dabei die gewählte Nummer an.

Schreibweisen wie „+49 (0)30 123 45-67“, „0049 30 …“ oder „tel:+4930…“ werden automatisch umgewandelt (Ländervorwahl einstellbar). Gesperrte Rufnummernbereiche (z. B. 0900) lassen sich auf dem Server festlegen.

Voraussetzungen:
• FreePBX 16/17 oder Asterisk mit AMI
• Das Server-Skript vocavi.php (AGPL-3.0) auf der Telefonanlage: https://github.com/QCG5OLF5ZU9L2W/Vocavi
• Ein persönliches Token vom Administrator der Telefonanlage

Datenschutz: Die angerufenen Nummern gehen ausschließlich an die von Ihnen eingetragene Server-URL (Ihre eigene Telefonanlage). Es werden keine Daten an den Entwickler oder Dritte übertragen, kein Tracking, keine Statistik.

## Kategorie
Social & Communication (zusätzlich ggf. „Other“)

## Tags
click to call, freepbx, asterisk, voip, sip, telephony, snom, yealink

## Lizenz
GNU Affero General Public License v3.0 (auf AMO: „GNU Affero General Public License v3.0“ auswählen)

## Homepage / Support
https://github.com/QCG5OLF5ZU9L2W/Vocavi

> Wichtig: Nutzer brauchen das Server-Skript aus `server/`. Das Repo muss deshalb öffentlich sein.

---

## Hinweise für den Reviewer (Feld „Notes to Reviewer“)

```
This add-on is a click-to-call client for self-hosted FreePBX/Asterisk phone
systems. It contacts ONLY the server URL that the user enters in the options
page (the user's own PBX); there is no developer-operated backend.

Permissions:
- <all_urls> host permission / content script: the content script intercepts
  clicks on tel:/callto:/sip: links on any page (only the href of the clicked
  link is read; the feature can be disabled in the options). The host
  permission is also needed to send the request to the user-configured PBX
  URL, which can be any host. The options page additionally requests the
  specific origin via permissions.request().
- menus: "Call <selection> with Vocavi" context-menu entry.
- notifications: shows success/error after a call request.
- storage: stores server URL, token and the link-interception setting
  (storage.local, never synced).

Data collection: the selected/clicked phone number is transmitted to the
user's own PBX to place the call, declared as personallyIdentifyingInfo.

content_security_policy: the default MV3 policy is kept except for
"upgrade-insecure-requests". Many self-hosted PBXs in local networks only
serve plain HTTP, and the upgrade silently breaks the request to the
user-configured server. script-src stays 'self'.

No remote code, no minified or bundled code, no third-party libraries.

Testing without a PBX: the server script is included in the public repository
(server/vocavi.php, https://github.com/QCG5OLF5ZU9L2W/Vocavi). Without a server, the options page "Test connection"
button shows a network error, and selecting a number + right-click shows the
"Please enter the server URL" notification.
```
