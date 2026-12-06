#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Vocavi – installer for the server part on FreePBX / Asterisk
# https://github.com/QCG5OLF5ZU9L2W/Vocavi
#
#   curl -fsSL https://raw.githubusercontent.com/QCG5OLF5ZU9L2W/Vocavi/main/install.sh | sudo bash
#
# On FreePBX a token is created for EVERY extension that has none yet; the list
# is printed and saved to /root/vocavi-tokens-<date>.csv.
#
# Options:
#   --ext N          create a token only for extension N
#   --name TEXT      display name for --ext (optional)
#   --add-user       no file update, only add tokens for new extensions
#   --no-user        install/update without creating tokens
#   --webroot DIR    web root (default: /var/www/html)
#   --dir NAME       sub folder (default: vocavi)
#   --ref REF        git branch or tag to install (default: main)
#   --source DIR     install from a local checkout instead of downloading
#   --uninstall      remove the installation (config.php is kept as backup)
#
# Running the script again updates vocavi.php and keeps config.php.

# Everything is inside main() so that a partially downloaded script never runs.
main() {
  set -euo pipefail

  local REPO="QCG5OLF5ZU9L2W/Vocavi"
  local REF="main" WEBROOT="/var/www/html" DIR="vocavi" SOURCE=""
  local EXT="" NAME="" MODE="install" CREATE_USER=1 TOKENFILE=""

  while [ $# -gt 0 ]; do
    case "$1" in
      --ext)       EXT="${2:-}"; shift 2 ;;
      --name)      NAME="${2:-}"; shift 2 ;;
      --add-user)  MODE="add-user"; shift ;;
      --no-user)   CREATE_USER=0; shift ;;
      --webroot)   WEBROOT="${2:-}"; shift 2 ;;
      --dir)       DIR="${2:-}"; shift 2 ;;
      --ref)       REF="${2:-}"; shift 2 ;;
      --source)    SOURCE="${2:-}"; shift 2 ;;
      --uninstall) MODE="uninstall"; shift ;;
      -h|--help)   sed -n '2,24p' "$0" 2>/dev/null || echo "see https://github.com/$REPO"; return 0 ;;
      *) die "Unbekannte Option: $1" ;;
    esac
  done

  [ "$(id -u)" -eq 0 ] || die "Bitte als root ausführen (… | sudo bash)."
  [[ "$DIR" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] || die "Ungültiger Ordnername: $DIR"
  [ -d "$WEBROOT" ] || die "Web-Root $WEBROOT nicht gefunden (Option --webroot)."
  local TARGET="$WEBROOT/$DIR"

  if [ "$MODE" = "uninstall" ]; then
    [ -f "$TARGET/vocavi.php" ] || die "In $TARGET ist keine Vocavi-Installation."
    local backup=""
    if [ -f "$TARGET/config.php" ]; then
      backup="/root/vocavi-config-$(date +%Y%m%d-%H%M%S).php"
      cp -p "$TARGET/config.php" "$backup"
    fi
    rm -rf -- "$TARGET"
    ok "Vocavi entfernt: $TARGET"
    [ -n "$backup" ] && info "Sicherung der Konfiguration: $backup"
    return 0
  fi

  # ---------- environment checks ----------
  command -v php >/dev/null || die "PHP nicht gefunden."
  php -r 'exit(PHP_VERSION_ID >= 70400 ? 0 : 1);' || die "PHP 7.4 oder neuer erforderlich."
  if [ -f /etc/freepbx.conf ]; then
    info "FreePBX erkannt."
  else
    warn "Keine FreePBX gefunden (/etc/freepbx.conf). Für reines Asterisk in config.php unter 'ami' Zugangsdaten eintragen."
  fi
  local WEBUSER
  WEBUSER="$(detect_web_user)"
  info "Webserver-Benutzer: $WEBUSER"

  # ---------- install / update files ----------
  if [ "$MODE" = "install" ]; then
    local WORKDIR
    WORKDIR="$(mktemp -d "${TMPDIR:-/tmp}/vocavi-install.XXXXXXXX")" || die "Temporäres Verzeichnis nicht anlegbar."
    # expand the path NOW, never rely on a variable at exit time
    # shellcheck disable=SC2064
    trap "rm -rf -- '$WORKDIR'" EXIT
    local SRC
    if [ -n "$SOURCE" ]; then
      SRC="$SOURCE/server"
    else
      info "Lade Vocavi ($REF) von GitHub …"
      curl -fsSL "https://github.com/$REPO/archive/$REF.tar.gz" -o "$WORKDIR/vocavi.tar.gz" \
        || die "Download fehlgeschlagen."
      tar -xzf "$WORKDIR/vocavi.tar.gz" -C "$WORKDIR"
      SRC="$(find "$WORKDIR" -mindepth 2 -maxdepth 2 -type d -name server | head -n 1)"
    fi
    [ -f "$SRC/vocavi.php" ] || die "Server-Dateien nicht gefunden."
    php -l "$SRC/vocavi.php" >/dev/null || die "vocavi.php ist fehlerhaft."

    local UPDATE=0
    [ -f "$TARGET/vocavi.php" ] && UPDATE=1
    install -d -m 0755 "$TARGET"
    install -m 0644 "$SRC/vocavi.php" "$TARGET/vocavi.php"
    install -m 0644 "$SRC/config.example.php" "$TARGET/config.example.php"
    install -m 0644 "$SRC/.htaccess" "$TARGET/.htaccess"
    if [ ! -f "$TARGET/config.php" ]; then
      install -m 0640 "$SRC/config.example.php" "$TARGET/config.php"
      # drop the placeholder user line, tokens are added below
      sed -i "/REPLACE_WITH_RANDOM_TOKEN_1/d" "$TARGET/config.php"
      info "Neue Konfiguration angelegt: $TARGET/config.php"
    else
      info "Bestehende config.php bleibt erhalten."
    fi
    chown -R "$WEBUSER:$WEBUSER" "$TARGET"
    chmod 0640 "$TARGET/config.php"
    if [ "$UPDATE" -eq 1 ]; then ok "Vocavi aktualisiert in $TARGET"; else ok "Vocavi installiert in $TARGET"; fi
  else
    [ -f "$TARGET/config.php" ] || die "Keine Installation in $TARGET gefunden."
  fi

  # ---------- create user tokens ----------
  # Default: one token for EVERY extension of the FreePBX that has none yet.
  # --ext N: only that extension.
  local -a NEW_EXT=() NEW_NAME=() NEW_TOKEN=()
  if [ "$CREATE_USER" -eq 1 ]; then
    local list=""
    if [ -n "$EXT" ]; then
      list="$EXT"$'\t'"$NAME"
    elif [ -f /etc/freepbx.conf ]; then
      list="$(freepbx_extensions)" || die "Nebenstellen konnten nicht aus FreePBX gelesen werden (Option --ext N)."
      [ -n "$list" ] || warn "In FreePBX sind keine Nebenstellen angelegt."
    elif [ -r /dev/tty ]; then
      printf "Nebenstelle, die klingeln soll (leer = überspringen): " > /dev/tty
      read -r EXT < /dev/tty || EXT=""
      [ -n "$EXT" ] && list="$EXT"$'\t'
    fi

    local e n
    while IFS=$'\t' read -r e n; do
      [ -n "$e" ] || continue
      if ! [[ "$e" =~ ^[0-9]{2,8}$ ]]; then
        warn "Übersprungen (keine 2–8-stellige Nummer): $e"; continue
      fi
      if grep -v '^[[:space:]]*//' "$TARGET/config.php" | grep -q "'extension' => '$e'"; then
        info "Nebenstelle $e hat bereits ein Token."; continue
      fi
      n="$(printf '%s' "$n" | tr -d "\\\\'\"\`\$" | cut -c1-60)"
      NEW_EXT+=("$e"); NEW_NAME+=("$n"); NEW_TOKEN+=("$(php -r 'echo bin2hex(random_bytes(24));')")
    done <<< "$list"

    if [ "${#NEW_EXT[@]}" -gt 0 ]; then
      grep -q "'users' => \[" "$TARGET/config.php" || die "In config.php fehlt der Block 'users' => [ … ]."
      cp -p "$TARGET/config.php" "$TARGET/config.php.bak"
      local i lines=""
      for i in "${!NEW_EXT[@]}"; do
        lines+="        '${NEW_TOKEN[$i]}' => ['extension' => '${NEW_EXT[$i]}', 'name' => '${NEW_NAME[$i]}'],"$'\n'
      done
      local tmpcfg
      tmpcfg="$(mktemp "$TARGET/.config.XXXXXXXX")"
      VOCAVI_BLOCK="$lines" awk '{print} /'"'"'users'"'"' => \[/ && !done {printf "%s", ENVIRON["VOCAVI_BLOCK"]; done=1}' \
        "$TARGET/config.php" > "$tmpcfg"
      if php -l "$tmpcfg" >/dev/null 2>&1; then
        cat "$tmpcfg" > "$TARGET/config.php"; rm -f -- "$tmpcfg" "$TARGET/config.php.bak"
      else
        rm -f -- "$tmpcfg"; mv "$TARGET/config.php.bak" "$TARGET/config.php"
        die "config.php wäre fehlerhaft geworden – nichts geändert."
      fi

      # token list for the admin to hand out (root only)
      TOKENFILE="/root/vocavi-tokens-$(date +%Y%m%d-%H%M%S)-$$.csv"
      ( umask 077
        { echo "extension;name;token"
          for i in "${!NEW_EXT[@]}"; do echo "${NEW_EXT[$i]};${NEW_NAME[$i]};${NEW_TOKEN[$i]}"; done
        } > "$TOKENFILE"
      )
      ok "${#NEW_EXT[@]} Token angelegt."
    else
      info "Keine neuen Token angelegt."
    fi
  fi
  local TOKEN="${NEW_TOKEN[0]:-}"

  # ---------- self test ----------
  local URL=""
  if [ -n "$TOKEN" ]; then
    local base
    for base in "https://127.0.0.1" "http://127.0.0.1"; do
      local res
      res="$(curl -ks --max-time 10 -X POST -H "X-Vocavi-Token: $TOKEN" \
              -d '{"action":"test"}' "$base/$DIR/vocavi.php" 2>/dev/null || true)"
      if printf '%s' "$res" | grep -q '"ok":true'; then
        URL="${base%%://*}://$(primary_host)/$DIR/vocavi.php"
        ok "Selbsttest erfolgreich ($base): $res"
        break
      fi
    done
    [ -n "$URL" ] || warn "Selbsttest fehlgeschlagen. Läuft Apache/PHP und ist $WEBROOT das Web-Root? (Option --webroot)"
  fi

  # ---------- reachability (also without a token) ----------
  if [ -z "$URL" ]; then
    local base
    for base in "https://127.0.0.1" "http://127.0.0.1"; do
      if curl -ks --max-time 10 "$base/$DIR/vocavi.php" 2>/dev/null | grep -q 'method_not_allowed'; then
        URL="${base%%://*}://$(primary_host)/$DIR/vocavi.php"
        ok "Skript erreichbar über ${base%%://*}."
        break
      fi
    done
    [ -n "$URL" ] || warn "Skript lokal nicht erreichbar. Läuft Apache/PHP und ist $WEBROOT das Web-Root? (Option --webroot)"
  fi

  # ---------- summary ----------
  local SHOWURL="${URL:-http://$(primary_host)/$DIR/vocavi.php}"
  echo
  echo "────────────────────────────────────────────────────────────"
  echo " Vocavi – Einstellungen für das Firefox-Add-on"
  echo "────────────────────────────────────────────────────────────"
  echo " Server-URL : $SHOWURL"
  if [ "${#NEW_EXT[@]}" -gt 0 ]; then
    echo " Token      :"
    local i
    for i in "${!NEW_EXT[@]}"; do
      printf '   %-8s %-24s %s\n' "${NEW_EXT[$i]}" "${NEW_NAME[$i]}" "${NEW_TOKEN[$i]}"
    done
    echo " Token-Liste: $TOKENFILE  (nur root lesbar)"
  fi
  echo " Konfig     : $TARGET/config.php"
  echo "────────────────────────────────────────────────────────────"
  echo " Neue Nebenstellen später nachtragen (vorhandene bleiben unverändert):"
  echo "   curl -fsSL https://raw.githubusercontent.com/$REPO/main/install.sh | sudo bash -s -- --add-user"
  echo
}

