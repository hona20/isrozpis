import test from 'node:test';
import assert from 'node:assert/strict';
import {
    MAX_PROBES_PER_IP_24H,
    MAX_PROBES_PER_VOTER_24H,
    MAX_VOTERS_PER_IP_PER_SUBJECT,
    PROBE_WINDOW_MS,
    applyVotes,
    classifyTier,
    deriveIdentifiers,
    fetchAggregation,
    normalizeSubjectCode,
    submitAndEvaluatePopularity
} from '../functions/api/_popularity.js';
import { onRequestGet as popularityGet, onRequestPost as popularityPost } from '../functions/api/popularity.js';

function createMemoryD1() {
    const interest = new Map(); // key = `${year}|${subject}|${voter}`
    const probes = new Map(); // key = `${year}|${subject}|${voter}|${group}`
    const makeInterestKey = (y, s, v) => `${y}|${s}|${v}`;
    const makeProbeKey = (y, s, v, g) => `${y}|${s}|${v}|${g}`;

    return {
        rows: interest,
        probes,
        prepare(sql) {
            const normSql = sql.replace(/\s+/g, ' ').trim();
            return {
                bind(...params) {
                    return {
                        async all() {
                            if (normSql.includes('SELECT subject_code FROM seminar_interest')) {
                                const [year, voter] = params;
                                const results = [];
                                for (const r of interest.values()) {
                                    if (r.academic_year === year && r.voter_hash === voter) {
                                        results.push({ subject_code: r.subject_code });
                                    }
                                }
                                return { results };
                            }
                            if (normSql.includes('GROUP BY subject_code, seminar_group')) {
                                const [year, ...codes] = params;
                                const codeSet = new Set(codes);
                                const counts = new Map();
                                for (const r of interest.values()) {
                                    if (r.academic_year === year && codeSet.has(r.subject_code)) {
                                        const k = `${r.subject_code}|${r.seminar_group}`;
                                        counts.set(k, (counts.get(k) || 0) + 1);
                                    }
                                }
                                const results = [];
                                for (const [k, cnt] of counts.entries()) {
                                    const [subject_code, seminar_group] = k.split('|');
                                    results.push({ subject_code, seminar_group, cnt });
                                }
                                return { results };
                            }
                            throw new Error('Unhandled all SQL: ' + normSql);
                        },
                        async first() {
                            if (normSql.includes('SELECT 1 AS ok FROM seminar_probe_log')) {
                                const [year, code, voter, group, windowStart] = params;
                                const row = probes.get(makeProbeKey(year, code, voter, group));
                                return row && row.last_seen_at >= windowStart ? { ok: 1 } : null;
                            }
                            if (normSql.includes('SELECT COUNT(DISTINCT seminar_group) AS cnt FROM seminar_probe_log WHERE academic_year = ? AND subject_code = ? AND voter_hash = ?')) {
                                const [year, code, voter, windowStart] = params;
                                const seen = new Set();
                                for (const r of probes.values()) {
                                    if (
                                        r.academic_year === year &&
                                        r.subject_code === code &&
                                        r.voter_hash === voter &&
                                        r.last_seen_at >= windowStart
                                    ) {
                                        seen.add(r.seminar_group);
                                    }
                                }
                                return { cnt: seen.size };
                            }
                            if (normSql.includes('SELECT COUNT(DISTINCT seminar_group) AS cnt FROM seminar_probe_log WHERE academic_year = ? AND subject_code = ? AND ip_hash = ?')) {
                                const [year, code, ipHash, windowStart] = params;
                                const seen = new Set();
                                for (const r of probes.values()) {
                                    if (
                                        r.academic_year === year &&
                                        r.subject_code === code &&
                                        r.ip_hash === ipHash &&
                                        r.last_seen_at >= windowStart
                                    ) {
                                        seen.add(r.seminar_group);
                                    }
                                }
                                return { cnt: seen.size };
                            }
                            if (normSql.includes('SELECT COUNT(*) AS cnt FROM seminar_interest WHERE academic_year = ? AND subject_code = ? AND UPPER(seminar_group) = ?') || normSql.includes('SELECT COUNT(*) AS cnt FROM seminar_interest WHERE academic_year = ? AND subject_code = ? AND seminar_group = ?')) {
                                const [year, code, group] = params;
                                let cnt = 0;
                                for (const r of interest.values()) {
                                    if (r.academic_year === year && r.subject_code === code && r.seminar_group.toUpperCase() === String(group).toUpperCase()) {
                                        cnt += 1;
                                    }
                                }
                                return { cnt };
                            }
                            if (normSql.includes('COUNT(DISTINCT voter_hash)')) {
                                const [year, code, ipHash, voterHash] = params;
                                const seen = new Set();
                                for (const r of interest.values()) {
                                    if (
                                        r.academic_year === year &&
                                        r.subject_code === code &&
                                        r.ip_hash === ipHash &&
                                        r.voter_hash !== voterHash
                                    ) {
                                        seen.add(r.voter_hash);
                                    }
                                }
                                return { cnt: seen.size };
                            }
                            throw new Error('Unhandled first SQL: ' + normSql);
                        },
                        async run() {
                            if (normSql.startsWith('INSERT INTO seminar_probe_log')) {
                                const [year, code, voter, ipHash, group, firstSeen, lastSeen] = params;
                                const key = makeProbeKey(year, code, voter, group);
                                const existing = probes.get(key);
                                probes.set(key, {
                                    academic_year: year,
                                    subject_code: code,
                                    voter_hash: voter,
                                    ip_hash: ipHash,
                                    seminar_group: group,
                                    first_seen_at: existing ? existing.first_seen_at : firstSeen,
                                    last_seen_at: lastSeen
                                });
                                return { success: true };
                            }
                            if (normSql.startsWith('INSERT INTO seminar_interest')) {
                                const [year, code, voter, ipHash, group, updatedAt] = params;
                                interest.set(makeInterestKey(year, code, voter), {
                                    academic_year: year,
                                    subject_code: code,
                                    voter_hash: voter,
                                    ip_hash: ipHash,
                                    seminar_group: group,
                                    updated_at: updatedAt
                                });
                                return { success: true };
                            }
                            if (normSql.startsWith('DELETE FROM seminar_interest')) {
                                const [year, code, voter] = params;
                                interest.delete(makeInterestKey(year, code, voter));
                                return { success: true };
                            }
                            throw new Error('Unhandled run SQL: ' + normSql);
                        }
                    };
                }
            };
        }
    };
}

