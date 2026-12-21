// POST /api/verify-donation — ověří jednosměrný SHA-256 klíč (odvozený lokálně z UČO)
// proti SHA-256 otiskům variabilních symbolů příchozích plateb >= 100 Kč na Fio účtu.
// Nikdy nepřijímá ani neukládá surové UČO.
// Ochrany: Content-Type JSON (415), Origin kontrola (403), IP rate-limit 15 pokusů/hod (429),
// nejdříve kontroluje cache/bonus hashe bez zbytečného volání Fio API.

import { getTamponSnapshot } from './_fio.js';

const HEX64_RX = /^[a-f0-9]{64}$/i;
const ALLOWED_ORIGIN_RX = /^(?:https:\/\/(?:isrozpis\.cz|(?:[a-z0-9-]+\.)?isrozpis\.pages\.dev)|http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?)$/i;
export const VERIFY_MAX_ATTEMPTS_PER_HOUR = 15;
const VERIFY_WINDOW_MS = 60 * 60 * 1000;

async function hashIp(ip, salt = '') {
    const bytes = new TextEncoder().encode(`isrozpis-verify-ip:${salt}:${String(ip || 'unknown').trim()}`);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

async function checkVerifyRateLimit(db, ip, salt, now = Date.now()) {
    if (!db || typeof db.prepare !== 'function') return { allowed: true };
    try {
        const ipHash = await hashIp(ip, salt);
        const row = await db
            .prepare('SELECT window_start, attempts FROM verify_rate_limit WHERE ip_hash = ?')
            .bind(ipHash)
            .first();

        let windowStart = now;
        let attempts = 1;

        if (row && Number(row.window_start) + VERIFY_WINDOW_MS > now) {
            windowStart = Number(row.window_start);
            attempts = (Number(row.attempts) || 0) + 1;
            if (attempts > VERIFY_MAX_ATTEMPTS_PER_HOUR) {
                return { allowed: false };
            }
        }

        await db
            .prepare(
                `INSERT INTO verify_rate_limit (ip_hash, window_start, attempts)
                 VALUES (?, ?, ?)
                 ON CONFLICT(ip_hash)
                 DO UPDATE SET window_start = excluded.window_start, attempts = excluded.attempts`
            )
            .bind(ipHash, windowStart, attempts)
            .run();

        return { allowed: true };
    } catch {
        // Chyba pomocné rate-limit tabulky nesmí shodit legitimní ověření
        return { allowed: true };
    }
}

export async function onRequestPost(context) {
    const origin = context.request.headers.get('Origin');
    if (origin && !ALLOWED_ORIGIN_RX.test(origin)) {
        return jsonResponse({ unlocked: false, message: 'Nepovolený původ požadavku.' }, 403);
    }

    const contentType = context.request.headers.get('Content-Type') || '';
    if (!contentType.toLowerCase().includes('application/json')) {
        return jsonResponse({ unlocked: false, message: 'Vyžadován formát application/json.' }, 415);
    }

    let body = {};
    try {
        body = await context.request.json();
    } catch {
        return jsonResponse({ unlocked: false, message: 'Neplatný požadavek.' }, 400);
    }

    const rawHash = typeof body?.keyHash === 'string' ? body.keyHash.trim().toLowerCase() : '';
    if (!HEX64_RX.test(rawHash)) {
        return jsonResponse({ unlocked: false, message: 'Chybí platný kryptografický klíč pro ověření.' }, 400);
    }

    const ip = context.request.headers.get('CF-Connecting-IP') || 'unknown';
    const rl = await checkVerifyRateLimit(
        context.env?.POPULARITY_DB || null,
        ip,
        context.env?.POPULARITY_SALT || ''
    );
    if (!rl.allowed) {
        return jsonResponse({
            unlocked: false,
            message: 'Příliš mnoho pokusů o ověření. Zkus to prosím znovu za hodinu.'
        }, 429);
    }

    const snap = await getTamponSnapshot(context.env, {
        allowOnDemandRefresh: true,
        checkKeyHash: rawHash
    });

    if (!snap.configured) {
        return jsonResponse({
            unlocked: false,
            configured: false,
            message: 'Bankovní účet zatím není napojený — zkus to prosím později.'
        });
    }

    const unlocked = Array.isArray(snap.unlockedVsHashes) && snap.unlockedVsHashes.includes(rawHash);

    let message = 'Odpovídající příspěvek (100+ Kč se stejným UČO jako variabilním symbolem) jsem zatím na účtu neviděl.';
    if (unlocked) {
        message = 'Klíč ověřen. Děkuju za podporu — Růžové téma je odemčené.';
    } else if (snap.retryAfterSeconds > 0) {
        message = `Zatím nenalezeno. Bankovní API chráním limitem — zkus to znovu za ${snap.retryAfterSeconds} s.`;
    }

    return jsonResponse({
        unlocked,
        configured: true,
        checkedAt: snap.syncedAt,
        retryAfterSeconds: snap.retryAfterSeconds || 0,
        message
    });
}

function jsonResponse(obj, status = 200) {
    return new Response(JSON.stringify(obj), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store'
        }
    });
}
