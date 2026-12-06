# Vocavi – Click-to-Call für FreePBX & Asterisk

*Veni, vidi, vocavi.* – Ich kam, sah und rief an.

Firefox-Add-on und Server-Skript, mit dem man Telefonnummern auf Webseiten über die eigene Telefonanlage anruft:

1. Nummer markieren → Rechtsklick → **„… mit Vocavi anrufen“**, auf einen `tel:`-Link klicken oder die Nummer im Toolbar-Popup eintippen
2. Die Telefonanlage lässt das eigene Tischtelefon klingeln (z. B. Snom D895)
3. Abheben → die Anlage wählt die Zielnummer über die normale ausgehende Route

```
Modus „Telefonanlage“:  Firefox ──HTTP(S) + Token──▶ vocavi.php (FreePBX) ──AMI Originate──▶ Asterisk
Modus „Snom/Yealink“:   Firefox ──HTTP(S) + Login──▶ Web-Schnittstelle des Telefons ──▶ Telefon wählt sofort
```

| Modus | Server-Skript nötig | Ablauf |
|---|---|---|
| Telefonanlage (FreePBX/Asterisk) | ja | Ihr Telefon klingelt, Abheben, dann wird verbunden. Ein Token pro Nebenstelle. |
| Direkt am Snom | nein | Das Telefon wählt sofort über Lautsprecher/Headset. Login = Web-Oberfläche des Telefons. |
| Direkt am Yealink | nein | Wie Snom. Einmalig die PC-IP in der „Action URI Allow IP List“ des Telefons erlauben. |

## Inhalt

| Ordner | Zweck |
|---|---|
| `extension/` | Firefox-Add-on (Manifest V3, Deutsch/Englisch) |
| `server/` | `vocavi.php`, `config.example.php`, `.htaccess` |
| `install.sh` | Installer für die FreePBX (`curl … \| sudo bash`) |
| `AMO-LISTING.md` | Texte und Reviewer-Hinweise für addons.mozilla.org |
| `PRIVACY.md` | Datenschutzerklärung für die AMO-Seite |

---

## 1. Server einrichten (FreePBX 16/17)

Ein Webserver muss nicht eingerichtet werden: FreePBX bringt Apache mit PHP mit, und Vocavi liegt einfach als Ordner neben der Admin-Oberfläche (`/var/www/html/vocavi`).

### Schnellinstallation

```bash
curl -fsSL https://raw.githubusercontent.com/QCG5OLF5ZU9L2W/Vocavi/main/install.sh | sudo bash
```

Das Skript
- lädt die Server-Dateien von GitHub nach `/var/www/html/vocavi`,
- legt **für jede Nebenstelle der FreePBX ein eigenes Token** an,
- testet sich selbst und zeigt Server-URL und Tokens an,
- speichert die Token-Liste zusätzlich in `/root/vocavi-tokens-<datum>.csv` (nur für root lesbar).

Weitere Aufrufe:

```bash
# Update: vocavi.php wird erneuert, config.php und Tokens bleiben erhalten
curl -fsSL https://raw.githubusercontent.com/QCG5OLF5ZU9L2W/Vocavi/main/install.sh | sudo bash

# nur neue Nebenstellen nachtragen
curl -fsSL https://raw.githubusercontent.com/QCG5OLF5ZU9L2W/Vocavi/main/install.sh | sudo bash -s -- --add-user

# nur eine bestimmte Nebenstelle
curl -fsSL https://raw.githubusercontent.com/QCG5OLF5ZU9L2W/Vocavi/main/install.sh | sudo bash -s -- --add-user --ext 201

# entfernen (config.php wird nach /root gesichert)
curl -fsSL https://raw.githubusercontent.com/QCG5OLF5ZU9L2W/Vocavi/main/install.sh | sudo bash -s -- --uninstall
```

Weitere Optionen: `--webroot DIR`, `--dir NAME`, `--ref TAG` (bestimmte Version), `--no-user`.
Wer Skripte nicht ungesehen ausführen möchte: `install.sh` erst herunterladen, lesen, dann mit `sudo bash install.sh` starten.