test('normalizeSubjectCode validates and uppercases codes', () => {
    assert.equal(normalizeSubjectCode('mp803z'), 'MP803Z');
    assert.equal(normalizeSubjectCode('BSS101'), 'BSS101');
    assert.equal(normalizeSubjectCode('a'), null);
    assert.equal(normalizeSubjectCode('DROP TABLE;--'), null);
});

test('GET /api/popularity returns HTTP 405 to block scraping', async () => {
    const res = await popularityGet();
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('Allow'), 'POST');
});

test('classifyTier maps counts against default capacity without exposing numbers', () => {
    assert.equal(classifyTier(0), 'low');
    assert.equal(classifyTier(11), 'low');
    assert.equal(classifyTier(12), 'medium');
    assert.equal(classifyTier(18), 'high');
    assert.equal(classifyTier(24), 'full');
    assert.equal(classifyTier(40), 'full');
});

test('applyVotes enforces 1 vote per subject per year, overwrite and delete', async () => {
    const db = createMemoryD1();
    const id1 = await deriveIdentifiers({ clientId: 'client-12345', ip: '1.2.3.4', academicYear: '2026/2027', salt: 's' });

    await applyVotes(db, {
        academicYear: '2026/2027',
        ...id1,
        trackedSubjects: ['MP803Z'],
        selections: [{ subjectCode: 'MP803Z', seminarGroup: 'MP803Z/01' }]
    });
    let agg = await fetchAggregation(db, '2026/2027', ['MP803Z']);
    assert.deepEqual(agg.subjects.MP803Z, { total: 1, groups: { 'MP803Z/01': 1 } });

    await applyVotes(db, {
        academicYear: '2026/2027',
        ...id1,
        trackedSubjects: ['MP803Z'],
        selections: [{ subjectCode: 'MP803Z', seminarGroup: 'MP803Z/02' }]
    });
    agg = await fetchAggregation(db, '2026/2027', ['MP803Z']);
    assert.deepEqual(agg.subjects.MP803Z, { total: 1, groups: { 'MP803Z/02': 1 } });

    await applyVotes(db, {
        academicYear: '2026/2027',
        ...id1,
        trackedSubjects: ['MP803Z'],
        selections: []
    });
    agg = await fetchAggregation(db, '2026/2027', ['MP803Z']);
    assert.deepEqual(agg.subjects.MP803Z, { total: 0, groups: {} });
});

