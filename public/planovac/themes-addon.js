// Propojení 4-tématového přepínače, 15s náhledu a modalu podpory v plánovači.

document.addEventListener('DOMContentLoaded', () => {
    const pills = Array.from(document.querySelectorAll('.theme-pill[data-theme-pick]'));
    const supportBtn = document.getElementById('open-support-btn');
    const exportSupportBtn = document.getElementById('export-open-support-btn');
    const supportModal = document.getElementById('support-modal');
    let supportRendered = false;

    function syncPills() {
        if (!window.RozpisThemes) return;
        const active = window.RozpisThemes.getActiveTheme();
        for (const pill of pills) {
            const theme = pill.dataset.themePick;
            pill.classList.toggle('is-active', theme === active);
            const lockEl = pill.querySelector('[data-lock-for]');
            if (lockEl) {
                lockEl.style.display = window.RozpisThemes.isThemeUnlocked(theme) ? 'none' : 'inline';
            }
        }
    }

    function ensureSupportRendered() {
        if (supportRendered) return;
        supportRendered = true;
        if (window.RozpisTamponCounter) {
            window.RozpisTamponCounter.mount({
                counterEl: document.getElementById('planner-tampon-counter'),
                galleryEl: null,
                compact: true
            });
        }
        if (window.RozpisSupport) {
            window.RozpisSupport.mount(document.getElementById('planner-support-cards'), {
                onThemeUnlocked(theme) {
                    if (window.RozpisThemes) {
                        window.RozpisThemes.unlockTheme(theme);
                    }
                    syncPills();
                    if (supportModal) supportModal.classList.add('hidden');
                }
            });
        }
    }

    function openSupportModal(focusTheme) {
        ensureSupportRendered();
        if (supportModal) {
            supportModal.classList.remove('hidden');
            if (focusTheme) {
                const target = supportModal.querySelector(`[data-support-card="${focusTheme}"]`);
                if (target) {
                    setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
                }
            }
        }
    }

    for (const pill of pills) {
        pill.addEventListener('click', () => {
            if (!window.RozpisThemes) return;
            const theme = pill.dataset.themePick;
            if (theme === 'tampon' || theme === 'charita') {
                if (window.RozpisThemes.isThemeUnlocked(theme)) {
                    window.RozpisThemes.cancelThemePreview(false);
                    window.RozpisThemes.applyTheme(theme, { persist: true, notify: true });
                } else {
                    window.RozpisThemes.previewTheme(theme, 15);
                }
            } else {
                window.RozpisThemes.cancelThemePreview(false);
                window.RozpisThemes.applyTheme(theme, { persist: true, notify: true });
            }
            syncPills();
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

    window.addEventListener('isrozpis:theme-change', syncPills);

    window.RozpisSupportModal = {
        open: openSupportModal
    };

    syncPills();
});
