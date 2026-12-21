// Volitelná funkce „Oblíbenost seminářů“ (ve výchozím nastavení vypnutá).
// - Zájem se NEZOBRAZUJE v mřížce ani v seznamu seminářů.
// - Odeslání i zobrazení (POST /api/popularity) probíhá výhradně při kliknutí na „Pro IS“ (#export-is-btn)
//   a pouze pro skutečně vybrané seminární skupiny.
// - API vrací jen hrubou úroveň (low | medium | high | full) bez čísel a procent
//   a hlídá denní limit kontrol různých skupin proti proklikávání.

(function () {
    'use strict';

    const OPTIN_KEY = 'isrozpis_popularity_optin';
    const CLIENT_KEY = 'isrozpis_pop_client';
    const SUBJECT_RX = /^[A-Z0-9_-]{2,20}$/i;
    const MAX_SUBJECTS = 25;
    let requestSeq = 0;

    const TIER_META = {
        low: { cls: 'pop-low', label: 'Malý zájem' },
        medium: { cls: 'pop-medium', label: 'Střední zájem' },
        high: { cls: 'pop-high', label: 'Velký zájem' },
        full: { cls: 'pop-full', label: 'Extrémní zájem' }
    };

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

    function escapeHtml(val) {
        return String(val ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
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

    function clearExportBox(box) {
        if (!box) return;
        box.innerHTML = '';
        box.classList.add('hidden');
    }

    function extractSnapshotPayload() {
        const snapshot = window.RozpisState?.getSnapshot?.();
        const subjects = Array.isArray(snapshot?.subjects) ? snapshot.subjects : [];
        const placed = Array.isArray(snapshot?.placed) ? snapshot.placed : [];

        const codeMap = new Map();
        const labelMap = new Map();
        const trackedSet = new Set();

        for (const subject of subjects) {
            if (!subject) continue;
            const code = normalizeSubjectCode(subject.code || subject.id);
            if (!code) continue;
            if (subject.id != null) codeMap.set(String(subject.id), code);
            if (subject.code != null) codeMap.set(String(subject.code), code);
            if (trackedSet.size < MAX_SUBJECTS) trackedSet.add(code);

            const label = String(subject.abbr || subject.name || code).trim();
            labelMap.set(code, label);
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
            if (!labelMap.has(subjectCode)) {
                labelMap.set(subjectCode, String(item.subjectName || subjectCode).trim());
            }
            if (!selectionMap.has(subjectCode)) {
                selectionMap.set(subjectCode, seminarGroup);
            }
            if (selectionMap.size >= MAX_SUBJECTS) break;
        }

        const trackedSubjects = Array.from(trackedSet).sort();
        const selections = Array.from(selectionMap.entries())
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([subjectCode, seminarGroup]) => ({ subjectCode, seminarGroup }));

        const keyHash = window.RozpisThemes?.getKeyHash?.() || null;
        return { trackedSubjects, selections, keyHash, labelMap };
    }

    function renderPopularityBox(box, data, labelMap) {
        if (!box) return;
        const items = Array.isArray(data?.items) ? data.items : [];
        if (items.length === 0) {
            clearExportBox(box);
            return;
        }

        const rowsHtml = items.map((item) => {
            const code = String(item?.subjectCode || '');
            const group = String(item?.seminarGroup || '');
            const subjLabel = labelMap.get(code) || code;

            if (item?.status === 'rate_limited') {
                return `
                    <div class="export-pop-row is-limited">
                        <div class="export-pop-meta">
                            <span class="export-pop-group">${escapeHtml(group)}</span>
                            <span class="export-pop-subject">${escapeHtml(subjLabel)}</span>
                        </div>
                        <span class="export-pop-limited">Limit kontrol vyčerpán</span>
                    </div>
                `;
            }

            const meta = TIER_META[item?.tier] || TIER_META.low;
            return `
                <div class="export-pop-row ${meta.cls}">
                    <div class="export-pop-meta">
                        <span class="export-pop-group">${escapeHtml(group)}</span>
                        <span class="export-pop-subject">${escapeHtml(subjLabel)}</span>
                    </div>
                    <span class="export-pop-badge ${meta.cls}">
                        <span class="export-pop-dot" aria-hidden="true"></span>
                        ${escapeHtml(meta.label)}
                    </span>
                </div>
            `;
        }).join('');

        const noteHtml = Number(data?.limitedCount) > 0
            ? `<p class="export-pop-note">U označeného předmětu jsi za posledních 24 hodin vyčerpal(a) limit kontrol různých skupin (ochrana proti proklikávání). Seznam pro IS si můžeš dál normálně zkopírovat.</p>`
            : '';

        box.innerHTML = `
            <div class="export-pop-title">Orientační zájem o vybrané semináře</div>
            <div class="export-pop-list">${rowsHtml}</div>
            ${noteHtml}
        `;
        box.classList.remove('hidden');
    }

    async function submitOnExport() {
        const box = document.getElementById('is-export-popularity');
        if (!isOptedIn()) {
            clearExportBox(box);
            return;
        }

        const { trackedSubjects, selections, keyHash, labelMap } = extractSnapshotPayload();
        if (trackedSubjects.length === 0 || selections.length === 0) {
            clearExportBox(box);
            return;
        }

        const seq = ++requestSeq;
        if (box) {
            box.innerHTML = '<div class="export-pop-loading">Načítám orientační zájem o vybrané semináře…</div>';
            box.classList.remove('hidden');
        }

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
            if (seq !== requestSeq) return;
            if (!res.ok) {
                if (box) {
                    box.innerHTML = '<div class="export-pop-note">Zájem se teď nepodařilo načíst. Seznam pro IS si můžeš normálně zkopírovat.</div>';
                    box.classList.remove('hidden');
                }
                return;
            }
            const data = await res.json();
            if (seq !== requestSeq) return;
            if (isOptedIn()) {
                renderPopularityBox(box, data, labelMap);
            } else {
                clearExportBox(box);
            }
        } catch {
            if (seq !== requestSeq) return;
            if (box) {
                box.innerHTML = '<div class="export-pop-note">Zájem se teď nepodařilo načíst. Seznam pro IS si můžeš normálně zkopírovat.</div>';
                box.classList.remove('hidden');
            }
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const toggle = document.getElementById('popularity-toggle');
        const infoBtn = document.getElementById('popularity-info-btn');
        const infoBox = document.getElementById('popularity-info-box');
        const exportBtn = document.getElementById('export-is-btn');
        const exportPopBox = document.getElementById('is-export-popularity');

        // Výchozí stav je vždy vypnuto, dokud uživatel sám nezaškrtne
        if (toggle) {
            toggle.checked = isOptedIn();
            toggle.addEventListener('change', () => {
                const enabled = Boolean(toggle.checked);
                setOptedIn(enabled);
                if (!enabled) {
                    clearExportBox(exportPopBox);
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
    });
})();