test('applyVotes caps unique voters per IP per subject against spam', async () => {
    const db = createMemoryD1();
    const sharedIp = '198.51.100.10';

    for (let i = 1; i <= MAX_VOTERS_PER_IP_PER_SUBJECT + 3; i++) {
        const ids = await deriveIdentifiers({
            clientId: `spam-client-${i}-abcdef`,
            ip: sharedIp,
            academicYear: '2026/2027',
            salt: 'test-salt'
        });
        await applyVotes(db, {
            academicYear: '2026/2027',
            ...ids,
            trackedSubjects: ['MP803Z'],
            selections: [{ subjectCode: 'MP803Z', seminarGroup: 'MP803Z/01' }]
        });
    }

    const agg = await fetchAggregation(db, '2026/2027', ['MP803Z']);
    assert.equal(agg.subjects.MP803Z.total, MAX_VOTERS_PER_IP_PER_SUBJECT);
    assert.equal(JSON.stringify(agg).includes('voter_hash'), false);
    assert.equal(JSON.stringify(agg).includes('ip_hash'), false);
});

test('submitAndEvaluatePopularity allows repeat same-group checks, caps at 3 distinct groups/24h, preserves probe log on delete, and resets after 24h', async () => {
    const db = createMemoryD1();
    const t0 = Date.UTC(2026, 11, 21, 10, 0, 0);
    const voter = await deriveIdentifiers({ clientId: 'student-abcdef12', ip: '203.0.113.5', academicYear: '2026/2027', salt: 's' });

    // Opakované klikání na stejnou skupinu limit nečerpá
    for (let i = 0; i < 4; i++) {
        const r = await submitAndEvaluatePopularity(db, {
            academicYear: '2026/2027',
            ...voter,
            trackedSubjects: ['MP810ZK'],
            selections: [{ subjectCode: 'MP810ZK', seminarGroup: 'MP810Zk/01' }],
            now: t0 + i * 1000
        });
        assert.equal(r.items[0].status, 'ok');
        assert.equal(r.items[0].tier, 'low');
        assert.equal(r.limitedCount, 0);
        // Nesmí unikat žádná čísla ani hashe
        const raw = JSON.stringify(r);
        assert.equal(raw.includes('voter_hash'), false);
        assert.equal(raw.includes('ip_hash'), false);
        assert.equal(raw.includes('"cnt"'), false);
        assert.equal(raw.includes('"total"'), false);
        assert.equal(raw.includes('"groups"'), false);
    }

    // 2. a 3. různá skupina ještě projde
    const r2 = await submitAndEvaluatePopularity(db, {
        academicYear: '2026/2027',
        ...voter,
        trackedSubjects: ['MP810ZK'],
        selections: [{ subjectCode: 'MP810ZK', seminarGroup: 'MP810Zk/02' }],
        now: t0 + 10_000
    });
    assert.equal(r2.items[0].status, 'ok');

    // Odebrání semináře smaže hlas z seminar_interest, ale nesmí smazat probe log!
    await submitAndEvaluatePopularity(db, {
        academicYear: '2026/2027',
        ...voter,
        trackedSubjects: ['MP810ZK'],
        selections: [],
        now: t0 + 12_000
    });
    assert.equal(db.rows.size, 0);
    assert.equal(db.probes.size, 2);

    const r3 = await submitAndEvaluatePopularity(db, {
        academicYear: '2026/2027',
        ...voter,
        trackedSubjects: ['MP810ZK'],
        selections: [{ subjectCode: 'MP810ZK', seminarGroup: 'MP810Zk/03' }],
        now: t0 + 15_000
    });
    assert.equal(r3.items[0].status, 'ok');
    assert.equal(MAX_PROBES_PER_VOTER_24H, 3);

    // 4. různá skupina do 24 h je zablokovaná a nesmí přepsat 3. hlas
    const r4 = await submitAndEvaluatePopularity(db, {
        academicYear: '2026/2027',
        ...voter,
        trackedSubjects: ['MP810ZK'],
        selections: [{ subjectCode: 'MP810ZK', seminarGroup: 'MP810Zk/04' }],
        now: t0 + 20_000
    });
    assert.equal(r4.items[0].status, 'rate_limited');
    assert.equal(r4.items[0].tier, null);
    assert.equal(r4.limitedCount, 1);
    assert.equal(db.rows.get(`2026/2027|MP810ZK|${voter.voterHash}`).seminar_group, 'MP810ZK/03');

    // Po uplynutí 24 h se kvóta uvolní
    const r5 = await submitAndEvaluatePopularity(db, {
        academicYear: '2026/2027',
        ...voter,
        trackedSubjects: ['MP810ZK'],
        selections: [{ subjectCode: 'MP810ZK', seminarGroup: 'MP810Zk/04' }],
        now: t0 + PROBE_WINDOW_MS + 30_000
    });
    assert.equal(r5.items[0].status, 'ok');
});

