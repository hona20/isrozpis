// Volitelná funkce „Oblíbenost seminářů“ (ve výchozím nastavení vypnutá).
// - Čtení (GET /api/popularity) probíhá jen když je přepínač zapnutý.
// - Ukládání (POST /api/popularity) probíhá výhradně při kliknutí na „Pro IS“ (#export-is-btn)
//   a pouze pokud má uživatel přepínač zapnutý.
// - Na UI se zobrazuje jen čistý spodní barevný proužek (bez čísel, procent nebo legendy prahů).

(function () {
    'use strict';

    const OPTIN_KEY = 'isrozpis_popularity_optin';
    const CLIENT_KEY = 'isrozpis_pop_client';
    const SUBJECT_RX = /^[A-Z0-9_-]{2,20}$/i;
    const MAX_SUBJECTS = 25;
    const DEFAULT_SEMINAR_CAPACITY = 24;

    let lastFetchedSubjectsKey = '';
    let lastData = null;
    let lastCodeMap = new Map();
    let lastCapacityMap = new Map();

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

    function removeAllBars() {
        document.querySelectorAll('#seminar-list .popularity-bar, .cell-option .popularity-bar').forEach((el) => el.remove());
    }

    function extractSnapshotPayload() {
        const snapshot = window.RozpisState?.getSnapshot?.();
        const subjects = Array.isArray(snapshot?.subjects) ? snapshot.subjects : [];
        const placed = Array.isArray(snapshot?.placed) ? snapshot.placed : [];

        const codeMap = new Map();
        const capacityMap = new Map();
        const trackedSet = new Set();

        for (const subject of subjects) {
            if (!subject) continue;
            const code = normalizeSubjectCode(subject.code || subject.id);
            if (!code) continue;
            if (subject.id != null) codeMap.set(String(subject.id), code);
            if (subject.code != null) codeMap.set(String(subject.code), code);
            if (trackedSet.size < MAX_SUBJECTS) trackedSet.add(code);

            const seminars = Array.isArray(subject.seminars) ? subject.seminars : [];
            for (const sem of seminars) {
                const grp = String(sem?.group || '').trim();
                if (!grp) continue;
                const cap = Number(sem?.capacity);
                if (Number.isFinite(cap) && cap > 0) {
                    capacityMap.set(`${code}|${grp}`, cap);
                }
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
        lastCapacityMap = capacityMap;

        const keyHash = window.RozpisThemes?.getKeyHash?.() || null;
        return { trackedSubjects, selections, keyHash };
    }

    function classifyHeat(count, capacity) {
        const cap = capacity > 0 ? capacity : DEFAULT_SEMINAR_CAPACITY;
        const ratio = count / cap;
        if (ratio >= 1.0) return { cls: 'pop-full', label: 'Extrémní zájem' };
        if (ratio >= 0.75) return { cls: 'pop-high', label: 'Velký zájem' };
        if (ratio >= 0.5) return { cls: 'pop-medium', label: 'Střední zájem' };
        return { cls: 'pop-low', label: 'Malý zájem' };
    }

    function attachBarsToElements(elements, data) {
        elements.forEach((el) => {
            const rawSubjectId = el.dataset.subjectId;
            const subjectCode = (rawSubjectId && lastCodeMap.get(String(rawSubjectId)))
                || normalizeSubjectCode(rawSubjectId);
            const seminarGroup = String(el.dataset.seminarGroup || '').trim();
            if (!subjectCode || !seminarGroup) return;

            const entry = data.subjects[subjectCode];
            if (!entry || !entry.groups) return;

            const count = Number(entry.groups[seminarGroup]) || 0;
            const capacity = lastCapacityMap.get(`${subjectCode}|${seminarGroup}`) || DEFAULT_SEMINAR_CAPACITY;
            const heat = classifyHeat(count, capacity);

            const bar = document.createElement('div');
            bar.className = `popularity-bar ${heat.cls}`;
            bar.title = heat.label;
            bar.setAttribute('aria-label', heat.label);
            el.appendChild(bar);
        });
    }

    function applyBars(data) {
        removeAllBars();
        if (!isOptedIn() || !data || !data.subjects) return;
        attachBarsToElements(document.querySelectorAll('#seminar-list .seminar-item'), data);
        attachBarsToElements(document.querySelectorAll('.cell-option'), data);
    }

    async function fetchReadOnly(force = false) {
        if (!isOptedIn()) {
            removeAllBars();
            return;
        }
        const { trackedSubjects } = extractSnapshotPayload();
        if (trackedSubjects.length === 0) {
            removeAllBars();
            return;
        }
        const key = trackedSubjects.join(',');
        if (!force && key === lastFetchedSubjectsKey && lastData) {
            applyBars(lastData);
            return;
        }
        lastFetchedSubjectsKey = key;

        try {
            const res = await fetch(`/api/popularity?subjects=${encodeURIComponent(key)}`, { cache: 'no-store' });
            if (!res.ok) return;
            const data = await res.json();
            lastData = data;
            if (isOptedIn()) applyBars(data);
        } catch {}
    }

    async function submitOnExport() {
        if (!isOptedIn()) return;
        const { trackedSubjects, selections, keyHash } = extractSnapshotPayload();
        if (trackedSubjects.length === 0) return;

        try {
            const clientId = getOrCreateClientId();
            const res = await fetch('/api/popularity', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    clientId,
                    keyHash: keyHash || null,
                    trackedSubjects,
                    selections
                })
            });
            if (!res.ok) return;
            const data = await res.json();
            lastData = data;
            lastFetchedSubjectsKey = trackedSubjects.join(',');
            if (isOptedIn()) applyBars(data);
        } catch {}
    }

    document.addEventListener('DOMContentLoaded', () => {
        const toggle = document.getElementById('popularity-toggle');
        const infoBtn = document.getElementById('popularity-info-btn');
        const infoBox = document.getElementById('popularity-info-box');
        const exportBtn = document.getElementById('export-is-btn');

        // Výchozí stav je vždy vypnuto, dokud uživatel sám nezaškrtne
        if (toggle) {
            toggle.checked = isOptedIn();
            toggle.addEventListener('change', () => {
                const enabled = Boolean(toggle.checked);
                setOptedIn(enabled);
                if (enabled) {
                    fetchReadOnly(true);
                } else {
                    lastFetchedSubjectsKey = '';
                    lastData = null;
                    removeAllBars();
                }
            });
        }

        if (infoBtn && infoBox) {
            infoBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const isHidden = infoBox.classList.toggle('hidden');
                infoBtn.setAttribute('aria-expanded', String(!isHidden));
            });

            document.addEventListener('click', (e) => {
                if (!infoBox.classList.contains('hidden') && !infoBox.contains(e.target) && !infoBtn.contains(e.target)) {
                    infoBox.classList.add('hidden');
                    infoBtn.setAttribute('aria-expanded', 'false');
                }
            });
        }

        if (exportBtn) {
            exportBtn.addEventListener('click', () => {
                submitOnExport();
            });
        }

        window.addEventListener('isrozpis:schedule-rendered', () => {
            if (!isOptedIn()) {
                removeAllBars();
                return;
            }
            const { trackedSubjects } = extractSnapshotPayload();
            const key = trackedSubjects.join(',');
            if (key && key !== lastFetchedSubjectsKey) {
                fetchReadOnly(true);
            } else if (lastData) {
                applyBars(lastData);
            }
        });

        if (isOptedIn()) {
            fetchReadOnly(true);
        }
    });
})();
