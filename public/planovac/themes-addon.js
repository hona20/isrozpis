// Propojení 3-tématového přepínače (Světlé, Tmavé, Růžové),
// modalu se zámečkem (#pink-lock-modal) a modalu podpory (#support-modal).

document.addEventListener('DOMContentLoaded', () => {
    const swatches = Array.from(document.querySelectorAll('[data-theme-pick]'));
    const supportBtn = document.getElementById('open-support-btn');
    const exportSupportBtn = document.getElementById('export-open-support-btn');
    const supportModal = document.getElementById('support-modal');
    const lockModal = document.getElementById('pink-lock-modal');
    const lockTitle = document.getElementById('pink-lock-title');
    const lockDesc = document.getElementById('pink-lock-desc');
    const lockActions = document.getElementById('pink-lock-actions');
    const lockStatus = document.getElementById('pink-lock-status');
    let supportRendered = false;
    let lastSupportUnlockedState = null;

    function syncSwatches() {
        if (!window.RozpisThemes) return;
        const active = window.RozpisThemes.getActiveTheme();
        const pinkUnlocked = window.RozpisThemes.isThemeUnlocked('pink');
        for (const el of swatches) {
            const theme = el.dataset.themePick;
            el.classList.toggle('is-active', theme === active);
            const lockEl = el.querySelector('[data-lock-for]');
            if (lockEl) {
                lockEl.style.display = pinkUnlocked ? 'none' : 'inline-flex';
            }
        }
    }

    function ensureSupportRendered() {
        const nowUnlocked = Boolean(window.RozpisThemes?.isThemeUnlocked?.('pink'));
        if (supportRendered && lastSupportUnlockedState === nowUnlocked) return;
        supportRendered = true;
        lastSupportUnlockedState = nowUnlocked;
        if (window.RozpisTamponCounter) {
            window.RozpisTamponCounter.mount({
                counterEl: document.getElementById('planner-tampon-counter'),
                galleryEl: document.getElementById('planner-purchases-gallery'),
                compact: true
            });
        }
        if (window.RozpisSupport) {
            window.RozpisSupport.mount(document.getElementById('planner-support-cards'), {
                inPlanner: true,
                onThemeUnlocked(theme) {
                    const target = theme === 'tampon' ? 'pink' : theme;
                    if (window.RozpisThemes && !window.RozpisThemes.isThemeUnlocked(target)) {
                        window.RozpisThemes.unlockTheme(target);
                    }
                    lastSupportUnlockedState = true;
                    syncSwatches();
                    if (lockModal) lockModal.classList.add('hidden');
                }
            });
        }
    }

    function openSupportModal(focusCard) {
        if (lockModal) lockModal.classList.add('hidden');
        ensureSupportRendered();
        if (supportModal) {
            supportModal.classList.remove('hidden');
            if (focusCard) {
                const target = supportModal.querySelector(`[data-support-card="${focusCard}"]`);
                if (target) {
                    setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
                }
            }
        }
    }

    function renderLockModal() {
        if (!window.RozpisThemes || !lockModal) return;
        const hasSubject = window.RozpisThemes.hasImportedSubject();
        const hasKey = Boolean(window.RozpisThemes.getKeyHash());

        if (lockStatus) {
            lockStatus.textContent = '';
            lockStatus.className = 'verify-status';
        }
        if (lockActions) lockActions.innerHTML = '';

        if (!hasSubject) {
            lockTitle.textContent = 'Růžové téma je zamčené';
            lockDesc.textContent = 'Odemkne se, až si přidáš první předmět přes rozšíření (pro tvoje UČO) a přispěješ 100+ Kč na tampony se svým UČO jako variabilním symbolem.';

            const extLink = document.createElement('a');
            extLink.href = '/rozsireni/';
            extLink.className = 'btn-rz btn-pink';
            extLink.textContent = 'Přidat rozšíření';
            lockActions.appendChild(extLink);

            const qrBtn = document.createElement('button');
            qrBtn.type = 'button';
            qrBtn.className = 'btn-rz btn-soft';
            qrBtn.textContent = 'Zobrazit QR na tampony';
            qrBtn.addEventListener('click', () => openSupportModal('tampon'));
            lockActions.appendChild(qrBtn);
            return;
        }

        if (!hasKey) {
            lockTitle.textContent = 'Chybí klíč z rozšíření';
            lockDesc.textContent = 'Předmět už máš přidaný. Pro ověření a odemčení Růžového tématu načti předmět přes rozšíření RozpIS (z přihlášeného IS MUNI), které lokálně vytvoří otisk tvého UČO.';

            const extLink = document.createElement('a');
            extLink.href = '/rozsireni/';
            extLink.className = 'btn-rz btn-pink';
            extLink.textContent = 'Přidat rozšíření';
            lockActions.appendChild(extLink);

            const qrBtn = document.createElement('button');
            qrBtn.type = 'button';
            qrBtn.className = 'btn-rz btn-soft';
            qrBtn.textContent = 'Zobrazit QR na tampony';
            qrBtn.addEventListener('click', () => openSupportModal('tampon'));
            lockActions.appendChild(qrBtn);
            return;
        }

        lockTitle.textContent = 'Růžové téma čeká na odemčení';
        lockDesc.textContent = 'První předmět už máš přidaný a klíč z UČO je připravený v prohlížeči. Pošli dobrovolný příspěvek 100+ Kč na tampony se svým UČO jako variabilním symbolem a klikni na ověření.';

        const verifyBtn = document.createElement('button');
        verifyBtn.type = 'button';
        verifyBtn.className = 'btn-rz btn-pink';
        verifyBtn.textContent = 'Ověřit odemčení';
        verifyBtn.addEventListener('click', async () => {
            verifyBtn.disabled = true;
            lockStatus.textContent = 'Ověřuji platbu…';
            lockStatus.className = 'verify-status';
            const res = await window.RozpisThemes.verifyPinkThemeUnlock({ silent: false });
            verifyBtn.disabled = false;
            if (res.unlocked) {
                lockStatus.textContent = 'Růžové téma je odemčené.';
                lockStatus.className = 'verify-status is-ok';
                syncSwatches();
                setTimeout(() => lockModal.classList.add('hidden'), 650);
            } else {
                lockStatus.textContent = res.message || 'Zatím nenalezeno.';
                lockStatus.className = 'verify-status is-warn';
            }
        });
        lockActions.appendChild(verifyBtn);

        const qrBtn = document.createElement('button');
        qrBtn.type = 'button';
        qrBtn.className = 'btn-rz btn-soft';
        qrBtn.textContent = 'Zobrazit QR kód';
        qrBtn.addEventListener('click', () => openSupportModal('tampon'));
        lockActions.appendChild(qrBtn);
    }

    function openLockModal() {
        renderLockModal();
        if (lockModal) lockModal.classList.remove('hidden');
    }

    for (const el of swatches) {
        el.addEventListener('click', () => {
            if (!window.RozpisThemes) return;
            const theme = el.dataset.themePick;
            if (theme === 'pink') {
                if (window.RozpisThemes.isThemeUnlocked('pink')) {
                    window.RozpisThemes.applyTheme('pink', { persist: true, notify: true });
                } else {
                    openLockModal();
                }
            } else {
                window.RozpisThemes.applyTheme(theme, { persist: true, notify: true });
            }
            syncSwatches();
        });
    }

    if (supportBtn) {
        supportBtn.addEventListener('click', () => openSupportModal());
    }

    if (exportSupportBtn) {
        exportSupportBtn.addEventListener('click', () => {
            const expModal = document.getElementById('is-export-modal');
            if (expModal) expModal.classList.add('hidden');
            openSupportModal();
        });
    }

    window.addEventListener('isrozpis:theme-change', syncSwatches);

    window.RozpisSupportModal = {
        open: openSupportModal,
        openLock: openLockModal
    };

    syncSwatches();

    // Tichá jednorázová kontrola při startu, pokud už má uživatel předmět i klíč
    // (při #import= ji spustí checkUrlImport v app.js, aby nešla dvakrát)
    if (
        !window.location.hash.startsWith('#import=') &&
        window.RozpisThemes &&
        !window.RozpisThemes.isThemeUnlocked('pink') &&
        window.RozpisThemes.hasImportedSubject() &&
        window.RozpisThemes.getKeyHash()
    ) {
        window.RozpisThemes.verifyPinkThemeUnlock({ silent: true }).then(syncSwatches);
    }
});
