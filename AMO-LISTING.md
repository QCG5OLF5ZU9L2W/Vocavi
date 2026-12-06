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

Vocavi is click-to-call for desk phones. Two ways to dial:
• Via your FreePBX/Asterisk PBX: your extension rings first, then you are connected (needs a small PHP script on the PBX).
• Directly on a Snom or Yealink phone: the phone dials immediately through its built-in HTTP interface – no server needed.

How to call:
• Select a phone number → right-click → "Call … with Vocavi"
• Click a tel:, callto: or sip: link (can be switched off)
• Type a number into the toolbar popup

PBX mode: the add-on sends the number to a small PHP script on your own PBX. The PBX rings your extension; when you pick up, it dials the number through your normal outbound route. Your phone shows the number being called.

Numbers like "+49 (0)30 123 45-67", "0049 30 …" or "tel:+4930…" are normalised automatically (country code configurable). Blocked number patterns (e.g. premium rate) can be defined on the server.

Direct mode: the add-on calls the phone's own web interface (Snom: command.htm, Yealink: Action URI) with the credentials you enter; the number is normalised in the add-on.

Requirements (PBX mode):
• FreePBX 16/17 or Asterisk with AMI
• The server script vocavi.php (AGPL-3.0) installed on the PBX: https://github.com/QCG5OLF5ZU9L2W/Vocavi
• A personal token from your PBX administrator

Privacy: the numbers you choose to call are sent only to the server URL you configure (your own PBX). Nothing is sent to the developer or any third party. No tracking, no analytics.

**DE:**

Veni, vidi, vocavi – ich kam, sah und rief an.

Vocavi ist Click-to-Call für Tischtelefone, mit zwei Wegen zum Wählen:
• Über die FreePBX/Asterisk-Telefonanlage: Erst klingelt Ihre Nebenstelle, dann wird verbunden (benötigt ein kleines PHP-Skript auf der Anlage).
• Direkt am Snom- oder Yealink-Telefon: Das Telefon wählt sofort über seine eingebaute Web-Schnittstelle, ganz ohne Server.

So wird gewählt:
• Telefonnummer markieren → Rechtsklick → „… mit Vocavi anrufen“
• Auf einen tel:-, callto:- oder sip:-Link klicken (abschaltbar)
• Nummer im Toolbar-Popup eintippen

Modus Telefonanlage: Das Add-on schickt die Nummer an ein kleines PHP-Skript auf Ihrer eigenen Telefonanlage. Die Anlage lässt Ihre Nebenstelle klingeln. Sobald Sie abheben, wählt sie die Nummer über die normale ausgehende Route. Ihr Telefon zeigt dabei die gewählte Nummer an.

Schreibweisen wie „+49 (0)30 123 45-67“, „0049 30 …“ oder „tel:+4930…“ werden automatisch umgewandelt (Ländervorwahl einstellbar). Gesperrte Rufnummernbereiche (z. B. 0900) lassen sich auf dem Server festlegen.

Direktmodus: Das Add-on ruft mit den eingetragenen Zugangsdaten die Web-Schnittstelle des Telefons auf (Snom: command.htm, Yealink: Action URI). Die Nummer wird im Add-on umgewandelt.

Voraussetzungen (Modus Telefonanlage):
• FreePBX 16/17 oder Asterisk mit AMI
• Das Server-Skript vocavi.php (AGPL-3.0) auf der Telefonanlage: https://github.com/QCG5OLF5ZU9L2W/Vocavi
• Ein persönliches Token vom Administrator der Telefonanlage

Datenschutz: Die angerufenen Nummern gehen ausschließlich an die von Ihnen eingetragene Server-URL (Ihre eigene Telefonanlage). Es werden keine Daten an den Entwickler oder Dritte übertragen, kein Tracking, keine Statistik.

## Kategorie
Social & Communication (zusätzlich ggf. „Other“)

## Tags
click to call, freepbx, asterisk, voip, sip, telephony, snom, yealink, desk phone

## Lizenz
GNU Affero General Public License v3.0 (auf AMO: „GNU Affero General Public License v3.0“ auswählen)

## Homepage / Support
https://github.com/QCG5OLF5ZU9L2W/Vocavi

> Wichtig: Nutzer brauchen das Server-Skript aus `server/`. Das Repo muss deshalb öffentlich sein.

---

## Hinweise für den Reviewer (Feld „Notes to Reviewer“)

```
This add-on is a click-to-call client for self-hosted FreePBX/Asterisk phone
systems and for Snom/Yealink desk phones. It contacts ONLY the server URL or
phone IP address that the user enters in the options page (the user's own PBX
or desk phone); there is no developer-operated backend. In direct mode the
phone's web-interface credentials are stored in storage.local and sent as HTTP
Basic auth to that phone only.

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
