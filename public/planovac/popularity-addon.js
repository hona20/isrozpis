// Volitelná funkce „Oblíbenost seminářů“ (ve výchozím nastavení vypnutá).
// Dokud si ji uživatel sám nezapne, nevytváří se žádný identifikátor a neposílá se žádný požadavek.

(function () {
    'use strict';

    const OPTIN_KEY = 'isrozpis_popularity_optin';
    const CLIENT_KEY = 'isrozpis_pop_client';
    const DEBOUNCE_MS = 800;
    const SUBJECT_RX = /^[A-Z0-9_-]{2,20}$/i;
    const MAX_SUBJECTS = 25;

    let debounceTimer = null;
    let lastSignature = null;
    let lastData = null;
    let lastCodeMap = new Map();
    let hasPostedThisSession = false;

    function isOptedIn() {
        try {
            return localStorage.getItem(OPTIN_KEY) === '1';
        } catch {
            return false;
        }
    }

    function setOptedIn(value) {
        try {
            if (value) {
                localStorage.setItem(OPTIN_KEY, '1');
            } else {
                localStorage.removeItem(OPTIN_KEY);
            }
        } catch {}
    }

    function getOrCreateClientId() {
        try {
            const existing = localStorage.getItem(CLIENT_KEY);
            if (existing && existing.length >= 8 && existing.length <= 128) {
                return existing;
            }
        } catch {}

        let id = '';
        if (window.crypto && typeof window.crypto.randomUUID === 'function') {
            id = window.crypto.randomUUID();
        } else if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
            const bytes = new Uint8Array(16);
            window.crypto.getRandomValues(bytes);
            id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
        } else {
            id = 'c-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
        }

        try {
            localStorage.setItem(CLIENT_KEY, id);
        } catch {}
        return id;
    }

    function normalizeSubjectCode(raw) {
        const s = String(raw ?? '').trim().toUpperCase();
        return SUBJECT_RX.test(s) ? s : null;
    }

    function formatStudents(count) {
        if (count === 1) return '1 student';
        if (count >= 2 && count <= 4) return `${count} studenti`;
        return `${count} studentů`;
    }

    function getStatusEl() {
        return document.getElementById('popularity-status');
    }

    function setStatus(text, visible = true) {
        const el = getStatusEl();
        if (!el) return;
        if (!visible || !text) {
            el.textContent = '';
            el.classList.add('hidden');
            return;
        }
        el.textContent = text;
        el.classList.remove('hidden');
    }

    function removeAllPills() {
        document.querySelectorAll('#seminar-list .popularity-pill').forEach((el) => el.remove());
    }

    function extractSnapshotPayload() {
        const snapshot = window.RozpisState?.getSnapshot?.();
        const subjects = Array.isArray(snapshot?.subjects) ? snapshot.subjects : [];
        const placed = Array.isArray(snapshot?.placed) ? snapshot.placed : [];

        const codeMap = new Map();
        const trackedSet = new Set();

        for (const subject of subjects) {
            if (!subject) continue;
            const code = normalizeSubjectCode(subject.code || subject.id);
            if (!code) continue;
            if (subject.id != null) {
                codeMap.set(String(subject.id), code);
            }
            if (subject.code != null) {
                codeMap.set(String(subject.code), code);
            }
            if (trackedSet.size < MAX_SUBJECTS) {
                trackedSet.add(code);
            }
        }

        const selectionMap = new Map();
        for (const item of placed) {
            if (!item) continue;
            const isSeminar = item.type === 'seminar' || Boolean(item.group) || Boolean(item.seminarId);
            if (!isSeminar) continue;

            const rawSubject = item.subjectCode || item.subjectId;
            const subjectCode = (rawSubject != null && codeMap.get(String(rawSubject)))
                || normalizeSubjectCode(rawSubject);
            if (!subjectCode) continue;

            const seminarGroup = String(item.group || item.seminarGroup || '').trim().slice(0, 40);
            if (!seminarGroup) continue;

            if (!trackedSet.has(subjectCode) && trackedSet.size < MAX_SUBJECTS) {
                trackedSet.add(subjectCode);
            }
            selectionMap.set(subjectCode, seminarGroup);
            if (selectionMap.size >= MAX_SUBJECTS) break;
        }

        const trackedSubjects = Array.from(trackedSet).sort();
        const selections = Array.from(selectionMap.entries())
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([subjectCode, seminarGroup]) => ({ subjectCode, seminarGroup }));

        lastCodeMap = codeMap;

        const keyHash = window.RozpisThemes?.getKeyHash?.() || null;
        const signature = JSON.stringify({ trackedSubjects, selections, hasKey: Boolean(keyHash) });

        return { trackedSubjects, selections, keyHash, signature };
    }

    function applyPills(data) {
        removeAllPills();
        if (!isOptedIn() || !data || !data.subjects) return;

        const items = document.querySelectorAll('#seminar-list .seminar-item');
        items.forEach((item) => {
            const rawSubjectId = item.dataset.subjectId;
            const subjectCode = (rawSubjectId && lastCodeMap.get(String(rawSubjectId)))
                || normalizeSubjectCode(rawSubjectId);
            const seminarGroup = String(item.dataset.seminarGroup || '').trim();
            if (!subjectCode || !seminarGroup) return;

            const entry = data.subjects[subjectCode];
            if (!entry || !entry.groups) return;

            const total = Number(entry.total) || 0;
            const count = Number(entry.groups[seminarGroup]) || 0;
            if (count <= 0) return;

            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
            const values = Object.values(entry.groups).map((v) => Number(v) || 0);
            const maxCount = values.length ? Math.max(...values) : 0;
            const isHot = total >= 3 && maxCount > 0 && count === maxCount;

            const pill = document.createElement('div');
            pill.className = 'popularity-pill' + (isHot ? ' is-hot' : '');
            pill.textContent = isHot
                ? `${formatStudents(count)} · ${pct} % · Největší boj`
                : `${formatStudents(count)} · ${pct} %`;
            item.appendChild(pill);
        });
    }

    async function syncPopularity({ force = false } = {}) {
        if (!isOptedIn()) {
            removeAllPills();
            setStatus('', false);
            return;
        }

        const { trackedSubjects, selections, keyHash, signature } = extractSnapshotPayload();

        if (trackedSubjects.length === 0) {
            lastSignature = signature;
            lastData = null;
            removeAllPills();
            setStatus('Přidej předmět a ukážu zájem o semináře.');
            return;
        }

        if (!force && signature === lastSignature) {
            if (lastData) applyPills(lastData);
            return;
        }

        lastSignature = signature;

        try {
            let res;
            if (selections.length > 0 || hasPostedThisSession) {
                const clientId = getOrCreateClientId();
                res = await fetch('/api/popularity', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        clientId,
                        keyHash,
                        trackedSubjects,
                        selections
                    })
                });
                hasPostedThisSession = selections.length > 0;
            } else {
                const query = encodeURIComponent(trackedSubjects.join(','));
                res = await fetch(`/api/popularity?subjects=${query}`, { cache: 'no-store' });
            }

            if (!res.ok) {
                throw new Error('HTTP ' + res.status);
            }

            const data = await res.json();
            if (!isOptedIn()) {
                removeAllPills();
                setStatus('', false);
                return;
            }

            lastData = data;
            if (data && data.configured === false) {
                removeAllPills();
                setStatus('Sdílené počítání zatím není zapnuté.');
                return;
            }

            const year = data?.academicYear || '2026/2027';
            setStatus(`Rok ${year} · aktivní`);
            applyPills(data);
        } catch {
            if (isOptedIn()) {
                setStatus('Zájem teď nejde načíst, zkus to za chvíli.');
            }
        }
    }

    function scheduleSync(delay = DEBOUNCE_MS) {
        if (!isOptedIn()) {
            removeAllPills();
            return;
        }
        if (lastData) {
            extractSnapshotPayload();
            applyPills(lastData);
        }
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            debounceTimer = null;
            syncPopularity();
        }, delay);
    }

    function init() {
        const toggle = document.getElementById('popularity-toggle');
        if (!toggle) return;

        const optedIn = isOptedIn();
        toggle.checked = optedIn;

        if (optedIn) {
            setStatus('Načítám zájem…');
            syncPopularity({ force: true });
        } else {
            removeAllPills();
            setStatus('', false);
        }

        toggle.addEventListener('change', () => {
            if (toggle.checked) {
                setOptedIn(true);
                lastSignature = null;
                setStatus('Načítám zájem…');
                syncPopularity({ force: true });
            } else {
                setOptedIn(false);
                if (debounceTimer) {
                    clearTimeout(debounceTimer);
                    debounceTimer = null;
                }
                lastSignature = null;
                lastData = null;
                hasPostedThisSession = false;
                removeAllPills();
                setStatus('', false);
            }
        });

        window.addEventListener('isrozpis:schedule-rendered', () => {
            scheduleSync(DEBOUNCE_MS);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
