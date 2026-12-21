// Cloudflare Pages Functions — anonymní oblíbenost seminárních skupin (Cloudflare D1).
// Pravidla ochrany soukromí a proti proklikávání (probing):
// - Nikdy se neukládá surové UČO ani IP adresa (pouze jednosměrné SHA-256 hashe se solí).
// - Zájem se zobrazuje výhradně po kliknutí na „Pro IS“ a jen pro aktuálně vybranou skupinu.
// - Server vrací jen hrubou úroveň zájmu (low | medium | high | full) s pevnou kapacitou (bez přesných počtů).
// - Max 1 skupina na předmět v jednom požadavku.
// - Max 3 různé skupiny na hlasujícího a předmět za 24 h (opakovaný dotaz na stejnou skupinu limit nečerpá).
// - Max 8 různých skupin z jedné IP na předmět za 24 h (nebo 18 pro volající s ověřeným keyHash z rozšíření kvůli eduroamu/koleji).
// - Max 5 unikátních hlasujících z jedné IP na jeden předmět (nebo 20 s ověřeným keyHash z rozšíření).
// - Max 25 předmětů na jednoho hlasujícího.

export const DEFAULT_ACADEMIC_YEAR = '2026/2027';
export const MAX_SUBJECTS_PER_VOTER = 25;
export const MAX_VOTERS_PER_IP_PER_SUBJECT = 5;
export const MAX_VOTERS_PER_IP_PER_SUBJECT_AUTH = 20;
export const PROBE_WINDOW_MS = 24 * 60 * 60 * 1000;
export const MAX_PROBES_PER_VOTER_24H = 3;
export const MAX_PROBES_PER_IP_24H = 8;
export const MAX_PROBES_PER_IP_24H_AUTH = 18;
export const DEFAULT_SEMINAR_CAPACITY = 24;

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

export function normalizeSeminarGroupKey(raw) {
    const s = normalizeSeminarGroup(raw);
    return s ? s.toUpperCase() : null;
}

