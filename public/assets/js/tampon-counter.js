// Tampon Counter + Fotogalerie nákupů ("Jak se nakupovalo")
// Obnovování counteru probíhá striktně 1× za 30 minut (řízeno backendem /api/tampon-stats).
(function (global) {
    'use strict';

    const cfg = () => global.ISROZPIS_CONFIG || {};
    let cachedStats = null;

    function formatCzk(value) {
        const n = Math.round(Number(value) || 0);
        return n.toLocaleString('cs-CZ') + ' Kč';
    }

    function formatRelativeTime(iso) {
        if (!iso) return 'zatím nesynchronizováno';
        const diffMs = Date.now() - new Date(iso).getTime();
        if (!Number.isFinite(diffMs) || diffMs < 0) return 'právě teď';
        const mins = Math.floor(diffMs / 60000);
        if (mins < 1) return 'právě teď';
        if (mins === 1) return 'před 1 min';
        if (mins < 60) return `před ${mins} min`;
        const hours = Math.floor(mins / 60);
        return `před ${hours} h`;
    }

    async function fetchStats() {
        const c = cfg();
        try {
            const res = await fetch(c.STATS_ENDPOINT || '/api/tampon-stats', { cache: 'no-store' });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const data = await res.json();
            cachedStats = data;
            return data;
        } catch {
            return {
                configured: false,
                mode: 'offline',
                accountNumber: c.TAMPON_ACCOUNT_FALLBACK || '',
                totalRaisedCzk: 0,
                donorsCount: 0,
                syncedAt: null,
                refreshIntervalMinutes: c.REFRESH_INTERVAL_MINUTES || 30
            };
        }
    }

    async function fetchPurchases() {
        const c = cfg();
        try {
            const res = await fetch(c.PURCHASES_URL || '/data/purchases.json', { cache: 'no-store' });
            if (!res.ok) return [];
            const data = await res.json();
            return Array.isArray(data?.purchases) ? data.purchases : [];
        } catch {
            return [];
        }
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function renderCounter(el, stats, purchases, compact) {
        if (!el) return;
        const c = cfg();
        const goalStep = Number(c.GOAL_STEP_CZK) || 1000;
        const totalRaised = Number(stats?.totalRaisedCzk) || 0;
        const totalSpent = purchases.reduce((sum, p) => sum + (Number(p?.amountCzk) || 0), 0);
        const currentCycle = Math.max(0, totalRaised - totalSpent);
        const progressPct = Math.min(100, Math.round((currentCycle / goalStep) * 100));
        const remaining = Math.max(0, goalStep - currentCycle);
        const donorsCount = Number(stats?.donorsCount) || 0;
        const refreshMin = Number(stats?.refreshIntervalMinutes) || 30;
        const readyToBuy = currentCycle >= goalStep;

        const statusBadge = stats?.configured
            ? `↻ Obnovuje se každých ${refreshMin} min · aktualizováno ${formatRelativeTime(stats.syncedAt)}`
            : `⏳ Čeká na napojení Fio účtu · obnovování nastaveno na ${refreshMin} min`;

        const headline = readyToBuy
            ? `Máme ${formatCzk(currentCycle)} — jde se nakupovat! 🎉`
            : `${formatCzk(currentCycle)} <span class="tc-goal">/ ${formatCzk(goalStep)}</span>`;

        const sub = readyToBuy
            ? `Cíl ${formatCzk(goalStep)} je splněn! Další nákup už je na cestě na fakultu.`
            : `Zbývá ${formatCzk(remaining)} do dalšího nákupu tamponů na fakultu.`;

        el.innerHTML = `
            <div class="tampon-counter ${compact ? 'is-compact' : ''}">
                <div class="tc-top">
                    <div>
                        <div class="tc-eyebrow">🩸 Tampon Counter · průběžný stav</div>
                        <div class="tc-value">${headline}</div>
                        <div class="tc-sub">${sub}</div>
                    </div>
                    <div class="tc-pct" aria-label="Plnění cíle">${progressPct}%</div>
                </div>
                <div class="tc-bar" role="progressbar" aria-valuenow="${progressPct}" aria-valuemin="0" aria-valuemax="100">
                    <div class="tc-bar-fill" style="width: ${progressPct}%;"></div>
                </div>
                <div class="tc-meta">
                    <span><strong>Celkem vybráno:</strong> ${formatCzk(totalRaised)}</span>
                    <span><strong>Příspěvků:</strong> ${donorsCount}</span>
                    <span><strong>Nakoupeno:</strong> ${purchases.length}× (${formatCzk(totalSpent)})</span>
                </div>
                <div class="tc-sync">${escapeHtml(statusBadge)}</div>
            </div>
        `;
    }

    function openLightbox(photoSrc, caption) {
        const existing = document.getElementById('isrozpis-lightbox');
        if (existing) existing.remove();
        const overlay = document.createElement('div');
        overlay.id = 'isrozpis-lightbox';
        overlay.className = 'rz-lightbox';
        overlay.innerHTML = `
            <div class="rz-lightbox-inner">
                <button type="button" class="rz-lightbox-close" aria-label="Zavřít">&times;</button>
                <img src="${escapeHtml(photoSrc)}" alt="${escapeHtml(caption)}">
                <p>${escapeHtml(caption)}</p>
            </div>
        `;
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay || e.target.classList.contains('rz-lightbox-close')) {
                overlay.remove();
            }
        });
        document.body.appendChild(overlay);
    }

    function renderGallery(el, purchases) {
        if (!el) return;
        if (!purchases.length) {
            el.innerHTML = `
                <div class="purchases-empty">
                    <div class="purchases-empty-icon">📸</div>
                    <div>
                        <strong>Tady budou fotky z nákupů</strong>
                        <p>Jakmile se na účtu nastřádá první 1 000 Kč, nakoupím hygienické potřeby, doplním je na fakultě a přidám sem fotku s účtenkou.</p>
                    </div>
                </div>
            `;
            return;
        }

        const cards = purchases
            .slice()
            .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
            .map((p) => {
                const title = escapeHtml(p.title || 'Nákup tamponů');
                const note = escapeHtml(p.note || '');
                const dateStr = p.date ? new Date(p.date).toLocaleDateString('cs-CZ') : '';
                const packs = p.packs ? `${escapeHtml(p.packs)} bal.` : '';
                const photoHtml = p.photo
                    ? `<img src="${escapeHtml(p.photo)}" alt="${title}" loading="lazy" class="purchase-photo">`
                    : `<div class="purchase-photo-placeholder">🛍️ Bez fotky</div>`;
                return `
                    <article class="purchase-card" data-photo="${escapeHtml(p.photo || '')}" data-caption="${title} — ${formatCzk(p.amountCzk)}">
                        ${photoHtml}
                        <div class="purchase-body">
                            <div class="purchase-meta">
                                <span>${escapeHtml(dateStr)}</span>
                                <span class="purchase-amount">${formatCzk(p.amountCzk)}</span>
                            </div>
                            <h4>${title}</h4>
                            ${packs ? `<div class="purchase-packs">${packs}</div>` : ''}
                            ${note ? `<p>${note}</p>` : ''}
                        </div>
                    </article>
                `;
            })
            .join('');

        el.innerHTML = `<div class="purchases-grid">${cards}</div>`;
        el.querySelectorAll('.purchase-card').forEach((card) => {
            const photo = card.dataset.photo;
            if (!photo) return;
            card.style.cursor = 'zoom-in';
            card.addEventListener('click', () => openLightbox(photo, card.dataset.caption || ''));
        });
    }

    async function mount({ counterEl, galleryEl, compact = false } = {}) {
        const [stats, purchases] = await Promise.all([fetchStats(), fetchPurchases()]);
        renderCounter(counterEl, stats, purchases, compact);
        if (galleryEl) renderGallery(galleryEl, purchases);
        global.dispatchEvent(new CustomEvent('isrozpis:stats-loaded', { detail: { stats, purchases } }));
        return { stats, purchases };
    }

    global.RozpisTamponCounter = {
        mount,
        fetchStats,
        fetchPurchases,
        getCachedStats: () => cachedStats
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
