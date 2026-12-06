<?php
// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Vocavi – configuration
 * Copy to config.php in the same directory and adjust.
 */
return [

    // One random token per user. The token decides which extension rings.
    // Generate a token with:  openssl rand -hex 24
    'users' => [
        'REPLACE_WITH_RANDOM_TOKEN_1' => ['extension' => '201', 'name' => 'Max Mustermann'],
        // 'REPLACE_WITH_RANDOM_TOKEN_2' => ['extension' => '202', 'name' => 'Erika Musterfrau'],
    ],

    // Channel that is rung first. {ext} = the user's extension.
    //   'PJSIP/{ext}'               – rings the desk phone directly (recommended)
    //   'Local/{ext}@from-internal' – goes through FreePBX logic (ring groups, follow-me …)
    //                                 Caution: voicemail may pick up and then dial out.
    'channel' => 'PJSIP/{ext}',

    // Dialplan context used to reach the target number (FreePBX: from-internal)
    'context' => 'from-internal',

    // How long the own phone rings before the attempt is dropped (seconds)
    'ring_timeout' => 30,

    // Caller ID shown on the own phone while it rings.
    // Keep <{ext}> as the number so FreePBX applies the user's outbound CID/route.
    'callerid' => '"Vocavi {number}" <{ext}>',

    // Optional channel variables, e.g. for auto-answer (see README):
    'variables' => [
        // 'PJSIP_HEADER(add,Call-Info)' => 'answer-after=0',
    ],

    // Number normalisation (Germany): +49 30 123 -> 030123, +43 1 234 -> 00431234
    'country_code'         => '49',
    'international_prefix' => '00',
    'national_prefix'      => '0',
    'outbound_prefix'      => '',     // e.g. '0' if your PBX needs a trunk access code

    // Numbers that may not be dialled (regex on the normalised number)
    'blocked_patterns' => [
        '/^0900/',      // premium rate
        '/^0137/',      // mass-calling
        '/^118/',       // directory services
    ],

    // Write each call to syslog (ext -> number, client IP)
    'log' => true,

    // Only for Asterisk WITHOUT FreePBX: own AMI credentials.
    // Leave empty on FreePBX – the script then uses FreePBX's AMI connection.
    'ami' => [
        // 'host' => '127.0.0.1', 'port' => 5038, 'username' => 'vocavi', 'secret' => '...',
    ],
];