export function classifyTier(count, capacity = DEFAULT_SEMINAR_CAPACITY) {
    const cap = capacity > 0 ? capacity : DEFAULT_SEMINAR_CAPACITY;
    const ratio = (Number(count) || 0) / cap;
    if (ratio >= 1.0) return 'full';
    if (ratio >= 0.75) return 'high';
    if (ratio >= 0.5) return 'medium';
    return 'low';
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
    let hasVerifiedKey = false;
    if (typeof keyHash === 'string' && HEX64_RX.test(keyHash.trim())) {
        voterHash = await computeHash('isrozpis-voter-key', `${academicYear}:${keyHash.trim().toLowerCase()}`, salt);
        hasVerifiedKey = true;
    } else if (typeof clientId === 'string' && clientId.trim().length >= 8 && clientId.trim().length <= 128) {
        voterHash = await computeHash('isrozpis-voter-cid', `${academicYear}:${ipHash}:${clientId.trim()}`, salt);
    }

    return { voterHash, ipHash, hasVerifiedKey };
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
    { academicYear, voterHash, ipHash, selections = [], trackedSubjects = [], hasVerifiedKey = false, now = Date.now() }
) {
    if (!db || !voterHash) {
        return { accepted: 0, deleted: 0, skippedByIpCap: 0, skippedByLimit: 0 };
    }

    const maxVotersPerIp = hasVerifiedKey ? MAX_VOTERS_PER_IP_PER_SUBJECT_AUTH : MAX_VOTERS_PER_IP_PER_SUBJECT;
    const cleanTracked = Array.from(new Set((trackedSubjects || []).map(normalizeSubjectCode).filter(Boolean))).slice(
        0,
        MAX_SUBJECTS_PER_VOTER
    );

    const selectionMap = new Map();
    for (const item of Array.isArray(selections) ? selections : []) {
        const code = normalizeSubjectCode(item?.subjectCode);
        if (!code || selectionMap.has(code)) continue;
        const groupKey = normalizeSeminarGroupKey(item?.seminarGroup);
        selectionMap.set(code, groupKey);
        if (selectionMap.size >= MAX_SUBJECTS_PER_VOTER) break;
    }

    const existingRes = await db
        .prepare('SELECT subject_code FROM seminar_interest WHERE academic_year = ? AND voter_hash = ?')
        .bind(academicYear, voterHash)
        .all();
    const existingSubjects = new Set((existingRes?.results || []).map((r) => r.subject_code));

    let accepted = 0;
    let deleted = 0;
    let skippedByIpCap = 0;
    let skippedByLimit = 0;

    for (const [code, groupKey] of selectionMap.entries()) {
        if (!groupKey) {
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
            if (otherCount >= maxVotersPerIp) {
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
            .bind(academicYear, code, voterHash, ipHash, groupKey, now)
            .run();
        existingSubjects.add(code);
        accepted += 1;
    }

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

export async function submitAndEvaluatePopularity(
    db,
    { academicYear, voterHash, ipHash, selections = [], trackedSubjects = [], hasVerifiedKey = false, now = Date.now() }
) {
    if (!db || !voterHash) {
        return { academicYear, items: [], limitedCount: 0 };
    }

    const maxProbesPerIp = hasVerifiedKey ? MAX_PROBES_PER_IP_24H_AUTH : MAX_PROBES_PER_IP_24H;
    const maxVotersPerIp = hasVerifiedKey ? MAX_VOTERS_PER_IP_PER_SUBJECT_AUTH : MAX_VOTERS_PER_IP_PER_SUBJECT;

    const cleanTracked = Array.from(new Set((trackedSubjects || []).map(normalizeSubjectCode).filter(Boolean))).slice(
        0,
        MAX_SUBJECTS_PER_VOTER
    );

    // Deduplikace: pro každý předmět bereme jen PRVNÍ uvedenou skupinu v požadavku
    // groupKey je UPPERCASE kvůli jednotnému počítání (MP810Zk/01 == MP810ZK/01)
    const selectionMap = new Map();
    for (const item of Array.isArray(selections) ? selections : []) {
        const code = normalizeSubjectCode(item?.subjectCode);
        if (!code || selectionMap.has(code)) continue;
        const displayGroup = normalizeSeminarGroup(item?.seminarGroup);
        if (!displayGroup) continue;
        selectionMap.set(code, { displayGroup, groupKey: displayGroup.toUpperCase() });
        if (selectionMap.size >= MAX_SUBJECTS_PER_VOTER) break;
    }

    const windowStart = now - PROBE_WINDOW_MS;

    const existingRes = await db
        .prepare('SELECT subject_code FROM seminar_interest WHERE academic_year = ? AND voter_hash = ?')
        .bind(academicYear, voterHash)
        .all();
    const existingSubjects = new Set((existingRes?.results || []).map((r) => r.subject_code));

    const items = [];
    let limitedCount = 0;

    for (const [code, { displayGroup, groupKey }] of selectionMap.entries()) {
        // 1. Zkontrolovat, jestli už tuto přesnou skupinu hlasující nekontroloval v posledních 24 h
        const seenRow = await db
            .prepare(
                `SELECT 1 AS ok
                 FROM seminar_probe_log
                 WHERE academic_year = ? AND subject_code = ? AND voter_hash = ? AND seminar_group = ? AND last_seen_at >= ?`
            )
            .bind(academicYear, code, voterHash, groupKey, windowStart)
            .first();

        const alreadyProbed = Boolean(seenRow?.ok);

        if (!alreadyProbed) {
            const voterCountRow = await db
                .prepare(
                    `SELECT COUNT(DISTINCT seminar_group) AS cnt
                     FROM seminar_probe_log
                     WHERE academic_year = ? AND subject_code = ? AND voter_hash = ? AND last_seen_at >= ?`
                )
                .bind(academicYear, code, voterHash, windowStart)
                .first();
            const voterDistinct = Number(voterCountRow?.cnt) || 0;

            if (voterDistinct >= MAX_PROBES_PER_VOTER_24H) {
                items.push({ subjectCode: code, seminarGroup: displayGroup, status: 'rate_limited', tier: null });
                limitedCount += 1;
                continue;
            }

            const ipCountRow = await db
                .prepare(
                    `SELECT COUNT(DISTINCT seminar_group) AS cnt
                     FROM seminar_probe_log
                     WHERE academic_year = ? AND subject_code = ? AND ip_hash = ? AND last_seen_at >= ?`
                )
                .bind(academicYear, code, ipHash, windowStart)
                .first();
            const ipDistinct = Number(ipCountRow?.cnt) || 0;

            if (ipDistinct >= maxProbesPerIp) {
                items.push({ subjectCode: code, seminarGroup: displayGroup, status: 'rate_limited', tier: null });
                limitedCount += 1;
                continue;
            }
        }

        // 2. Zapsat / obnovit stopu v seminar_probe_log (nikdy se nemaže při odebrání semináře)
        await db
            .prepare(
                `INSERT INTO seminar_probe_log (academic_year, subject_code, voter_hash, ip_hash, seminar_group, first_seen_at, last_seen_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?)
                 ON CONFLICT(academic_year, subject_code, voter_hash, seminar_group)
                 DO UPDATE SET ip_hash = excluded.ip_hash, last_seen_at = excluded.last_seen_at`
            )
            .bind(academicYear, code, voterHash, ipHash, groupKey, now, now)
            .run();

        // 3. Zapsat / aktualizovat hlas v seminar_interest
        const isNewSubjectForVoter = !existingSubjects.has(code);
        let canWriteVote = true;
        if (isNewSubjectForVoter && existingSubjects.size >= MAX_SUBJECTS_PER_VOTER) {
            canWriteVote = false;
        } else if (isNewSubjectForVoter) {
            const capRow = await db
                .prepare(
                    `SELECT COUNT(DISTINCT voter_hash) AS cnt
                     FROM seminar_interest
                     WHERE academic_year = ? AND subject_code = ? AND ip_hash = ? AND voter_hash != ?`
                )
                .bind(academicYear, code, ipHash, voterHash)
                .first();
            if ((Number(capRow?.cnt) || 0) >= maxVotersPerIp) {
                canWriteVote = false;
            }
        }

        if (canWriteVote) {
            await db
                .prepare(
                    `INSERT INTO seminar_interest (academic_year, subject_code, voter_hash, ip_hash, seminar_group, updated_at)
                     VALUES (?, ?, ?, ?, ?, ?)
                     ON CONFLICT(academic_year, subject_code, voter_hash)
                     DO UPDATE SET seminar_group = excluded.seminar_group, ip_hash = excluded.ip_hash, updated_at = excluded.updated_at`
                )
                .bind(academicYear, code, voterHash, ipHash, groupKey, now)
                .run();
            existingSubjects.add(code);
        }

        // 4. Načíst počet POUZE pro tuto jednu vybranou skupinu (case-insensitive via UPPER)
        const countRow = await db
            .prepare(
                `SELECT COUNT(*) AS cnt
                 FROM seminar_interest
                 WHERE academic_year = ? AND subject_code = ? AND UPPER(seminar_group) = ?`
            )
            .bind(academicYear, code, groupKey)
            .first();
        const cnt = Number(countRow?.cnt) || 0;

        items.push({
            subjectCode: code,
            seminarGroup: displayGroup,
            status: 'ok',
            tier: classifyTier(cnt)
        });
    }

    // 5. Odebrané semináře z varianty smazat z seminar_interest (ale NIKDY z seminar_probe_log)
    for (const code of cleanTracked) {
        if (!selectionMap.has(code) && existingSubjects.has(code)) {
            await db
                .prepare(
                    'DELETE FROM seminar_interest WHERE academic_year = ? AND subject_code = ? AND voter_hash = ?'
                )
                .bind(academicYear, code, voterHash)
                .run();
            existingSubjects.delete(code);
        }
    }

    return { academicYear, items, limitedCount };
}