### Manuelle Installation

```bash
# als root auf der FreePBX
mkdir -p /var/www/html/vocavi
cp vocavi.php config.example.php .htaccess /var/www/html/vocavi/
cd /var/www/html/vocavi
cp config.example.php config.php
chown -R asterisk:asterisk /var/www/html/vocavi
chmod 640 config.php
```

In `config.php`:

- Pro Benutzer ein Token anlegen (`openssl rand -hex 24`) und die Nebenstelle zuordnen. **Das Token legt fest, welches Telefon klingelt.** Jeder Benutzer bekommt nur sein eigenes Token.
- `channel`: `PJSIP/{ext}` lässt direkt das Telefon klingeln (empfohlen). `Local/{ext}@from-internal` geht über die FreePBX-Logik (Follow-Me usw.). Achtung: Dann kann die Mailbox abheben und anschließend rauswählen.
- Nummern-Normalisierung ist für Deutschland vorbelegt (`+49 (0)30 123` → `030123`, `+43 1 …` → `00431…`).
- `blocked_patterns` sperrt z. B. 0900-Nummern.

Unter FreePBX braucht das Skript **keine AMI-Zugangsdaten**, es nutzt die AMI-Verbindung von FreePBX (`/etc/freepbx.conf`). Für reines Asterisk ohne FreePBX trägt man unter `ami` eigene Zugangsdaten ein.

**Test auf der Kommandozeile:**

```bash
curl -k -X POST https://<pbx>/vocavi/vocavi.php \
  -H "X-Vocavi-Token: <token>" -d '{"action":"test"}'
# → {"ok":true,"extension":"201"}

curl -k -X POST https://<pbx>/vocavi/vocavi.php \
  -H "X-Vocavi-Token: <token>" -d '{"action":"dial","number":"+49 30 1234567"}'
# → Telefon 201 klingelt
```

Jeder Anruf wird ins Syslog geschrieben (`journalctl -t vocavi`).

### Webserver: was zu prüfen ist

- **HTTPS:** Funktioniert `https://<pbx>/admin`, funktioniert auch `https://<pbx>/vocavi/vocavi.php`. Zertifikat ggf. unter *Admin → Certificate Management* einrichten.
- **Anderer Admin-Port** (z. B. 81 oder 8443 über das Sysadmin-Modul): derselbe Port gilt für Vocavi.
- **FreePBX-Firewall:** Der PC muss die Weboberfläche erreichen dürfen (Zone „Trusted“ oder „Local“).
- **Nur aus dem eigenen Netz erlauben:** in `/var/www/html/vocavi/.htaccess` ergänzen
  ```apache
  <Files "vocavi.php">
      Require ip 192.168.0.0/16 10.0.0.0/8
  </Files>
  ```

### Sicherheit

- Nur über **HTTPS** nutzen. Das Token wird im Klartext im Header übertragen.
- Den Ordner möglichst nur aus dem LAN/VPN erreichbar machen (FreePBX-Firewall oder Apache `Require ip 192.168.0.0/16`).
- Ein selbstsigniertes Zertifikat der FreePBX muss Firefox vertrauen. Am einfachsten öffnet man die Skript-URL einmal im Browser und akzeptiert das Zertifikat, oder man nutzt ein Let's-Encrypt-Zertifikat (FreePBX Certificate Manager).

### Optional: Auto-Answer am Snom

Standardmäßig klingelt das Telefon und man hebt ab. Soll das Snom sofort im Freisprech-/Headset-Modus abnehmen, kann man in `config.php` unter `variables` einen Call-Info-Header setzen. Das ist **ungetestet**, weil es von der Asterisk-Version abhängt. Wenn es nicht greift, braucht es einen Pre-Dial-Handler im Dialplan:

```php
'variables' => ['PJSIP_HEADER(add,Call-Info)' => 'answer-after=0'],
```

---

## 1b. Ohne Server: direkt am Snom- oder Yealink-Telefon

