// Cloudflare Pages Functions — sdílená Fio API logika pro Tampon Counter a ověření VS.
// Pravidla:
// - Běžný counter se obnovuje STRIKTNĚ 1× za 30 minut (REFRESH_INTERVAL_MS).
// - Ochrana proti Fio rate-limitu (30 s): nikdy nevoláme Fio častěji než 1× za 45 s (FIO_MIN_GAP_MS).
// - Žádná jména ani čísla účtů dárců se nikde neukládají; pouze součty a SHA-256 hashe VS >= minUnlockCzk.

export const REFRESH_INTERVAL_MS = 30 * 60 * 1000;
export const FIO_MIN_GAP_MS = 45 * 1000;
export const CACHE_KEY = 'fio_cache_v2';

export function normalizeVs(raw) {
    const digits = String(raw ?? '').replace(/\D/g, '').replace(/^0+/, '');
    return digits;
}

export async function hashVs(vs) {
    const norm = normalizeVs(vs);
    if (!norm) return '';
    const data = new TextEncoder().encode(`isrozpis-pink-key:${norm}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

export const hashKey = hashVs;

export function parseFioTransactions(json, { minUnlockCzk = 100 } = {}) {
    const rows = json?.accountStatement?.transactionList?.transaction;
    if (!Array.isArray(rows)) {
        return { totalRaisedCzk: 0, donorsCount: 0, qualifyingVsList: [] };
    }

    let total = 0;
    let donorsCount = 0;
    const vsTotals = new Map();

    for (const tx of rows) {
        const amount = Number(tx?.column1?.value);
        const currency = tx?.column14?.value || 'CZK';
        if (!Number.isFinite(amount) || amount <= 0 || currency !== 'CZK') continue;

        total += amount;
        donorsCount += 1;

        const vs = normalizeVs(tx?.column5?.value);
        if (vs) {
            vsTotals.set(vs, (vsTotals.get(vs) || 0) + amount);
        }
    }

    const qualifyingVsList = [];
    for (const [vs, sum] of vsTotals.entries()) {
        if (sum >= minUnlockCzk) {
            qualifyingVsList.push(vs);
        }
    }

    return {
        totalRaisedCzk: Math.round(total * 100) / 100,
        donorsCount,
        qualifyingVsList
    };
}

function formatDateYmd(ms) {
    const d = new Date(ms);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

export async function getTamponSnapshot(
    env,
    { allowOnDemandRefresh = false, now = Date.now(), fetchImpl = fetch } = {}
) {
    const token = env?.FIO_API_TOKEN || '';
    const accountNumber = env?.TAMPON_ACCOUNT || '';
    const startDate = env?.FIO_START_DATE || '2026-09-01';
    const minUnlockCzk = Number(env?.THEME_UNLOCK_MIN_CZK) || 100;
    const kv = env?.TAMPON_KV || null;

    if (!token) {
        return {
            configured: false,
            mode: 'unconfigured',
            accountNumber,
            totalRaisedCzk: 0,
            donorsCount: 0,
            unlockedVsHashes: [],
            syncedAt: null,
            nextRefreshAt: null,
            lastAttemptAt: 0,
            refreshIntervalMinutes: 30,
            retryAfterSeconds: 0
        };
    }

    let cache = null;
    if (kv && typeof kv.get === 'function') {
        try {
            cache = await kv.get(CACHE_KEY, 'json');
        } catch {
            cache = null;
        }
    }

    const lastSyncedMs = cache?.syncedAt ? new Date(cache.syncedAt).getTime() : 0;
    const lastAttemptMs = Number(cache?.lastAttemptAt) || 0;
    const isStale30m = !lastSyncedMs || now - lastSyncedMs >= REFRESH_INTERVAL_MS;
    const canHitFio = now - lastAttemptMs >= FIO_MIN_GAP_MS;

    const shouldFetch = allowOnDemandRefresh
        ? canHitFio && (!lastSyncedMs || now - lastSyncedMs >= FIO_MIN_GAP_MS)
        : isStale30m && canHitFio;

    if (!shouldFetch) {
        const retryAfterSeconds = !canHitFio
            ? Math.max(1, Math.ceil((FIO_MIN_GAP_MS - (now - lastAttemptMs)) / 1000))
            : 0;
        return {
            configured: true,
            mode: 'cached',
            accountNumber,
            totalRaisedCzk: Number(cache?.totalRaisedCzk) || 0,
            donorsCount: Number(cache?.donorsCount) || 0,
            unlockedVsHashes: Array.isArray(cache?.unlockedVsHashes) ? cache.unlockedVsHashes : [],
            syncedAt: cache?.syncedAt || null,
            nextRefreshAt: lastSyncedMs ? new Date(lastSyncedMs + REFRESH_INTERVAL_MS).toISOString() : null,
            lastAttemptAt: lastAttemptMs,
            refreshIntervalMinutes: 30,
            retryAfterSeconds
        };
    }

    const endDate = formatDateYmd(now);
    const url = `https://fioapi.fio.cz/v1/rest/periods/${encodeURIComponent(token)}/${startDate}/${endDate}/transactions.json`;

    try {
        const res = await fetchImpl(url, {
            method: 'GET',
            headers: { Accept: 'application/json' }
        });

        if (!res.ok) {
            const fallback = {
                configured: true,
                accountNumber,
                totalRaisedCzk: Number(cache?.totalRaisedCzk) || 0,
                donorsCount: Number(cache?.donorsCount) || 0,
                unlockedVsHashes: Array.isArray(cache?.unlockedVsHashes) ? cache.unlockedVsHashes : [],
                syncedAt: cache?.syncedAt || null,
                nextRefreshAt: lastSyncedMs ? new Date(lastSyncedMs + REFRESH_INTERVAL_MS).toISOString() : null,
                lastAttemptAt: now,
                lastError: `HTTP ${res.status}`,
                refreshIntervalMinutes: 30
            };
            if (kv && typeof kv.put === 'function') {
                await kv.put(CACHE_KEY, JSON.stringify(fallback));
            }
            return {
                ...fallback,
                mode: res.status === 409 ? 'rate_limited_cached' : 'error_cached',
                retryAfterSeconds: res.status === 409 ? 45 : 0
            };
        }

        const json = await res.json();
        const parsed = parseFioTransactions(json, { minUnlockCzk });
        const hashes = [];
        for (const vs of parsed.qualifyingVsList) {
            const h = await hashVs(vs);
            if (h) hashes.push(h);
        }

        const updated = {
            configured: true,
            accountNumber,
            totalRaisedCzk: parsed.totalRaisedCzk,
            donorsCount: parsed.donorsCount,
            unlockedVsHashes: hashes,
            syncedAt: new Date(now).toISOString(),
            nextRefreshAt: new Date(now + REFRESH_INTERVAL_MS).toISOString(),
            lastAttemptAt: now,
            refreshIntervalMinutes: 30
        };

        if (kv && typeof kv.put === 'function') {
            await kv.put(CACHE_KEY, JSON.stringify(updated));
        }

        return {
            ...updated,
            mode: 'fresh',
            retryAfterSeconds: 0
        };
    } catch {
        const fallback = {
            configured: true,
            accountNumber,
            totalRaisedCzk: Number(cache?.totalRaisedCzk) || 0,
            donorsCount: Number(cache?.donorsCount) || 0,
            unlockedVsHashes: Array.isArray(cache?.unlockedVsHashes) ? cache.unlockedVsHashes : [],
            syncedAt: cache?.syncedAt || null,
            nextRefreshAt: lastSyncedMs ? new Date(lastSyncedMs + REFRESH_INTERVAL_MS).toISOString() : null,
            lastAttemptAt: now,
            lastError: 'network_error',
            refreshIntervalMinutes: 30
        };
        if (kv && typeof kv.put === 'function') {
            await kv.put(CACHE_KEY, JSON.stringify(fallback));
        }
        return {
            ...fallback,
            mode: 'error_cached',
            retryAfterSeconds: 0
        };
    }
}