# Prints "extension<TAB>name" for every extension known to FreePBX.
freepbx_extensions() {
  php -d display_errors=0 -r '
    $bootstrap_settings = ["freepbx_auth" => false];
    $restrict_mods = true;
    ob_start(); include "/etc/freepbx.conf"; ob_end_clean();
    $rows = \FreePBX::Database()->query("SELECT extension, name FROM users ORDER BY extension + 0, extension")->fetchAll(PDO::FETCH_ASSOC);
    foreach ($rows as $r) {
      echo $r["extension"], "\t", str_replace(["\t", "\n", "\r"], " ", (string)$r["name"]), "\n";
    }'
}

detect_web_user() {
  local u
  u="$(ps -eo user=,comm= 2>/dev/null | awk '$2 ~ /^(httpd|apache2|php-fpm|php-fpm[0-9.]*)$/ && $1 != "root" {print $1; exit}')"
  if [ -z "$u" ]; then
    if id asterisk >/dev/null 2>&1; then u="asterisk"; else u="www-data"; fi
  fi
  echo "$u"
}

primary_host() {
  local h
  h="$(hostname -I 2>/dev/null | awk '{print $1}')"
  echo "${h:-$(hostname -f 2>/dev/null || hostname)}"
}

ok()   { printf '\033[32m✔\033[0m %s\n' "$*"; }
info() { printf '• %s\n' "$*"; }
warn() { printf '\033[33m!\033[0m %s\n' "$*" >&2; }
die()  { printf '\033[31m✘ %s\033[0m\n' "$*" >&2; exit 1; }

main "$@"