Kein Server-Skript nötig. In den Add-on-Einstellungen „Direkt am Snom-Telefon“ bzw. „Direkt am Yealink-Telefon“ wählen und eintragen:

- **IP-Adresse des Telefons**, z. B. `192.168.1.50`
- **Benutzername und Passwort** der Weboberfläche des Telefons
- **Eigene Ländervorwahl** (Standard `49`) und ggf. **Amtsholung**: Die Nummern werden im Add-on umgewandelt (`+49 (0)30 123` → `030123`), weil hier kein Server das übernimmt.

Das Add-on ruft dabei auf:

| Telefon | Aufruf |
|---|---|
| Snom (z. B. D895) | `http://<telefon>/command.htm?number=<nummer>` |
| Yealink | `http://<telefon>/servlet?key=number=<nummer>` |

**Snom:** In der Weboberfläche sollte die HTTP-Anmeldung aktiv sein (Benutzer/Passwort gesetzt). Zum Testen geht der Aufruf oben auch direkt im Browser.

**Yealink:** In der Weboberfläche unter *Features → Remote Control* (je nach Modell *Features → Action URL*) die IP-Adresse des PCs bei **Action URI Allow IP List** eintragen. Beim ersten Anruf fragt das Telefon „Allow remote control?“: am Telefon mit OK bestätigen.

Hinweis: Benutzername und Passwort des Telefons werden lokal im Browser gespeichert (`storage.local`), nicht synchronisiert.

## 2. Add-on einrichten

1. Add-on installieren (von AMO oder zum Testen über `about:debugging` → „Temporäres Add-on laden“ → `manifest.json`)
2. Die Einstellungen öffnen sich automatisch: Server-URL (`https://<pbx>/vocavi/vocavi.php`) und Token eintragen
3. **Verbindung testen** → „Verbindung OK – Anrufe klingeln an Nebenstelle 201“

---

## Lizenz

Vocavi steht unter der **GNU Affero General Public License v3.0 oder später** (`AGPL-3.0-or-later`).

Verträglichkeit:
- **FreePBX:** Das Server-Skript lädt das FreePBX-Framework (`/etc/freepbx.conf`) und nutzt dessen AMI-Verbindung. Framework und Core stehen unter GPLv3+, viele Module unter AGPLv3+. GPLv3 und AGPLv3 sind ausdrücklich miteinander kombinierbar (§ 13 beider Lizenzen).
- **Asterisk (GPLv2):** Vocavi spricht nur über das Netzwerkprotokoll AMI mit Asterisk und linkt keinen Asterisk-Code. Es entsteht kein abgeleitetes Werk, also gibt es keinen Konflikt.
- **Firefox / AMO:** Die AGPL-3.0 ist auf addons.mozilla.org als Lizenz auswählbar.

Wer eine geänderte Version von `vocavi.php` anderen über das Netz anbietet, muss diesen Nutzern den geänderten Quellcode zugänglich machen (AGPL § 13).

## 3. Auf addons.mozilla.org veröffentlichen

Siehe `AMO-LISTING.md`. Kurzfassung:

1. Die Add-on-ID in `extension/manifest.json` ist `vocavi@qcg5olf5zu9l2w.github.io`. Nach dem ersten Upload darf sie sich nie mehr ändern.
2. Auf https://addons.mozilla.org/developers/ mit dem Mozilla-Konto anmelden → **Submit a New Add-on** → „On this site“
3. `./build.sh` ausführen und `dist/vocavi-firefox-1.0.0.zip` hochladen
4. Frage nach Quellcode: **Nein**. Der Code ist weder minifiziert noch gebündelt.
5. Beschreibung, Kategorie, Lizenz (AGPL-3.0), Datenschutzerklärung und Reviewer-Hinweise aus `AMO-LISTING.md` / `PRIVACY.md` übernehmen
6. Nach der automatischen Prüfung ist das Add-on meist innerhalb von Minuten bis wenigen Tagen öffentlich. Eine manuelle Prüfung kann auch später noch erfolgen.

Updates: `version` in `manifest.json` erhöhen, `./build.sh` ausführen, auf AMO als neue Version hochladen.
