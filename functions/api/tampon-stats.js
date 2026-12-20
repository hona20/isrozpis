// GET /api/tampon-stats — vrací anonymní stav Tampon Counteru.
// Obnovuje se striktně 1× za 30 minut (allowOnDemandRefresh: false).
// Nikdy nevrací seznam hashů VS ani žádná osobní data dárců.

import { getTamponSnapshot } from './_fio.js';

export async function onRequestGet(context) {
    const snap = await getTamponSnapshot(context.env, { allowOnDemandRefresh: false });

    const payload = {
        configured: snap.configured,
        mode: snap.mode,
        accountNumber: snap.accountNumber,
        totalRaisedCzk: snap.totalRaisedCzk,
        donorsCount: snap.donorsCount,
        syncedAt: snap.syncedAt,
        nextRefreshAt: snap.nextRefreshAt,
        refreshIntervalMinutes: snap.refreshIntervalMinutes
    };

    return new Response(JSON.stringify(payload), {
        status: 200,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=60'
        }
    });
}
