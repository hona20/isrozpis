// Minimalistické QR karty podpory:
// 1) Tampony na fakultu — volitelné UČO jako variabilní symbol (lokálně v prohlížeči)
// 2) Charita Ostrava — čistý přímý dar na oficiální účet Charity Ostrava
(function (global) {
    'use strict';

    const UNLOCK_KEY = 'isrozpis_unlocked_pink';
    const KEY_HASH_STORAGE_KEY = 'isrozpis_key_hash';
    let statsListenerHandler = null;

    function cfg() {
        return global.ISROZPIS_CONFIG || {};
    }

    function isPinkUnlocked() {
        try {
            return localStorage.getItem(UNLOCK_KEY) === '1'
                || localStorage.getItem('isrozpis_unlocked_tampon') === '1';
        } catch {
            return false;
        }
    }

    function normalizeDigits(raw) {
        return String(raw || '').replace(/\D/g, '').replace(/^0+/, '');
    }

    async function hashUcoLocal(rawUco) {
        const norm = normalizeDigits(rawUco);
        if (!norm || norm.length < 4 || !global.crypto?.subtle) return null;
        const bytes = new TextEncoder().encode('isrozpis-pink-key:' + norm);
        const digest = await global.crypto.subtle.digest('SHA-256', bytes);
        return Array.from(new Uint8Array(digest))
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('');
    }

    function getSavedKeyHash() {
        try {
            const v = localStorage.getItem(KEY_HASH_STORAGE_KEY);
            return v && /^[a-f0-9]{64}$/i.test(v) ? v.toLowerCase() : null;
        } catch {
            return null;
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
        let copied = false;
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                await navigator.clipboard.writeText(text);
                copied = true;
            }
        } catch {}
        if (!copied) {
            try {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                copied = document.execCommand('copy');
                document.body.removeChild(ta);
            } catch {}
        }
        if (copied && btn) {
            const prev = btn.textContent;
            btn.textContent = 'Hotovo';
            setTimeout(() => { btn.textContent = prev; }, 1400);
        }
    }

    const SHIELD_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="9 12 11 14 15 10"></polyline></svg>`;

    function mount(containerEl, options = {}) {
        if (!containerEl) return;
        const c = cfg();
        const minUnlock = Number(c.THEME_UNLOCK_MIN_CZK) || 100;
        const charita = c.CHARITA_OSTRAVA || {
            name: 'Charita Ostrava',
            accountNumber: '19-6352520277/0100',
            variableSymbol: '11163',
            bank: 'Komerční banka Ostrava',
            url: 'https://ostrava.charita.cz',
            defaultMessage: 'Dar - isrozpis.cz'
        };

        let tamponAccount = c.TAMPON_ACCOUNT_FALLBACK || '';
        const cached = global.RozpisTamponCounter?.getCachedStats?.();
        if (cached?.accountNumber) tamponAccount = cached.accountNumber;

        const state = {
            tamponAmount: 100,
            charitaAmount: 100,
            tamponAccount,
            ucoVs: ''
        };
        let tamponQrSeq = 0;
        let charitaQrSeq = 0;

        const pinkUnlocked = isPinkUnlocked();
        const inPlanner = Boolean(options.inPlanner);

        containerEl.innerHTML = `
            <div class="support-grid">
                <article class="support-card" data-support-card="tampon">
                    <div class="sc-head">
                        <span class="sc-label"><span class="sc-dot is-pink" aria-hidden="true"></span>Tampony na fakultu</span>
                        <span class="sc-perk ${pinkUnlocked ? 'is-unlocked' : ''}">${pinkUnlocked ? 'Růžové téma odemčeno' : `${minUnlock}+ Kč · Růžové téma`}</span>
                    </div>
                    <div class="sc-title-row">
                        <img src="/assets/icons/pink-pouch.png" alt="" class="sc-title-icon" width="38" height="38">
                        <h3>Doplním hygienické potřeby</h3>
                    </div>
                    <p class="sc-desc">
                        Peníze jdou na samostatný účet. Při každé tisícovce koupím tampony na fakultu a přidám sem fotku.
                    </p>

                    <div class="amount-pills" data-for="tampon">
                        <button type="button" class="amount-pill" data-amount="50">50 Kč</button>
                        <button type="button" class="amount-pill is-active" data-amount="100">100 Kč</button>
                        <button type="button" class="amount-pill" data-amount="200">200 Kč</button>
                        <button type="button" class="amount-pill" data-amount="custom">Jiná</button>
                    </div>
                    <div class="custom-amount-row hidden" data-custom-row="tampon">
                        <input type="number" min="1" step="10" placeholder="Částka" data-custom-input="tampon">
                        <span>Kč</span>
                    </div>

                    <div class="qr-box" data-qr-box="tampon">
                        <div class="qr-placeholder">Připravuji QR kód…</div>
                    </div>

                    <div class="bank-meta" data-meta="tampon"></div>

                    <div class="unlock-box">
                        <div class="uco-vs-field">
                            <label for="support-uco-vs-${inPlanner ? 'modal' : 'home'}">Variabilní symbol — tvoje UČO (volitelné)</label>
                            <input id="support-uco-vs-${inPlanner ? 'modal' : 'home'}" type="text" inputmode="numeric" maxlength="7" autocomplete="off" placeholder="Např. 512345 (jen pro Růžové téma)" data-uco-vs-input>
                        </div>
                        <div class="unlock-actions">
                            ${inPlanner
                                ? `<button type="button" class="btn-rz btn-pink" data-verify-pink>${pinkUnlocked ? 'Zapnout Růžové téma' : 'Ověřit a odemknout Růžové'}</button>`
                                : `<a href="/planovac/" class="btn-rz btn-pink">Otevřít plánovač</a>`
                            }
                        </div>
                        <div class="verify-status" data-verify-status="tampon"></div>
                        <div class="support-privacy-row">
                            ${SHIELD_SVG}
                            <span>Tvoje UČO nikam neukládám ani neposílám v čitelné podobě — přímo v prohlížeči se převede na jednosměrný SHA-256 otisk a slouží jen pro porovnání s variabilním symbolem daru pro odemčení Růžového tématu.</span>
                        </div>
                    </div>
                </article>

                <article class="support-card" data-support-card="charita">
                    <div class="sc-head">
                        <span class="sc-label"><span class="sc-dot is-blue" aria-hidden="true"></span>Charita Ostrava</span>
                        <span class="sc-perk">Přímý účet</span>
                    </div>
                    <div class="sc-title-row">
                        <img src="/assets/icons/ostrava-ambulance.png" alt="" class="sc-title-icon" width="38" height="38">
                        <h3>Přímo na pomoc v Ostravě</h3>
                    </div>
                    <p class="sc-desc">
                        Dar jde přímo na oficiální účet Charity Ostrava bez prostředníka. Účet si můžeš ověřit na <a href="${escapeHtml(charita.url)}" target="_blank" rel="noopener noreferrer">ostrava.charita.cz</a>.
                    </p>

                    <div class="amount-pills" data-for="charita">
                        <button type="button" class="amount-pill" data-amount="50">50 Kč</button>
                        <button type="button" class="amount-pill is-active" data-amount="100">100 Kč</button>
                        <button type="button" class="amount-pill" data-amount="200">200 Kč</button>
                        <button type="button" class="amount-pill" data-amount="custom">Jiná</button>
                    </div>
                    <div class="custom-amount-row hidden" data-custom-row="charita">
                        <input type="number" min="1" step="10" placeholder="Částka" data-custom-input="charita">
                        <span>Kč</span>
                    </div>

                    <div class="qr-box" data-qr-box="charita">
                        <div class="qr-placeholder">Připravuji QR kód…</div>
                    </div>

                    <div class="bank-meta" data-meta="charita"></div>

                    <div class="unlock-box">
                        <p class="unlock-footnote">Dar jde mimo můj účet a nijak ho neeviduji ani neověřuji. Potvrzení o daru vystaví <a href="${escapeHtml(charita.url)}" target="_blank" rel="noopener noreferrer">ostrava.charita.cz</a>.</p>
                    </div>
                </article>
            </div>
        `;

        const tamponQrBox = containerEl.querySelector('[data-qr-box="tampon"]');
        const charitaQrBox = containerEl.querySelector('[data-qr-box="charita"]');
        const tamponMeta = containerEl.querySelector('[data-meta="tampon"]');
        const charitaMeta = containerEl.querySelector('[data-meta="charita"]');
        const tamponStatus = containerEl.querySelector('[data-verify-status="tampon"]');
        const ucoInput = containerEl.querySelector('[data-uco-vs-input]');

        async function updateTamponQr() {
            const seq = ++tamponQrSeq;
            const acc = state.tamponAccount;
            const vsDigits = normalizeDigits(state.ucoVs);
            const amount = state.tamponAmount;

            if (!acc) {
                tamponQrBox.innerHTML = `
                    <div class="qr-unconfigured">
                        <strong>Účet zatím není nastavený</strong>
                        <p>QR kód se zobrazí po doplnění čísla účtu.</p>
                    </div>
                `;
                tamponMeta.innerHTML = vsDigits
                    ? `<div class="meta-row"><span>Variabilní symbol</span><strong>${escapeHtml(vsDigits)}</strong></div>`
                    : '';
                return;
            }

            try {
                const { dataUrl } = await global.RozpisSpayd.renderSpaydQrToDataUrl({
                    accountNumber: acc,
                    amount,
                    variableSymbol: vsDigits || undefined,
                    message: 'RozpIS tampony na fakultu'
                });
                if (seq !== tamponQrSeq) return;
                tamponQrBox.innerHTML = `<img src="${dataUrl}" alt="QR platba na tampony na fakultu" class="qr-img">`;
            } catch {
                if (seq !== tamponQrSeq) return;
                tamponQrBox.innerHTML = `<div class="qr-placeholder">QR kód se nepodařilo vygenerovat.</div>`;
            }

            tamponMeta.innerHTML = `
                <div class="meta-row"><span>Číslo účtu</span><span class="meta-val"><strong>${escapeHtml(acc)}</strong><button type="button" class="copy-mini" data-copy="${escapeHtml(acc)}">Kopírovat</button></span></div>
                ${vsDigits ? `<div class="meta-row"><span>Variabilní symbol</span><span class="meta-val"><strong>${escapeHtml(vsDigits)}</strong><button type="button" class="copy-mini" data-copy="${escapeHtml(vsDigits)}">Kopírovat</button></span></div>` : `<div class="meta-row"><span>Variabilní symbol</span><span style="color:var(--rz-subtle);">žádný (anonymní dar)</span></div>`}
                <div class="meta-row"><span>Částka</span><strong>${amount ? escapeHtml(amount + ' Kč') : 'libovolná'}</strong></div>
            `;
            bindCopyButtons(tamponMeta);
        }

        async function updateCharitaQr() {
            const seq = ++charitaQrSeq;
            const amount = state.charitaAmount;
            try {
                const { dataUrl } = await global.RozpisSpayd.renderSpaydQrToDataUrl({
                    accountNumber: charita.accountNumber,
                    amount,
                    variableSymbol: charita.variableSymbol || undefined,
                    message: charita.defaultMessage
                });
                if (seq !== charitaQrSeq) return;
                charitaQrBox.innerHTML = `<img src="${dataUrl}" alt="QR platba Charita Ostrava" class="qr-img">`;
            } catch {
                if (seq !== charitaQrSeq) return;
                charitaQrBox.innerHTML = `<div class="qr-placeholder">QR kód se nepodařilo vygenerovat.</div>`;
            }

            charitaMeta.innerHTML = `
                <div class="meta-row"><span>Číslo účtu</span><span class="meta-val"><strong>${escapeHtml(charita.accountNumber)}</strong><button type="button" class="copy-mini" data-copy="${escapeHtml(charita.accountNumber)}">Kopírovat</button></span></div>
                <div class="meta-row"><span>Příjemce</span><strong>${escapeHtml(charita.name)}</strong></div>
                <div class="meta-row"><span>Částka</span><strong>${amount ? escapeHtml(amount + ' Kč') : 'libovolná'}</strong></div>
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

        if (ucoInput) {
            ucoInput.addEventListener('input', () => {
                state.ucoVs = ucoInput.value.replace(/\D/g, '').slice(0, 7);
                if (ucoInput.value !== state.ucoVs) ucoInput.value = state.ucoVs;
                updateTamponQr();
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

        const verifyBtn = containerEl.querySelector('[data-verify-pink]');
        if (verifyBtn) {
            verifyBtn.addEventListener('click', async () => {
                if (isPinkUnlocked()) {
                    if (typeof options.onThemeUnlocked === 'function') options.onThemeUnlocked('pink');
                    return;
                }

                const keyHash = getSavedKeyHash();

                if (!keyHash) {
                    tamponStatus.textContent = 'Nejprve si přidej předmět přes rozšíření RozpIS (z přihlášeného IS MUNI), aby se lokálně ověřilo tvoje UČO.';
                    tamponStatus.className = 'verify-status is-warn';
                    return;
                }

                verifyBtn.disabled = true;
                tamponStatus.textContent = 'Ověřuji platbu…';
                tamponStatus.className = 'verify-status';

                if (global.RozpisThemes && typeof global.RozpisThemes.verifyPinkThemeUnlock === 'function') {
                    const result = await global.RozpisThemes.verifyPinkThemeUnlock({ silent: false });
                    verifyBtn.disabled = false;
                    if (result.unlocked) {
                        tamponStatus.textContent = 'Platba ověřena. Růžové téma je aktivní.';
                        tamponStatus.className = 'verify-status is-ok';
                        if (typeof options.onThemeUnlocked === 'function') options.onThemeUnlocked('pink');
                    } else {
                        tamponStatus.textContent = result.message || 'Zatím nenalezeno.';
                        tamponStatus.className = 'verify-status is-warn';
                    }
                } else {
                    verifyBtn.disabled = false;
                }
            });
        }

        if (statsListenerHandler) {
            global.removeEventListener('isrozpis:stats-loaded', statsListenerHandler);
        }
        statsListenerHandler = (e) => {
            const acc = e.detail?.stats?.accountNumber;
            if (acc && acc !== state.tamponAccount) {
                state.tamponAccount = acc;
                updateTamponQr();
            }
        };
        global.addEventListener('isrozpis:stats-loaded', statsListenerHandler);

        updateTamponQr();
        updateCharitaQr();
    }

    global.RozpisSupport = { mount, isPinkUnlocked, hashUcoLocal };
})(typeof globalThis !== 'undefined' ? globalThis : this);
