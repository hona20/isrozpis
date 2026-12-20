// POST /api/verify-donation — ověří variabilní symbol (platba >= 100 Kč) přes Fio API
// pro automatické odemčení růžového tamponového tématu.

import { getTamponSnapshot, hashVs, normalizeVs } from './_fio.js';

export async function onRequestPost(context) {
    let body = {};
    try {
        body = await context.request.json();
    } catch {
        return jsonResponse({ unlocked: false, message: 'Neplatný požadavek.' }, 400);
    }

    const vs = normalizeVs(body?.vs);
    if (!vs || vs.length < 4 || vs.length > 10) {
        return jsonResponse({ unlocked: false, message: 'Zadej platný variabilní symbol (4–10 číslic).' }, 400);
    }

    const snap = await getTamponSnapshot(context.env, { allowOnDemandRefresh: true });

    if (!snap.configured) {
        return jsonResponse({
            unlocked: false,
            configured: false,
            message: 'Fio účet na tampony ještě není napojený — jakmile se doplní, ověření poběží automaticky.'
        });
    }

    const targetHash = await hashVs(vs);
    const unlocked = snap.unlockedVsHashes.includes(targetHash);

    let message = 'Platbu s tímto variabilním symbolem (100+ Kč) jsme zatím na účtu neviděli. Pokud jsi ji poslal/a právě teď, zkus to prosím za minutku.';
    if (unlocked) {
        message = 'Platba ověřena! Děkujeme za podporu tamponů na fakultu.';
    } else if (snap.retryAfterSeconds > 0) {
        message = `Zatím nenalezeno. Bankovní API chráníme limitem — zkus to prosím znovu za ${snap.retryAfterSeconds} s.`;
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
