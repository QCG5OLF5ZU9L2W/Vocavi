<?php
/**
 * Vocavi – server endpoint for FreePBX / Asterisk
 *
 * Receives a POST request from the Firefox add-on and asks Asterisk (via AMI
 * "Originate") to ring the user's own extension first and then connect it to
 * the requested number.
 *
 * Request:  POST, header "X-Vocavi-Token: <token>",
 *           JSON body {"action":"dial","number":"+49 30 123456"}  or  {"action":"test"}
 * Response: JSON {"ok":true,"number":"030123456","extension":"201"}
 *           or   {"ok":false,"error":"...","message":"..."}
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * Copyright (C) 2026 Vocavi contributors – https://github.com/QCG5OLF5ZU9L2W/Vocavi
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond(int $status, array $data): void
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(int $status, string $error, string $message): void
{
    respond($status, ['ok' => false, 'error' => $error, 'message' => $message]);
}

// CORS: allow calls from browser extensions (Firefox: moz-extension://, Chromium: chrome-extension://).
// Authentication is done by the token header, no cookies are involved.
$origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
if (preg_match('#^(moz-extension|chrome-extension)://[A-Za-z0-9-]{1,64}$#', $origin)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Access-Control-Allow-Methods: POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, X-Vocavi-Token');
    header('Access-Control-Max-Age: 600');
    header('Vary: Origin');
}
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    fail(405, 'method_not_allowed', 'Use POST.');
}

$cfgFile = __DIR__ . '/config.php';
if (!is_readable($cfgFile)) {
    fail(500, 'not_configured', 'config.php missing on server.');
}
$cfg = require $cfgFile;

// ---------- authentication ----------

$token = (string)($_SERVER['HTTP_X_VOCAVI_TOKEN'] ?? '');
$user = null;
if ($token !== '') {
    foreach (($cfg['users'] ?? []) as $knownToken => $entry) {
        if (strlen((string)$knownToken) >= 16 && hash_equals((string)$knownToken, $token)) {
            $user = $entry;
            break;
        }
    }
}
if ($user === null || !preg_match('/^[0-9]{2,8}$/', (string)($user['extension'] ?? ''))) {
    usleep(500000); // slow down token guessing
    fail(401, 'unauthorized', 'Invalid token.');
}
$extension = (string)$user['extension'];

// ---------- input ----------

$input = json_decode((string)file_get_contents('php://input', false, null, 0, 4096), true);
if (!is_array($input)) {
    fail(400, 'bad_request', 'Invalid JSON.');
}
$action = (string)($input['action'] ?? 'dial');

if ($action === 'test') {
    respond(200, ['ok' => true, 'extension' => $extension]);
}
if ($action !== 'dial') {
    fail(400, 'bad_request', 'Unknown action.');
}

$number = normalize_number((string)($input['number'] ?? ''), $cfg);
if ($number === null) {
    fail(422, 'invalid_number', 'No valid phone number.');
}

// ---------- originate ----------

$vars = ['{ext}' => $extension, '{number}' => $number, '{name}' => (string)($user['name'] ?? '')];
$params = [
    'Channel'  => strtr((string)($cfg['channel'] ?? 'PJSIP/{ext}'), $vars),
    'Context'  => (string)($cfg['context'] ?? 'from-internal'),
    'Exten'    => $number,
    'Priority' => '1',
    'Timeout'  => (string)(((int)($cfg['ring_timeout'] ?? 30)) * 1000),
    // Name = target (shown on the desk phone), number = own extension so that
    // FreePBX recognises the caller and applies the outbound route / CID rules.
    'CallerID' => strtr((string)($cfg['callerid'] ?? '"Vocavi {number}" <{ext}>'), $vars),
    'Async'    => 'true',
];
$variables = [];
foreach (($cfg['variables'] ?? []) as $name => $value) {
    $variables[] = $name . '=' . strtr((string)$value, $vars);
}
if ($variables) {
    $params['Variable'] = implode(',', $variables);
}

try {
    if (!empty($cfg['ami'])) {
        $result = originate_raw($cfg['ami'], $params);
    } else {
        // FreePBX bootstrap must run in global scope; it provides $astman.
        $bootstrap_settings = ['freepbx_auth' => false];
        $restrict_mods = true;
        ob_start();
        require_once '/etc/freepbx.conf';
        ob_end_clean();
        $result = originate_freepbx($params);
    }
} catch (Throwable $e) {
    error_log('vocavi: ' . $e->getMessage());
    fail(502, 'ami_error', 'Could not reach Asterisk Manager.');
}

if (strcasecmp((string)($result['Response'] ?? ''), 'Success') !== 0) {
    error_log('vocavi: originate failed for ' . $extension . ': ' . ($result['Message'] ?? 'unknown'));
    fail(502, 'originate_failed', (string)($result['Message'] ?? 'Originate failed.'));
}

if (!empty($cfg['log'])) {
    openlog('vocavi', LOG_PID, LOG_USER);
    syslog(LOG_INFO, sprintf('ext %s -> %s (from %s)', $extension, $number, $_SERVER['REMOTE_ADDR'] ?? '?'));
    closelog();
}

respond(200, ['ok' => true, 'number' => $number, 'extension' => $extension]);


// =====================================================================

/**
 * Turns "+49 (0)30 123 45-67", "0049 30 1234567", "tel:+4930..." into a
 * number the PBX can dial ("030123..." for a German PBX). Returns null if
 * the input does not look like a phone number.
 */
