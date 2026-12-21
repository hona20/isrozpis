import test from 'node:test';
import assert from 'node:assert/strict';
import {
    parseFioTransactions,
    getTamponSnapshot,
    hashVs,
    REFRESH_INTERVAL_MS,
    FIO_MIN_GAP_MS
} from '../functions/api/_fio.js';
import { onRequestPost as verifyDonationPost } from '../functions/api/verify-donation.js';

function createMemoryKv() {
    const store = new Map();
    return {
        async get(key, type) {
            const val = store.get(key);
            if (!val) return null;
            return type === 'json' ? JSON.parse(val) : val;
        },
        async put(key, value) {
            store.set(key, value);
        }
    };
}

const SAMPLE_FIO = {
    accountStatement: {
        transactionList: {
            transaction: [
                { column1: { value: 150 }, column5: { value: '77001122' }, column14: { value: 'CZK' } },
                { column1: { value: 50 }, column5: { value: '77003344' }, column14: { value: 'CZK' } },
                { column1: { value: -1000 }, column5: { value: '999999' }, column14: { value: 'CZK' } },
                { column1: { value: 25 }, column5: { value: '77005566' }, column14: { value: 'EUR' } },
                { column1: { value: 60 }, column5: { value: '77007788' }, column14: { value: 'CZK' } },
                { column1: { value: 40 }, column5: { value: '77007788' }, column14: { value: 'CZK' } }
            ]
        }
    }
};

test('parseFioTransactions counts only incoming CZK and sums split VS donations', () => {
    const parsed = parseFioTransactions(SAMPLE_FIO, { minUnlockCzk: 100 });
    assert.equal(parsed.totalRaisedCzk, 300); // 150 + 50 + 60 + 40
    assert.equal(parsed.donorsCount, 4);
    assert.deepEqual(parsed.qualifyingVsList.sort(), ['77001122', '77007788']);
});

test('getTamponSnapshot refreshes strictly once per 30 minutes for counter', async () => {
    const kv = createMemoryKv();
    let calls = 0;
    const mockFetch = async () => {
        calls += 1;
        return new Response(JSON.stringify(SAMPLE_FIO), { status: 200 });
    };
    const env = { FIO_API_TOKEN: 'dummy-token', TAMPON_KV: kv, TAMPON_ACCOUNT: '2000000000/2010' };
    const t0 = Date.UTC(2026, 9, 1, 12, 0, 0);

    const s1 = await getTamponSnapshot(env, { allowOnDemandRefresh: false, now: t0, fetchImpl: mockFetch });
    assert.equal(calls, 1);
    assert.equal(s1.mode, 'fresh');
    assert.equal(s1.totalRaisedCzk, 300);
    assert.ok(s1.unlockedVsHashes.includes(await hashVs('77001122')));

    // O 29 minut později: nesmí volat Fio!
    const s2 = await getTamponSnapshot(env, {
        allowOnDemandRefresh: false,
        now: t0 + REFRESH_INTERVAL_MS - 60_000,
        fetchImpl: mockFetch
    });
    assert.equal(calls, 1);
    assert.equal(s2.mode, 'cached');

    // Přesně za 30 minut: obnoví!
    const s3 = await getTamponSnapshot(env, {
        allowOnDemandRefresh: false,
        now: t0 + REFRESH_INTERVAL_MS,
        fetchImpl: mockFetch
    });
    assert.equal(calls, 2);
    assert.equal(s3.mode, 'fresh');
});

test('getTamponSnapshot respects 45s rate limit and handles HTTP 409 gracefully', async () => {
    const kv = createMemoryKv();
    let calls = 0;
    const mockFetch = async () => {
        calls += 1;
        if (calls === 1) return new Response(JSON.stringify(SAMPLE_FIO), { status: 200 });
        return new Response('Conflict', { status: 409 });
    };
    const env = { FIO_API_TOKEN: 'dummy-token', TAMPON_KV: kv };
    const t0 = Date.UTC(2026, 9, 1, 12, 0, 0);

    await getTamponSnapshot(env, { allowOnDemandRefresh: true, now: t0, fetchImpl: mockFetch });
    assert.equal(calls, 1);

    // Za 10 s: stále zablokováno 45s ochranou
    const blocked = await getTamponSnapshot(env, { allowOnDemandRefresh: true, now: t0 + 10_000, fetchImpl: mockFetch });
    assert.equal(calls, 1);
    assert.ok(blocked.retryAfterSeconds > 0);

    // Za 46 s: zavolá, dostane 409, ale zachová předchozí součet 300 Kč
    const fallback = await getTamponSnapshot(env, {
        allowOnDemandRefresh: true,
        now: t0 + FIO_MIN_GAP_MS + 1000,
        fetchImpl: mockFetch
    });
    assert.equal(calls, 2);
    assert.equal(fallback.mode, 'rate_limited_cached');
    assert.equal(fallback.totalRaisedCzk, 300);
});

