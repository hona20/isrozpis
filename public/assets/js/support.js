// Interaktivní QR karty podpory: 🩸 Tampony na fakultu (Fio API) & 💙 Charita Ostrava
(function (global) {
    'use strict';

    const VS_STORAGE_KEY = 'isrozpis_tampon_vs';
    const UNLOCK_PREFIX = 'isrozpis_unlocked_';
    const DEMO_TAMPON_ACCOUNT = '2000000000/2010'; // jen pro ?demo=1 náhled

    function cfg() {
        return global.ISROZPIS_CONFIG || {};
    }

    function isDemoMode() {
        try {
            return new URLSearchParams(window.location.search).get('demo') === '1';
        } catch {
            return false;
        }
    }

    function getOrCreateUserVs() {
        try {
            const saved = localStorage.getItem(VS_STORAGE_KEY);
            if (saved && /^\d{6,10}$/.test(saved)) return saved;
            const rand = String(Math.floor(100000 + Math.random() * 899999));
            const vs = '77' + rand; // prefix 77 = RozpIS tampony
            localStorage.setItem(VS_STORAGE_KEY, vs);
            return vs;
        } catch {
            return '77123456';
        }
    }

    function isUnlocked(theme) {
        try {
            return localStorage.getItem(UNLOCK_PREFIX + theme) === '1';
        } catch {
            return false;
        }
    }

    function markUnlocked(theme, onThemeUnlocked) {
        try {
            localStorage.setItem(UNLOCK_PREFIX + theme, '1');
        } catch {}
        if (typeof onThemeUnlocked === 'function') {
            onThemeUnlocked(theme);
        } else if (global.RozpisThemes && typeof global.RozpisThemes.unlockTheme === 'function') {
            global.RozpisThemes.unlockTheme(theme);
        }
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    async function copyText(text, btn) {
        try {
            await navigator.clipboard.writeText(text);
            if (btn) {
                const prev = btn.textContent;
                btn.textContent = 'Zkopírováno ✓';
                setTimeout(() => { btn.textContent = prev; }, 1600);
            }
        } catch {}
    }

    function mount(containerEl, options = {}) {
        if (!containerEl) return;
        const c = cfg();
        const minUnlock = Number(c.THEME_UNLOCK_MIN_CZK) || 100;
        const charita = c.CHARITA_OSTRAVA || {
            name: 'Charita Ostrava',
            accountNumber: '19-6352520277/0100',
            bank: 'Komerční banka Ostrava',
            url: 'https://ostrava.charita.cz',
            defaultMessage: 'Dar - isrozpis.cz'
        };
        const userVs = getOrCreateUserVs();

        let tamponAccount = c.TAMPON_ACCOUNT_FALLBACK || '';
        const cached = global.RozpisTamponCounter?.getCachedStats?.();
        if (cached?.accountNumber) tamponAccount = cached.accountNumber;
        if (!tamponAccount && isDemoMode()) tamponAccount = DEMO_TAMPON_ACCOUNT;

        const state = {
            tamponAmount: 100,
            charitaAmount: 100,
            tamponAccount
        };

        const hasTamponUnlock = isUnlocked('tampon');
        const hasCharitaUnlock = isUnlocked('charita');

        containerEl.innerHTML = `
            <div class="support-grid">
                <!-- Karta 1: Tampony na fakultu -->
                <article class="support-card support-tampon" data-support-card="tampon">
                    <div class="sc-head">
                        <span class="sc-badge sc-badge-pink">🩸 Tampony na fakultu</span>
                        ${hasTamponUnlock ? '<span class="sc-unlocked-pill">🩷 Téma odemčeno</span>' : '<span class="sc-bonus-pill">100+ Kč → 🩷 růžové téma</span>'}
                    </div>
                    <h3>Doplníme tampony na fakultu</h3>
                    <p class="sc-desc">
                        Peníze jdou na samostatný Fio účet. Jakmile se nastřádá <strong>1 000 Kč</strong>, nakoupím hygienické potřeby, doplním je na fakultě a přidám sem fotku.
                    </p>

                    <div class="amount-pills" data-for="tampon">
                        <button type="button" class="amount-pill" data-amount="50">50 Kč</button>
                        <button type="button" class="amount-pill is-active" data-amount="100">100 Kč ★</button>
                        <button type="button" class="amount-pill" data-amount="200">200 Kč</button>
                        <button type="button" class="amount-pill" data-amount="custom">Vlastní</button>
                    </div>
                    <div class="custom-amount-row hidden" data-custom-row="tampon">
                        <input type="number" min="1" step="10" placeholder="Částka v Kč" data-custom-input="tampon">
                        <span>Kč</span>
                    </div>

                    <div class="qr-box" data-qr-box="tampon">
                        <div class="qr-placeholder">Připravuji QR kód…</div>
                    </div>

                    <div class="bank-meta" data-meta="tampon"></div>

                    <div class="unlock-box">
                        <div class="unlock-note" data-unlock-note="tampon">
                            🎁 Příspěvek <strong>${minUnlock} Kč a víc</strong> automaticky odemkne <strong>růžové tamponové téma</strong> v plánovači (ověřeno přes Fio API).
                        </div>
                        <div class="unlock-actions">
                            <button type="button" class="btn-rz btn-pink" data-verify-tampon>
                                ${hasTamponUnlock ? 'Zapnout růžové téma 🩷' : 'Ověřit platbu a odemknout 🩷'}
                            </button>
                            ${options.onThemeUnlocked ? '' : '<a href="/planovac/" class="btn-rz btn-soft" data-preview-link="tampon">Vyzkoušet v plánovači</a>'}
                        </div>
                        <div class="verify-status" data-verify-status="tampon"></div>
                        <details class="restore-vs">
                            <summary>Už jsi přispěl/a na jiném zařízení? Obnovit podle VS</summary>
                            <div class="restore-vs-row">
                                <input type="text" inputmode="numeric" maxlength="10" placeholder="Tvůj VS (např. ${escapeHtml(userVs)})" data-restore-vs-input>
                                <button type="button" class="btn-rz btn-soft" data-restore-vs-btn>Ověřit</button>
                            </div>
                        </details>
                    </div>
                </article>

                <!-- Karta 2: Charita Ostrava -->
                <article class="support-card support-charita" data-support-card="charita">
                    <div class="sc-head">
                        <span class="sc-badge sc-badge-blue">💙 Charita Ostrava</span>
                        ${hasCharitaUnlock ? '<span class="sc-unlocked-pill is-blue">💙 Téma odemčeno</span>' : '<span class="sc-bonus-pill is-blue">100+ Kč → 💙 modré téma</span>'}
                    </div>
                    <h3>Přímo na pomoc lidem v Ostravě</h3>
                    <p class="sc-desc">
                        Tento QR kód pošle dar <strong>přímo na oficiální účet Charity Ostrava</strong> bez jakéhokoli prostředníka. Účet si můžeš ověřit na <a href="${escapeHtml(charita.url)}" target="_blank" rel="noopener noreferrer">ostrava.charita.cz</a>.
                    </p>

                    <div class="amount-pills is-blue" data-for="charita">
                        <button type="button" class="amount-pill" data-amount="50">50 Kč</button>
                        <button type="button" class="amount-pill is-active" data-amount="100">100 Kč ★</button>
                        <button type="button" class="amount-pill" data-amount="200">200 Kč</button>
                        <button type="button" class="amount-pill" data-amount="custom">Vlastní</button>
                    </div>
                    <div class="custom-amount-row hidden" data-custom-row="charita">
                        <input type="number" min="1" step="10" placeholder="Částka v Kč" data-custom-input="charita">
                        <span>Kč</span>
                    </div>

                    <div class="qr-box" data-qr-box="charita">
                        <div class="qr-placeholder">Připravuji QR kód…</div>
                    </div>

                    <div class="bank-meta" data-meta="charita"></div>

                    <div class="unlock-box">
                        <div class="unlock-note is-blue">
                            💙 Dar Charitě jde mimo náš účet, takže ho nekontrolujeme bankovním API — stačí čestně potvrdit, že jsi přispěl/a, a odemkne se <strong>modré téma Charita Ostrava</strong>.
                        </div>
                        <div class="unlock-actions">
                            <button type="button" class="btn-rz btn-blue" data-unlock-charita>
                                ${hasCharitaUnlock ? 'Zapnout modré téma 💙' : 'Poslal/a jsem dar — odemknout 💙 téma'}
                            </button>
                        </div>
                        <div class="verify-status" data-verify-status="charita"></div>
                        <p class="charita-tax-note">
                            Potřebuješ potvrzení o daru pro daně? Použij formulář přímo na <a href="${escapeHtml(charita.url)}" target="_blank" rel="noopener noreferrer">ostrava.charita.cz</a>.
                        </p>
                    </div>
                </article>
            </div>
        `;

        const tamponQrBox = containerEl.querySelector('[data-qr-box="tampon"]');
        const charitaQrBox = containerEl.querySelector('[data-qr-box="charita"]');
        const tamponMeta = containerEl.querySelector('[data-meta="tampon"]');
        const charitaMeta = containerEl.querySelector('[data-meta="charita"]');
        const tamponStatus = containerEl.querySelector('[data-verify-status="tampon"]');
        const charitaStatus = containerEl.querySelector('[data-verify-status="charita"]');

        async function updateTamponQr() {
            const acc = state.tamponAccount;
            if (!acc) {
                tamponQrBox.innerHTML = `
                    <div class="qr-unconfigured">
                        <div class="qr-unconfigured-icon">🏦</div>
                        <strong>Samostatný Fio účet právě zakládáme</strong>
                        <p>Číslo účtu i QR kód se tu objeví hned po jeho doplnění do nastavení webu.</p>
                    </div>
                `;
                tamponMeta.innerHTML = `
                    <div class="meta-row"><span>Tvůj variabilní symbol</span><strong>${escapeHtml(userVs)}</strong> <button type="button" class="copy-mini" data-copy="${escapeHtml(userVs)}">Kopírovat</button></div>
                    <div class="meta-row"><span>Poznámka</span><span>Ulož si VS — odemkne růžové téma i na jiném PC</span></div>
                `;
                bindCopyButtons(tamponMeta);
                return;
            }

            try {
                const { dataUrl } = await global.RozpisSpayd.renderSpaydQrToDataUrl({
                    accountNumber: acc,
                    amount: state.tamponAmount,
                    variableSymbol: userVs,
                    message: 'RozpIS tampony na fakultu'
                });
                const demoBanner = isDemoMode() && !c.TAMPON_ACCOUNT_FALLBACK && !cached?.accountNumber
                    ? '<div class="demo-qr-tag">Ukázkový QR (demo režim)</div>'
                    : '';
                tamponQrBox.innerHTML = `<img src="${dataUrl}" alt="QR platba na tampony na fakultu" class="qr-img">${demoBanner}`;
            } catch (err) {
                tamponQrBox.innerHTML = `<div class="qr-placeholder">QR kód se nepodařilo vygenerovat.</div>`;
            }

            tamponMeta.innerHTML = `
                <div class="meta-row"><span>Účet (Fio)</span><strong>${escapeHtml(acc)}</strong> <button type="button" class="copy-mini" data-copy="${escapeHtml(acc)}">Kopírovat</button></div>
                <div class="meta-row"><span>Variabilní symbol</span><strong>${escapeHtml(userVs)}</strong> <button type="button" class="copy-mini" data-copy="${escapeHtml(userVs)}">Kopírovat</button></div>
                <div class="meta-row"><span>Částka</span><strong>${state.tamponAmount ? escapeHtml(state.tamponAmount + ' Kč') : 'libovolná'}</strong></div>
            `;
            bindCopyButtons(tamponMeta);
        }

        async function updateCharitaQr() {
            try {
                const { dataUrl } = await global.RozpisSpayd.renderSpaydQrToDataUrl({
                    accountNumber: charita.accountNumber,
                    amount: state.charitaAmount,
                    message: charita.defaultMessage
                });
                charitaQrBox.innerHTML = `<img src="${dataUrl}" alt="QR platba Charita Ostrava" class="qr-img">`;
            } catch {
                charitaQrBox.innerHTML = `<div class="qr-placeholder">QR kód se nepodařilo vygenerovat.</div>`;
            }

            charitaMeta.innerHTML = `
                <div class="meta-row"><span>Účet (KB Ostrava)</span><strong>${escapeHtml(charita.accountNumber)}</strong> <button type="button" class="copy-mini" data-copy="${escapeHtml(charita.accountNumber)}">Kopírovat</button></div>
                <div class="meta-row"><span>Příjemce</span><strong>${escapeHtml(charita.name)}</strong></div>
                <div class="meta-row"><span>Částka</span><strong>${state.charitaAmount ? escapeHtml(state.charitaAmount + ' Kč') : 'libovolná'}</strong></div>
            `;
            bindCopyButtons(charitaMeta);
        }

        function bindCopyButtons(scope) {
            scope.querySelectorAll('[data-copy]').forEach((btn) => {
                btn.addEventListener('click', () => copyText(btn.dataset.copy, btn));
            });
        }

        function setupAmountPills(kind, onChange) {
            const pills = containerEl.querySelectorAll(`.amount-pills[data-for="${kind}"] .amount-pill`);
            const customRow = containerEl.querySelector(`[data-custom-row="${kind}"]`);
            const customInput = containerEl.querySelector(`[data-custom-input="${kind}"]`);

            pills.forEach((pill) => {
                pill.addEventListener('click', () => {
                    pills.forEach((p) => p.classList.remove('is-active'));
                    pill.classList.add('is-active');
                    if (pill.dataset.amount === 'custom') {
                        customRow.classList.remove('hidden');
                        customInput.focus();
                        const val = Number(customInput.value);
                        onChange(val > 0 ? val : null);
                    } else {
                        customRow.classList.add('hidden');
                        onChange(Number(pill.dataset.amount));
                    }
                });
            });

            customInput.addEventListener('input', () => {
                const val = Number(customInput.value);
                onChange(val > 0 ? val : null);
            });
        }

        setupAmountPills('tampon', (amt) => {
            state.tamponAmount = amt;
            updateTamponQr();
        });
        setupAmountPills('charita', (amt) => {
            state.charitaAmount = amt;
            updateCharitaQr();
        });

        async function verifyVs(vsToCheck, statusEl, btn) {
            const cleanVs = String(vsToCheck || '').replace(/\D/g, '');
            if (cleanVs.length < 4) {
                statusEl.textContent = 'Zadej prosím platný variabilní symbol (4–10 číslic).';
                statusEl.className = 'verify-status is-error';
                return;
            }
            if (btn) btn.disabled = true;
            statusEl.textContent = 'Ověřuji platbu přes Fio API…';
            statusEl.className = 'verify-status';

            try {
                const res = await fetch(c.VERIFY_ENDPOINT || '/api/verify-donation', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ vs: cleanVs })
                });
                const data = await res.json();
                if (data.unlocked) {
                    try { localStorage.setItem(VS_STORAGE_KEY, cleanVs); } catch {}
                    statusEl.textContent = 'Děkujeme! Platba ověřena — růžové téma je odemčené. 🩷';
                    statusEl.className = 'verify-status is-ok';
                    markUnlocked('tampon', options.onThemeUnlocked);
                } else {
                    statusEl.textContent = data.message || 'Platbu s tímto VS jsme zatím neviděli (převod může trvat pár minut).';
                    statusEl.className = 'verify-status is-warn';
                }
            } catch {
                statusEl.textContent = 'Ověřovací API momentálně není dostupné (na lokálním náhledu bez Fio tokenu to je normální).';
                statusEl.className = 'verify-status is-warn';
            } finally {
                if (btn) btn.disabled = false;
            }
        }

        const verifyBtn = containerEl.querySelector('[data-verify-tampon]');
        verifyBtn.addEventListener('click', () => {
            if (isUnlocked('tampon')) {
                markUnlocked('tampon', options.onThemeUnlocked);
                return;
            }
            verifyVs(userVs, tamponStatus, verifyBtn);
        });

        const restoreBtn = containerEl.querySelector('[data-restore-vs-btn]');
        const restoreInput = containerEl.querySelector('[data-restore-vs-input]');
        restoreBtn.addEventListener('click', () => {
            verifyVs(restoreInput.value, tamponStatus, restoreBtn);
        });

        const charitaBtn = containerEl.querySelector('[data-unlock-charita]');
        charitaBtn.addEventListener('click', () => {
            charitaStatus.textContent = 'Mockrát děkujeme za podporu Charity Ostrava! Modré téma je aktivní. 💙';
            charitaStatus.className = 'verify-status is-ok';
            markUnlocked('charita', options.onThemeUnlocked);
        });

        // Aktualizovat číslo účtu, pokud dorazí později z /api/tampon-stats
        global.addEventListener('isrozpis:stats-loaded', (e) => {
            const acc = e.detail?.stats?.accountNumber;
            if (acc && acc !== state.tamponAccount) {
                state.tamponAccount = acc;
                updateTamponQr();
            }
        });

        updateTamponQr();
        updateCharitaQr();
    }

    global.RozpisSupport = { mount, isUnlocked, getOrCreateUserVs };
})(typeof globalThis !== 'undefined' ? globalThis : this);
