// GET /api/popularity?subjects=MP803Z,BSS101 — vrátí anonymní agregaci zájmu pro aktuální rok.
// POST /api/popularity — uloží/aktualizuje anonymní zájem hlasujícího a vrátí čerstvou agregaci.

import {
    DEFAULT_ACADEMIC_YEAR,
    applyVotes,
    deriveIdentifiers,
    fetchAggregation,
    normalizeSubjectCode
} from './_popularity.js';

export async function onRequestGet(context) {
    const db = context.env?.POPULARITY_DB || null;
    const academicYear = context.env?.ACADEMIC_YEAR || DEFAULT_ACADEMIC_YEAR;
    const url = new URL(context.request.url);
    const rawSubjects = (url.searchParams.get('subjects') || '')
        .split(',')
        .map(normalizeSubjectCode)
        .filter(Boolean);

    if (!db) {
        return jsonResponse({ configured: false, academicYear, subjects: {} }, 200, 'no-store');
    }

    const agg = await fetchAggregation(db, academicYear, rawSubjects);
    return jsonResponse({ configured: true, ...agg }, 200, 'public, max-age=30');
}

export async function onRequestPost(context) {
    const db = context.env?.POPULARITY_DB || null;
    const academicYear = context.env?.ACADEMIC_YEAR || DEFAULT_ACADEMIC_YEAR;
    const salt = context.env?.POPULARITY_SALT || '';

    let body = {};
    try {
        body = await context.request.json();
    } catch {
        return jsonResponse({ configured: Boolean(db), academicYear, error: 'Neplatný požadavek.' }, 400, 'no-store');
    }

    if (!db) {
        return jsonResponse({ configured: false, academicYear, subjects: {} }, 200, 'no-store');
    }

    const ip = context.request.headers.get('CF-Connecting-IP') || 'unknown';
    const { voterHash, ipHash } = await deriveIdentifiers({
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

    await applyVotes(db, {
        academicYear,
        voterHash,
        ipHash,
        selections,
        trackedSubjects
    });

    const querySubjects = [
        ...trackedSubjects,
        ...selections.map((s) => s?.subjectCode)
    ];
    const agg = await fetchAggregation(db, academicYear, querySubjects);
    return jsonResponse({ configured: true, ...agg }, 200, 'no-store');
}

function jsonResponse(obj, status = 200, cacheControl = 'no-store') {
    return new Response(JSON.stringify(obj), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': cacheControl
        }
    });
}