function normalize_number(string $raw, array $cfg): ?string
{
    $cc   = (string)($cfg['country_code'] ?? '49');
    $intl = (string)($cfg['international_prefix'] ?? '00');
    $nat  = (string)($cfg['national_prefix'] ?? '0');

    $s = trim(substr($raw, 0, 100));
    $s = preg_replace('/^(tel|callto|sip):/i', '', $s);
    $s = preg_replace('/\(\s*0\s*\)/', '', $s);          // "+49 (0)30" -> "+49 30"
    $plus = (bool)preg_match('/^\D*\+/', $s);             // number written with "+"
    $digits = preg_replace('/\D/', '', $s);

    if ($digits === '' || strlen($digits) > 20) {
        return null;
    }

    if ($plus) {
        $digits = starts_with($digits, $cc)
            ? $nat . substr($digits, strlen($cc))
            : $intl . $digits;
    } elseif ($intl !== '' && starts_with($digits, $intl . $cc)) {
        $digits = $nat . substr($digits, strlen($intl . $cc));
    }

    if (!preg_match('/^[0-9]{2,20}$/', $digits)) {
        return null;
    }
    // Optional block list (e.g. premium-rate numbers): regexes matched against the final number.
    foreach (($cfg['blocked_patterns'] ?? []) as $pattern) {
        if (preg_match($pattern, $digits)) {
            return null;
        }
    }
    return (string)($cfg['outbound_prefix'] ?? '') . $digits;
}

function starts_with(string $haystack, string $needle): bool
{
    return $needle === '' || strncmp($haystack, $needle, strlen($needle)) === 0;
}

/**
 * Originate using FreePBX's own AMI connection (no credentials needed here).
 * /etc/freepbx.conf must already be loaded (done in the main script).
 */
function originate_freepbx(array $params): array
{
    global $astman;
    if (empty($astman)) {
        throw new RuntimeException('FreePBX AMI connection not available.');
    }
    $result = $astman->send_request('Originate', $params);
    return is_array($result) ? $result : [];
}

/**
 * Originate via a plain AMI socket (for Asterisk without FreePBX).
 * $ami = ['host' => '127.0.0.1', 'port' => 5038, 'username' => '...', 'secret' => '...']
 */
function originate_raw(array $ami, array $params): array
{
    $fp = @fsockopen((string)($ami['host'] ?? '127.0.0.1'), (int)($ami['port'] ?? 5038), $errno, $errstr, 5);
    if (!$fp) {
        throw new RuntimeException("AMI connect failed: $errstr ($errno)");
    }
    stream_set_timeout($fp, 5);
    fgets($fp); // banner

    $send = static function (array $fields) use ($fp): array {
        $packet = '';
        foreach ($fields as $key => $value) {
            foreach ((array)$value as $v) {
                $packet .= $key . ': ' . str_replace(["\r", "\n"], '', (string)$v) . "\r\n";
            }
        }
        fwrite($fp, $packet . "\r\n");
        $response = [];
        while (($line = fgets($fp)) !== false) {
            $line = rtrim($line, "\r\n");
            if ($line === '') {
                if ($response) break;
                continue;
            }
            [$k, $v] = array_pad(explode(':', $line, 2), 2, '');
            $response[trim($k)] = trim($v);
        }
        return $response;
    };

    $login = $send(['Action' => 'Login', 'Username' => $ami['username'] ?? '', 'Secret' => $ami['secret'] ?? '', 'Events' => 'off']);
    if (strcasecmp($login['Response'] ?? '', 'Success') !== 0) {
        fclose($fp);
        throw new RuntimeException('AMI login failed.');
    }
    $result = $send(['Action' => 'Originate'] + $params);
    $send(['Action' => 'Logoff']);
    fclose($fp);
    return $result;
}
