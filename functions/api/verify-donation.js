// POST /api/verify-donation — ověří jednosměrný SHA-256 klíč (odvozený lokálně z UČO)
// proti SHA-256 otiskům variabilních symbolů příchozích plateb >= 100 Kč na Fio účtu.
// Nikdy nepřijímá ani neukládá surové UČO.

import { getTamponSnapshot } from './_fio.js';

const HEX64_RX = /^[a-f0-9]{64}$/i;

export async function onRequestPost(context) {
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

    const snap = await getTamponSnapshot(context.env, { allowOnDemandRefresh: true });

    if (!snap.configured) {
        return jsonResponse({
            unlocked: false,
            configured: false,
            message: 'Bankovní účet zatím není napojený — zkus to prosím později.'
        });
    }

    const unlocked = Array.isArray(snap.unlockedVsHashes) && snap.unlockedVsHashes.includes(rawHash);

    let message = 'Odpovídající příspěvek (100+ Kč se stejným UČO jako variabilním symbolem) jsme zatím na účtu neviděli.';
    if (unlocked) {
        message = 'Klíč ověřen. Děkujeme za podporu — Růžové téma je odemčené.';
    } else if (snap.retryAfterSeconds > 0) {
        message = `Zatím nenalezeno. Bankovní API chráníme limitem — zkus to znovu za ${snap.retryAfterSeconds} s.`;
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
