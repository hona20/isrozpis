// GET /api/popularity — vypnuto (405), aby nešlo hromadně prohledávat všechny skupiny bez omezení.
// POST /api/popularity — po kliknutí na „Pro IS“ uloží hlas a vrátí jen hrubou úroveň zájmu
//                       pro skutečně vybranou skupinu (s ochranou proti proklikávání a CSRF).

import {
    DEFAULT_ACADEMIC_YEAR,
    deriveIdentifiers,
    submitAndEvaluatePopularity
} from './_popularity.js';

const ALLOWED_ORIGIN_RX = /^(?:https:\/\/(?:isrozpis\.cz|(?:[a-z0-9-]+\.)?isrozpis\.pages\.dev)|http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?)$/i;

export async function onRequestGet() {
    return jsonResponse(
        { error: 'Zájem se zobrazuje pouze pro vybrané semináře po kliknutí na Pro IS.' },
        405,
        'no-store',
        { Allow: 'POST' }
    );
}

export async function onRequestPost(context) {
    const db = context.env?.POPULARITY_DB || null;
    const academicYear = context.env?.ACADEMIC_YEAR || DEFAULT_ACADEMIC_YEAR;
    const salt = context.env?.POPULARITY_SALT || '';

    const origin = context.request.headers.get('Origin');
    if (origin && !ALLOWED_ORIGIN_RX.test(origin)) {
        return jsonResponse({ configured: Boolean(db), academicYear, error: 'Nepovolený původ požadavku.' }, 403, 'no-store');
    }

    const contentType = context.request.headers.get('Content-Type') || '';
    if (!contentType.toLowerCase().includes('application/json')) {
        return jsonResponse({ configured: Boolean(db), academicYear, error: 'Vyžadován formát application/json.' }, 415, 'no-store');
    }

    let body = {};
    try {
        body = await context.request.json();
    } catch {
        return jsonResponse({ configured: Boolean(db), academicYear, error: 'Neplatný požadavek.' }, 400, 'no-store');
    }

    if (!db) {
        return jsonResponse({ configured: false, academicYear, items: [], limitedCount: 0 }, 200, 'no-store');
    }

    const ip = context.request.headers.get('CF-Connecting-IP') || 'unknown';
    const { voterHash, ipHash, hasVerifiedKey } = await deriveIdentifiers({
        clientId: body?.clientId,
        keyHash: body?.keyHash,
        ip,
        academicYear,
        salt
    });

    if (!voterHash) {
        return jsonResponse({ configured: true, academicYear, error: 'Chybí anonymní identifikátor.' }, 400, 'no-store');
    }

    const trackedSubjects = Array.isArray(body?.trackedSubjects) ? body.trackedSubjects : [];
    const selections = Array.isArray(body?.selections) ? body.selections : [];

    try {
        const result = await submitAndEvaluatePopularity(db, {
            academicYear,
            voterHash,
            ipHash,
            hasVerifiedKey,
            selections,
            trackedSubjects
        });
        return jsonResponse({ configured: true, ...result }, 200, 'no-store');
    } catch {
        return jsonResponse({ configured: false, academicYear, items: [], limitedCount: 0 }, 200, 'no-store');
    }
}

function jsonResponse(obj, status = 200, cacheControl = 'no-store', extraHeaders = {}) {
    return new Response(JSON.stringify(obj), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': cacheControl,
            ...extraHeaders
        }
    });
}