test('submitAndEvaluatePopularity blocks incognito probing via per-IP 24h cap and ignores extra groups for same subject in one POST', async () => {
    const db = createMemoryD1();
    const t0 = Date.UTC(2026, 11, 21, 12, 0, 0);
    const sharedIp = '198.51.100.77';

    // Více skupin stejného předmětu v jednom POSTu: vyhodnotí se jen první
    const single = await deriveIdentifiers({ clientId: 'multi-probe-1234', ip: sharedIp, academicYear: '2026/2027', salt: 's' });
    const multiRes = await submitAndEvaluatePopularity(db, {
        academicYear: '2026/2027',
        ...single,
        trackedSubjects: ['MP810ZK'],
        selections: [
            { subjectCode: 'MP810ZK', seminarGroup: 'MP810Zk/01' },
            { subjectCode: 'MP810ZK', seminarGroup: 'MP810Zk/02' },
            { subjectCode: 'MP810ZK', seminarGroup: 'MP810Zk/03' }
        ],
        now: t0
    });
    assert.equal(multiRes.items.length, 1);
    assert.equal(multiRes.items[0].seminarGroup, 'MP810Zk/01');

    // Další "anonymní" identity ze stejné IP zkusí proklikat 1..10
    let okCount = 1; // 01 už prošla
    let blockedCount = 0;
    for (let g = 2; g <= MAX_PROBES_PER_IP_24H + 3; g++) {
        const fakeVoter = await deriveIdentifiers({
            clientId: `incognito-${g}-abcdef`,
            ip: sharedIp,
            academicYear: '2026/2027',
            salt: 's'
        });
        const res = await submitAndEvaluatePopularity(db, {
            academicYear: '2026/2027',
            ...fakeVoter,
            trackedSubjects: ['MP810ZK'],
            selections: [{ subjectCode: 'MP810ZK', seminarGroup: `MP810Zk/${String(g).padStart(2, '0')}` }],
            now: t0 + g * 1000
        });
        if (res.items[0].status === 'ok') okCount += 1;
        if (res.items[0].status === 'rate_limited') blockedCount += 1;
    }

    assert.equal(okCount, MAX_PROBES_PER_IP_24H);
    assert.ok(blockedCount >= 3);
});

test('POST /api/popularity enforces Origin (403) and JSON Content-Type (415)', async () => {
    const orgRes = await popularityPost({
        env: {},
        request: new Request('https://isrozpis.cz/api/popularity', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
            body: '{}'
        })
    });
    assert.equal(orgRes.status, 403);

    const ctRes = await popularityPost({
        env: {},
        request: new Request('https://isrozpis.cz/api/popularity', {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: '{}'
        })
    });
    assert.equal(ctRes.status, 415);
});

test('submitAndEvaluatePopularity normalizes seminarGroup case and raises IP cap for verified keyHash', async () => {
    const db = createMemoryD1();
    const t0 = Date.UTC(2026, 11, 21, 14, 0, 0);
    const sharedIp = '198.51.100.88';

    // MP810Zk/01 a MP810ZK/01 se počítají jako stejná skupina
    const v1 = await deriveIdentifiers({ keyHash: 'a'.repeat(64), ip: sharedIp, academicYear: '2026/2027', salt: 's' });
    const v2 = await deriveIdentifiers({ keyHash: 'b'.repeat(64), ip: sharedIp, academicYear: '2026/2027', salt: 's' });
    await submitAndEvaluatePopularity(db, {
        academicYear: '2026/2027',
        ...v1,
        trackedSubjects: ['MP810ZK'],
        selections: [{ subjectCode: 'MP810ZK', seminarGroup: 'MP810Zk/01' }],
        now: t0
    });
    await submitAndEvaluatePopularity(db, {
        academicYear: '2026/2027',
        ...v2,
        trackedSubjects: ['MP810ZK'],
        selections: [{ subjectCode: 'MP810ZK', seminarGroup: 'MP810ZK/01' }],
        now: t0 + 1000
    });
    assert.equal(db.probes.size, 2);
    const keys = new Set(Array.from(db.rows.values()).map((r) => r.seminar_group));
    assert.deepEqual(Array.from(keys), ['MP810ZK/01']);

    // Ověřený keyHash může sdílet campus IP až do 18 různých skupin za 24 h
    let ok = 1; // 01 už existuje
    for (let g = 2; g <= 10; g++) {
        const vx = await deriveIdentifiers({
            keyHash: g.toString(16).padStart(64, 'c'),
            ip: sharedIp,
            academicYear: '2026/2027',
            salt: 's'
        });
        const res = await submitAndEvaluatePopularity(db, {
            academicYear: '2026/2027',
            ...vx,
            trackedSubjects: ['MP810ZK'],
            selections: [{ subjectCode: 'MP810ZK', seminarGroup: `MP810Zk/${String(g).padStart(2, '0')}` }],
            now: t0 + g * 1000
        });
        if (res.items[0].status === 'ok') ok += 1;
    }
    assert.equal(ok, 10);
});
