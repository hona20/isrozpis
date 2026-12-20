// Cloudflare Pages Functions — anonymní oblíbenost seminárních skupin (Cloudflare D1).
// Pravidla ochrany soukromí a proti zneužití:
// - Nikdy se neukládá surové UČO ani IP adresa (pouze jednosměrné SHA-256 hashe se solí).
// - Platí pouze pro aktuální akademický rok (ACADEMIC_YEAR).
// - 1 hlas na předmět a rok (změna semináře přepíše původní hlas).
// - Max 5 unikátních hlasujících z jedné IP na jeden předmět (ochrana proti spam skriptům, ale neblokuje kolej).
// - Max 25 předmětů na jednoho hlasujícího.

export const DEFAULT_ACADEMIC_YEAR = '2026/2027';
export const MAX_SUBJECTS_PER_VOTER = 25;
export const MAX_VOTERS_PER_IP_PER_SUBJECT = 5;

const SUBJECT_RX = /^[A-Z0-9_-]{2,20}$/i;
const HEX64_RX = /^[a-f0-9]{64}$/i;

export function normalizeSubjectCode(raw) {
    const s = String(raw ?? '').trim().toUpperCase();
    return SUBJECT_RX.test(s) ? s : null;
}

export function normalizeSeminarGroup(raw) {
    const s = String(raw ?? '').trim();
    if (!s || s.length > 40) return null;
    return s;
}

export async function computeHash(prefix, value, salt = '') {
    const data = new TextEncoder().encode(`${prefix}:${salt}:${value}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

export async function deriveIdentifiers({ clientId, keyHash, ip, academicYear, salt }) {
    const safeIp = String(ip || 'unknown').trim() || 'unknown';
    const ipHash = await computeHash('isrozpis-ip', `${academicYear}:${safeIp}`, salt);

    let voterHash = null;
    if (typeof keyHash === 'string' && HEX64_RX.test(keyHash.trim())) {
        voterHash = await computeHash('isrozpis-voter-key', `${academicYear}:${keyHash.trim().toLowerCase()}`, salt);
    } else if (typeof clientId === 'string' && clientId.trim().length >= 8 && clientId.trim().length <= 128) {
        voterHash = await computeHash('isrozpis-voter-cid', `${academicYear}:${ipHash}:${clientId.trim()}`, salt);
    }

    return { voterHash, ipHash };
}

export async function fetchAggregation(db, academicYear, subjectCodes) {
    const unique = Array.from(new Set((subjectCodes || []).map(normalizeSubjectCode).filter(Boolean))).slice(
        0,
        MAX_SUBJECTS_PER_VOTER
    );
    const subjects = {};
    for (const code of unique) {
        subjects[code] = { total: 0, groups: {} };
    }
    if (!db || unique.length === 0) {
        return { academicYear, subjects };
    }

    const placeholders = unique.map(() => '?').join(',');
    const stmt = db.prepare(
        `SELECT subject_code, seminar_group, COUNT(*) AS cnt
         FROM seminar_interest
         WHERE academic_year = ? AND subject_code IN (${placeholders})
         GROUP BY subject_code, seminar_group`
    );
    const bound = stmt.bind(academicYear, ...unique);
    const res = await bound.all();
    const rows = res?.results || [];

    for (const row of rows) {
        const code = row.subject_code;
        const grp = row.seminar_group;
        const cnt = Number(row.cnt) || 0;
        if (!subjects[code]) subjects[code] = { total: 0, groups: {} };
        subjects[code].groups[grp] = cnt;
        subjects[code].total += cnt;
    }

    return { academicYear, subjects };
}

export async function applyVotes(
    db,
    { academicYear, voterHash, ipHash, selections = [], trackedSubjects = [], now = Date.now() }
) {
    if (!db || !voterHash) {
        return { accepted: 0, deleted: 0, skippedByIpCap: 0, skippedByLimit: 0 };
    }

    const cleanTracked = Array.from(new Set((trackedSubjects || []).map(normalizeSubjectCode).filter(Boolean))).slice(
        0,
        MAX_SUBJECTS_PER_VOTER
    );

    const selectionMap = new Map();
    for (const item of Array.isArray(selections) ? selections : []) {
        const code = normalizeSubjectCode(item?.subjectCode);
        if (!code) continue;
        const group = normalizeSeminarGroup(item?.seminarGroup);
        selectionMap.set(code, group);
        if (selectionMap.size >= MAX_SUBJECTS_PER_VOTER) break;
    }

    // Zjistíme existující předměty tohoto hlasujícího v tomto roce
    const existingRes = await db
        .prepare('SELECT subject_code FROM seminar_interest WHERE academic_year = ? AND voter_hash = ?')
        .bind(academicYear, voterHash)
        .all();
    const existingSubjects = new Set((existingRes?.results || []).map((r) => r.subject_code));

    let accepted = 0;
    let deleted = 0;
    let skippedByIpCap = 0;
    let skippedByLimit = 0;

    // 1. Zpracovat výběry (INSERT / UPDATE)
    for (const [code, group] of selectionMap.entries()) {
        if (!group) {
            if (existingSubjects.has(code)) {
                await db
                    .prepare(
                        'DELETE FROM seminar_interest WHERE academic_year = ? AND subject_code = ? AND voter_hash = ?'
                    )
                    .bind(academicYear, code, voterHash)
                    .run();
                existingSubjects.delete(code);
                deleted += 1;
            }
            continue;
        }

        const isNewSubjectForVoter = !existingSubjects.has(code);
        if (isNewSubjectForVoter && existingSubjects.size >= MAX_SUBJECTS_PER_VOTER) {
            skippedByLimit += 1;
            continue;
        }

        // Anti-spam: max 5 unikátních hlasujících z jedné IP pro jeden předmět
        if (isNewSubjectForVoter) {
            const capRow = await db
                .prepare(
                    `SELECT COUNT(DISTINCT voter_hash) AS cnt
                     FROM seminar_interest
                     WHERE academic_year = ? AND subject_code = ? AND ip_hash = ? AND voter_hash != ?`
                )
                .bind(academicYear, code, ipHash, voterHash)
                .first();
            const otherCount = Number(capRow?.cnt) || 0;
            if (otherCount >= MAX_VOTERS_PER_IP_PER_SUBJECT) {
                skippedByIpCap += 1;
                continue;
            }
        }

        await db
            .prepare(
                `INSERT INTO seminar_interest (academic_year, subject_code, voter_hash, ip_hash, seminar_group, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?)
                 ON CONFLICT(academic_year, subject_code, voter_hash)
                 DO UPDATE SET seminar_group = excluded.seminar_group, ip_hash = excluded.ip_hash, updated_at = excluded.updated_at`
            )
            .bind(academicYear, code, voterHash, ipHash, group, now)
            .run();
        existingSubjects.add(code);
        accepted += 1;
    }

    // 2. Odznačené předměty ze sledovaného seznamu (user smazal seminář z varianty)
    for (const code of cleanTracked) {
        if (!selectionMap.has(code) && existingSubjects.has(code)) {
            await db
                .prepare(
                    'DELETE FROM seminar_interest WHERE academic_year = ? AND subject_code = ? AND voter_hash = ?'
                )
                .bind(academicYear, code, voterHash)
                .run();
            existingSubjects.delete(code);
            deleted += 1;
        }
    }

    return { accepted, deleted, skippedByIpCap, skippedByLimit };
}