test('verify-donation accepts only 64-hex SHA-256 keyHash and matches Fio VS hash', async () => {
    const kv = createMemoryKv();
    const mockFetch = async () => new Response(JSON.stringify(SAMPLE_FIO), { status: 200 });
    const env = { FIO_API_TOKEN: 'dummy-token', TAMPON_KV: kv };
    await getTamponSnapshot(env, { allowOnDemandRefresh: true, now: Date.now(), fetchImpl: mockFetch });

    // Odmítne surové UČO / VS místo hashe
    const badRes = await verifyDonationPost({
        env,
        request: new Request('https://isrozpis.cz/api/verify-donation', {
            method: 'POST',
            body: JSON.stringify({ keyHash: '77001122' })
        })
    });
    assert.equal(badRes.status, 400);

    // Přijme odpovídající SHA-256 hash s prefixem isrozpis-pink-key:
    const goodHash = await hashVs('77001122');
    const okRes = await verifyDonationPost({
        env,
        request: new Request('https://isrozpis.cz/api/verify-donation', {
            method: 'POST',
            body: JSON.stringify({ keyHash: goodHash })
        })
    });
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.equal(okBody.unlocked, true);
});

test('getTamponSnapshot returns clean unconfigured state without token', async () => {
    const snap = await getTamponSnapshot({}, { allowOnDemandRefresh: false });
    assert.equal(snap.configured, false);
    assert.equal(snap.mode, 'unconfigured');
    assert.equal(snap.refreshIntervalMinutes, 30);
});

test('parseFioTransactions skips excluded transaction IDs (column22.value)', () => {
    const fio = {
        accountStatement: {
            transactionList: {
                transaction: [
                    { column22: { value: 999001 }, column1: { value: 100 }, column5: { value: '77009988' }, column14: { value: 'CZK' } },
                    { column22: { value: 999002 }, column1: { value: -100 }, column5: { value: '' }, column14: { value: 'CZK' } },
                    { column22: { value: 999003 }, column1: { value: 250 }, column5: { value: '77001122' }, column14: { value: 'CZK' } }
                ]
            }
        }
    };
    const parsed = parseFioTransactions(fio, { minUnlockCzk: 100, excludeTxIds: ['999001'] });
    assert.equal(parsed.totalRaisedCzk, 250);
    assert.equal(parsed.donorsCount, 1);
    assert.deepEqual(parsed.qualifyingVsList, ['77001122']);
});

test('FIO_EXCLUDE_TX_IDS excludes test payment while BONUS_UNLOCK_KEY_HASHES keeps hash unlocked', async () => {
    const kv = createMemoryKv();
    const bonusHash = await hashVs('77009988');
    const otherHash = '0'.repeat(64);
    const fio = {
        accountStatement: {
            transactionList: {
                transaction: [
                    { column22: { value: 999001 }, column1: { value: 100 }, column5: { value: '77009988' }, column14: { value: 'CZK' } },
                    { column22: { value: 999002 }, column1: { value: -100 }, column5: { value: '' }, column14: { value: 'CZK' } }
                ]
            }
        }
    };
    const mockFetch = async () => new Response(JSON.stringify(fio), { status: 200 });
    const env = {
        FIO_API_TOKEN: 'dummy-token',
        TAMPON_KV: kv,
        FIO_EXCLUDE_TX_IDS: '999001',
        BONUS_UNLOCK_KEY_HASHES: ` ${bonusHash.toUpperCase()} , invalid-hash `
    };

    const snap = await getTamponSnapshot(env, { allowOnDemandRefresh: true, now: Date.now(), fetchImpl: mockFetch });
    assert.equal(snap.totalRaisedCzk, 0);
    assert.equal(snap.donorsCount, 0);
    assert.ok(snap.unlockedVsHashes.includes(bonusHash));
    assert.equal(snap.unlockedVsHashes.length, 1);

    // Cache in KV keeps only Fio-derived hashes (not bonusHash), while verify-donation still unlocks it
    const cachedRaw = await kv.get('fio_cache_v2', 'json');
    assert.deepEqual(cachedRaw.unlockedVsHashes, []);

    const okRes = await verifyDonationPost({
        env,
        request: new Request('https://isrozpis.cz/api/verify-donation', {
            method: 'POST',
            body: JSON.stringify({ keyHash: bonusHash })
        })
    });
    assert.equal(okRes.status, 200);
    assert.equal((await okRes.json()).unlocked, true);

    const noRes = await verifyDonationPost({
        env,
        request: new Request('https://isrozpis.cz/api/verify-donation', {
            method: 'POST',
            body: JSON.stringify({ keyHash: otherHash })
        })
    });
    assert.equal(noRes.status, 200);
    assert.equal((await noRes.json()).unlocked, false);
});
