import test from 'node:test';
import assert from 'node:assert/strict';
import {
    MAX_VOTERS_PER_IP_PER_SUBJECT,
    applyVotes,
    deriveIdentifiers,
    fetchAggregation,
    normalizeSubjectCode
} from '../functions/api/_popularity.js';

function createMemoryD1() {
    const rows = new Map(); // key = `${year}|${subject}|${voter}`
    const makeKey = (y, s, v) => `${y}|${s}|${v}`;

    return {
        rows,
        prepare(sql) {
            const normSql = sql.replace(/\s+/g, ' ').trim();
            return {
                bind(...params) {
                    return {
                        async all() {
                            if (normSql.includes('SELECT subject_code FROM seminar_interest')) {
                                const [year, voter] = params;
                                const results = [];
                                for (const r of rows.values()) {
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
                                for (const r of rows.values()) {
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
                            if (normSql.includes('COUNT(DISTINCT voter_hash)')) {
                                const [year, code, ipHash, voterHash] = params;
                                const seen = new Set();
                                for (const r of rows.values()) {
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
                            if (normSql.startsWith('INSERT INTO seminar_interest')) {
                                const [year, code, voter, ipHash, group, updatedAt] = params;
                                rows.set(makeKey(year, code, voter), {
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
                                rows.delete(makeKey(year, code, voter));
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

    // Změna skupiny přepíše hlas (nezdvojí!)
    await applyVotes(db, {
        academicYear: '2026/2027',
        ...id1,
        trackedSubjects: ['MP803Z'],
        selections: [{ subjectCode: 'MP803Z', seminarGroup: 'MP803Z/02' }]
    });
    agg = await fetchAggregation(db, '2026/2027', ['MP803Z']);
    assert.deepEqual(agg.subjects.MP803Z, { total: 1, groups: { 'MP803Z/02': 1 } });

    // Izolace pro jiný akademický rok
    const aggOtherYear = await fetchAggregation(db, '2027/2028', ['MP803Z']);
    assert.deepEqual(aggOtherYear.subjects.MP803Z, { total: 0, groups: {} });

    // Odznačení semináře smaže hlas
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
