/**
 * ===================================
 * RozpIS (isrozpis.cz) - APPLICATION
 * Clean standalone schedule planner
 * ===================================
 */

// ==========================================
// STATE MANAGEMENT
// ==========================================

const AppState = {
    // All available subjects from import
    subjects: [],

    // Schedule variants (key: variant name, value: placed items)
    variants: {
        'A': []
    },

    // Current active variant
    currentVariant: 'A',

    // Filters
    filters: {
        instructor: '',
        subject: ''
    },

    // Preferred instructor per subject (key: subjectId, value: instructor name)
    subjectInstructors: {},

    // Režim prváka: držet stejné číslo seminární skupiny napříč předměty 1. ročníku
    groupLock: true,

    // Color palette for subjects - high contrast, distinguishable colors
    colorPalette: [
        '#e63946', // red
        '#2a9d8f', // teal
        '#e9c46a', // yellow/gold
        '#264653', // dark blue
        '#f4a261', // orange
        '#9b5de5', // purple
        '#00f5d4', // cyan
        '#f15bb5', // pink
        '#00bbf9', // sky blue
        '#8ac926', // green
        '#6a4c93', // deep purple
        '#ff6b35'  // bright orange
    ],

    // Next available color index
    nextColorIndex: 0
};

// ==========================================
// CONSTANTS
// ==========================================

const DAYS = ['Po', 'Ut', 'St', 'Ct', 'Pa'];
const DAY_NAMES = {
    'Po': 'Pondělí',
    'Ut': 'Úterý',
    'St': 'Středa',
    'Ct': 'Čtvrtek',
    'Pa': 'Pátek'
};
const BLOCKS = [1, 2, 3, 4, 5, 6];
const BLOCK_TIMES = {
    1: '8:00 - 9:40',
    2: '10:00 - 11:40',
    3: '12:00 - 13:40',
    4: '14:00 - 15:40',
    5: '16:00 - 17:40',
    6: '18:00 - 19:40'
};

// ==========================================
// REŽIM PRVÁKA — SPOLEČNÁ SEMINÁRNÍ SKUPINA
// ==========================================
// Prváci mají povinné předměty rozdělené do seminárních skupin se stejným číslem:
// kdo je ve skupině č. 3 na Teorii práva, je ve trojce i na Římském právu.
// Když student klikne na kterýkoli seminář z tohoto seznamu, RozpIS dosadí stejné
// číslo skupiny i u všech ostatních naimportovaných předmětů 1. ročníku.
// --- GROUP-LOCK-PURE-START (čistý blok bez DOM, testuje se samostatně) ---
const FIRST_YEAR_SUBJECTS = [
    { label: 'Římské právo', match: ['rimske pravo'] },
    { label: 'Obecné právní dějiny', match: ['obecne pravni dejiny'] },
    { label: 'Sociologie práva', match: ['sociologie prava'] },
    { label: 'Teorie práva', match: ['teorie prava'] },
    { label: 'Státověda', match: ['statoveda'] }
];

// 'Římské právo I' -> 'rimske pravo i' (bez diakritiky a interpunkce)
function normalizeSubjectName(name) {
    return String(name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

// Vrátí definici předmětu 1. ročníku, nebo null
function matchFirstYearSubject(subjectName) {
    const normalized = normalizeSubjectName(subjectName);
    if (!normalized) return null;
    return FIRST_YEAR_SUBJECTS.find(def => def.match.some(m => normalized.includes(m))) || null;
}

// Číslo seminární skupiny z libovolného formátu, který chodí z IS:
// 'MP803Z/01' -> 1, 'Sk. 2' -> 2, 'Skupina 03' -> 3, '' -> null
function getGroupNumber(group) {
    const digits = String(group || '').match(/\d+/g);
    if (!digits) return null;
    return parseInt(digits[digits.length - 1], 10);
}
// --- GROUP-LOCK-PURE-END ---

// ==========================================
// DOM ELEMENTS
// ==========================================

const DOM = {
    // Lists
    subjectList: document.getElementById('subject-list'),
    seminarList: document.getElementById('seminar-list'),

    // Režim prváka
    groupLockSection: document.getElementById('group-lock-section'),
    groupLockToggle: document.getElementById('group-lock-toggle'),
    groupLockHint: document.getElementById('group-lock-hint'),
    groupLockStatusCard: document.getElementById('group-lock-status-card'),

    // Filters
    instructorFilter: document.getElementById('instructor-filter'),
    subjectFilter: document.getElementById('subject-filter'),

    // Variants
    variantSelect: document.getElementById('variant-select'),
    addVariantBtn: document.getElementById('add-variant-btn'),
    deleteVariantBtn: document.getElementById('delete-variant-btn'),

    // Stats
    
    statFreeBlocks: document.getElementById('stat-free-blocks'),
    statBusiestDay: document.getElementById('stat-busiest-day'),

    // Warnings
    conflictWarning: document.getElementById('conflict-warning'),
    conflictMessage: document.getElementById('conflict-message'),

    // Buttons
    importBtn: document.getElementById('import-btn'),
    exportBtn: document.getElementById('export-btn'),
    printBtn: document.getElementById('print-btn'),
    // shareBtn removed
    exportIsBtn: document.getElementById('export-is-btn'),

    // Variant controls
    importModal: document.getElementById('import-modal'),
    // shareModal removed
    exportModal: document.getElementById('export-modal'),
    exportIsModal: document.getElementById('is-export-modal'),

    // IS Export elements
    isExportText: document.getElementById('is-export-text'),
    copyIsExportBtn: document.getElementById('copy-is-export-btn'),

    // Import
    importData: document.getElementById('import-data'),
    mergeImport: document.getElementById('merge-import'),
    importConfirmBtn: document.getElementById('import-confirm-btn'),

    // Share
    shareLink: document.getElementById('share-link'),
    copyShareLinkBtn: document.getElementById('copy-share-link-btn'),

    // AI
    copyPromptBtn: document.getElementById('copy-prompt-btn'),

    // Export
    exportJsonBtn: document.getElementById('export-json-btn'),
    exportPngBtn: document.getElementById('export-png-btn'),

    // Toast
    toastContainer: document.getElementById('toast-container')
};

// ==========================================
// INITIALIZATION
// ==========================================

document.addEventListener('DOMContentLoaded', async () => {
    // Initialize theme first (instant, no flash)
    initTheme();

    // Initialize planner directly (no licensing, 100% free)
    await startPlanner();

    initEventListeners();
    initThemeToggle();
});

// ==========================================
// THEME MANAGEMENT (light, dark, pink)
// ==========================================

const THEME_STORAGE_KEY = 'isrozpis_theme';
const THEME_UNLOCK_PREFIX = 'isrozpis_unlocked_';
const KEY_HASH_STORAGE_KEY = 'isrozpis_key_hash';
const VALID_THEMES = ['light', 'dark', 'pink', 'ostrava'];
const BONUS_THEMES = ['pink'];
const THEME_LABELS = {
    light: 'Světlé téma',
    dark: 'Tmavé téma',
    pink: 'Růžové téma',
    ostrava: 'Charita Ostrava'
};

function normalizeUcoDigits(raw) {
    return String(raw || '').replace(/\D/g, '').replace(/^0+/, '');
}

async function hashUcoLocal(rawUco) {
    const norm = normalizeUcoDigits(rawUco);
    if (!norm || norm.length < 4 || !window.crypto?.subtle) return null;
    const bytes = new TextEncoder().encode('isrozpis-pink-key:' + norm);
    const digest = await window.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

function saveKeyHash(hash) {
    if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/i.test(hash.trim())) return false;
    try {
        localStorage.setItem(KEY_HASH_STORAGE_KEY, hash.trim().toLowerCase());
        return true;
    } catch {
        return false;
    }
}

function getKeyHash() {
    try {
        const val = localStorage.getItem(KEY_HASH_STORAGE_KEY);
        return val && /^[a-f0-9]{64}$/i.test(val) ? val.toLowerCase() : null;
    } catch {
        return null;
    }
}

function hasImportedSubject() {
    return Array.isArray(AppState.subjects) && AppState.subjects.length > 0;
}

function isThemeUnlocked(theme) {
    if (!BONUS_THEMES.includes(theme)) return true;
    try {
        return localStorage.getItem(THEME_UNLOCK_PREFIX + theme) === '1'
            || localStorage.getItem(THEME_UNLOCK_PREFIX + 'tampon') === '1';
    } catch {
        return false;
    }
}

function unlockTheme(theme = 'pink', options = {}) {
    if (!BONUS_THEMES.includes(theme)) return;
    try {
        localStorage.setItem(THEME_UNLOCK_PREFIX + theme, '1');
    } catch {}
    if (options.activate !== false) {
        applyTheme(theme, { persist: true, notify: options.notify !== false });
    } else {
        window.dispatchEvent(new CustomEvent('isrozpis:theme-change', { detail: { theme: getCurrentTheme(), unlocked: true } }));
    }
}

async function verifyPinkThemeUnlock({ keyHashOverride = null, silent = false } = {}) {
    const hash = keyHashOverride && /^[a-f0-9]{64}$/i.test(keyHashOverride)
        ? keyHashOverride.toLowerCase()
        : getKeyHash();

    if (!hash) {
        return { unlocked: false, reason: 'missing_key', message: 'Nejprve si přidej první předmět přes rozšíření, abych mohl ověřit tvoje UČO.' };
    }

    try {
        const res = await fetch('/api/verify-donation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ keyHash: hash })
        });
        const data = await res.json();
        if (data && data.unlocked) {
            saveKeyHash(hash);
            if (hasImportedSubject()) {
                unlockTheme('pink', { activate: !silent, notify: !silent });
                if (silent && typeof showToast === 'function') {
                    showToast('Růžové téma je odemčené — najdeš ho v přepínači témat.', 'success');
                }
                return { unlocked: true, message: data.message || 'Růžové téma je odemčené.' };
            }
            return {
                unlocked: false,
                paid: true,
                reason: 'need_subject',
                message: 'Platba je ověřená. Růžové téma se aktivuje hned poté, co si přidáš první předmět.'
            };
        }
        return { unlocked: false, reason: 'not_found', message: data?.message || 'Platbu s tímto UČO jako variabilním symbolem (100+ Kč) jsem zatím nenašel.' };
    } catch {
        return { unlocked: false, reason: 'network', message: 'Ověřování teď neodpovídá, zkus to prosím za chvíli.' };
    }
}

function updateHeaderLogo(theme) {
    const isLogo = document.querySelector('.header-is-logo');
    if (isLogo) {
        isLogo.src = theme === 'dark' ? 'images_dark.png?v=43' : 'images.png?v=43';
    }
    const brandLogo = document.querySelector('.header-logo-img');
    if (brandLogo) {
        if (theme === 'pink') {
            brandLogo.src = 'logo-pink.png?v=1';
        } else if (theme === 'ostrava') {
            brandLogo.src = 'logo-ostrava.png?v=1';
        } else {
            brandLogo.src = 'logo.png?v=43';
        }
    }
    const sigImg = document.querySelector('.header-signature');
    if (sigImg) {
        if (theme === 'pink') {
            sigImg.src = 'podpis-pink.png?v=1';
        } else if (theme === 'ostrava') {
            sigImg.src = 'podpis-ostrava.png?v=1';
        } else {
            sigImg.src = 'podpis.png?v=43';
        }
    }
}

function applyTheme(theme, options = {}) {
    const { persist = true, notify = false, forcePreview = false } = options;
    let normalized = theme === 'tampon' ? 'pink' : theme;
    const safeTheme = VALID_THEMES.includes(normalized) ? normalized : 'light';
    if (BONUS_THEMES.includes(safeTheme) && !isThemeUnlocked(safeTheme) && !forcePreview) {
        return applyTheme('light', { persist, notify: false });
    }
    document.documentElement.setAttribute('data-theme', safeTheme);
    updateHeaderLogo(safeTheme);
    if (persist && !forcePreview) {
        try {
            localStorage.setItem(THEME_STORAGE_KEY, safeTheme);
        } catch {}
    }
    window.dispatchEvent(new CustomEvent('isrozpis:theme-change', { detail: { theme: safeTheme } }));
    if (notify && typeof showToast === 'function') {
        const msg = safeTheme === 'ostrava'
            ? 'Téma Charita Ostrava aktivováno — podpořit je můžeš přes QR v sekci Podpořit.'
            : (THEME_LABELS[safeTheme] || safeTheme) + ' aktivováno';
        showToast(msg, 'info');
    }
    return safeTheme;
}

function initTheme() {
    // Volitelný neperzistentní náhled ?preview=pink pro rychlou vizuální kontrolu
    try {
        const url = new URL(window.location.href);
        const previewParam = url.searchParams.get('preview');
        if (previewParam === 'pink' || previewParam === 'ostrava') {
            applyTheme(previewParam, { persist: false, notify: false, forcePreview: true });
            url.searchParams.delete('preview');
            window.history.replaceState(null, '', url.pathname + url.search + url.hash);
            return;
        }
    } catch {}

    let savedTheme = null;
    try {
        savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    } catch {}
    if (savedTheme === 'tampon') savedTheme = 'pink';

    let activeTheme = 'light';
    if (savedTheme && VALID_THEMES.includes(savedTheme)) {
        activeTheme = BONUS_THEMES.includes(savedTheme) && !isThemeUnlocked(savedTheme) ? 'light' : savedTheme;
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        activeTheme = 'dark';
    }

    applyTheme(activeTheme, { persist: false, notify: false });
}

function initThemeToggle() {
    const themeContainer = document.querySelector('.theme-toggle-container');
    if (themeContainer) {
        themeContainer.addEventListener('click', toggleTheme);
    }

    if (window.matchMedia) {
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
            try {
                if (!localStorage.getItem(THEME_STORAGE_KEY)) {
                    applyTheme(e.matches ? 'dark' : 'light', { persist: false, notify: false });
                }
            } catch {}
        });
    }
}

function toggleTheme() {
    const currentTheme = getCurrentTheme();
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    applyTheme(newTheme, { persist: true, notify: true });
}

function getCurrentTheme() {
    return document.documentElement.getAttribute('data-theme') || 'light';
}

window.RozpisThemes = {
    applyTheme,
    unlockTheme,
    isThemeUnlocked,
    getActiveTheme: getCurrentTheme,
    getKeyHash,
    saveKeyHash,
    hasImportedSubject,
    verifyPinkThemeUnlock,
    hashUcoLocal,
    VALID_THEMES,
    BONUS_THEMES,
    THEME_LABELS
};

window.RozpisState = {
    getSnapshot: () => ({
        subjects: AppState.subjects,
        currentVariant: AppState.currentVariant,
        placed: AppState.variants[AppState.currentVariant] || []
    })
};

// NeonOrbs removed as it refers to a non-existent particle-canvas element.


// ==========================================
// 💕 EASTER EGG - LOVE SECRET
// ==========================================

const EasterEgg = {
    secretWord: 'love',
    typedKeys: '',
    active: false,

    init() {
        document.addEventListener('keydown', (e) => this.checkKey(e));
    },

    checkKey(e) {
        // Ignore if typing in input field
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

        const key = e.key.toLowerCase();

        // Only track letters
        if (key.length === 1 && key.match(/[a-z]/)) {
            this.typedKeys += key;

            // Keep only last 4 characters
            if (this.typedKeys.length > 4) {
                this.typedKeys = this.typedKeys.slice(-4);
            }

            // Check for secret word
            if (this.typedKeys === this.secretWord) {
                this.showLove();
                this.typedKeys = '';
            }
        }
    },

    showLove() {
        if (this.active) return;
        this.active = true;

        // Create overlay
        const overlay = document.createElement('div');
        overlay.id = 'love-overlay';
        overlay.innerHTML = `
            <div class="love-content">
                <div class="love-heart">❤️</div>
                <div class="love-text">I love you too!</div>
            </div>
        `;
        overlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0, 0, 0, 0.8);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 99999;
            cursor: pointer;
            animation: love-fade-in 0.5s ease;
        `;

        document.body.appendChild(overlay);

        // Add styles
        const style = document.createElement('style');
        style.id = 'love-styles';
        style.textContent = `
            @keyframes love-fade-in {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            @keyframes love-heart-beat {
                0%, 100% { transform: scale(1); }
                25% { transform: scale(1.2); }
                50% { transform: scale(1); }
                75% { transform: scale(1.3); }
            }
            @keyframes love-text-glow {
                0%, 100% { text-shadow: 0 0 20px #ff6b9d, 0 0 40px #ff6b9d; }
                50% { text-shadow: 0 0 40px #ff6b9d, 0 0 80px #ff6b9d, 0 0 120px #ff6b9d; }
            }
            .love-content {
                text-align: center;
            }
            .love-heart {
                font-size: 150px;
                animation: love-heart-beat 1s ease infinite;
                filter: drop-shadow(0 0 30px #ff6b9d);
            }
            .love-text {
                font-size: 3rem;
                color: #ff6b9d;
                font-weight: bold;
                margin-top: 20px;
                animation: love-text-glow 2s ease infinite;
                font-family: 'Outfit', sans-serif;
            }
        `;
        document.head.appendChild(style);

        // Close on click
        overlay.addEventListener('click', () => {
            overlay.remove();
            style.remove();
            this.active = false;
        });

        // Auto close after 5 seconds
        setTimeout(() => {
            if (document.getElementById('love-overlay')) {
                overlay.remove();
                style.remove();
                this.active = false;
            }
        }, 5000);
    }
};

// Initialize easter egg
document.addEventListener('DOMContentLoaded', () => {
    EasterEgg.init();
});

async function startPlanner() {
    loadFromLocalStorage();
    renderAll();
    checkUrlParams();
}

function initEventListeners() {
    // Header buttons
    if (DOM.importBtn) {
        DOM.importBtn.addEventListener('click', () => openModal('import-modal'));
    }
    if (DOM.exportBtn) {
        DOM.exportBtn.addEventListener('click', () => openModal('export-modal'));
    }
    if (DOM.printBtn) {
        DOM.printBtn.addEventListener('click', () => window.print());
    }
    // DOM.shareBtn listener removed
    if (DOM.exportIsBtn) {
        DOM.exportIsBtn.addEventListener('click', showIsExportModal);
    }
    // DOM.aiPromptBtn.addEventListener('click', () => openModal('ai-modal'));

    // Režim prváka — společná seminární skupina
    if (DOM.groupLockToggle) {
        DOM.groupLockToggle.addEventListener('change', (e) => {
            AppState.groupLock = e.target.checked;
            saveToLocalStorage();
            renderGroupLockPanel();
            renderSchedule();
            renderSeminarList();
            renderSubjectList();
            showToast(
                AppState.groupLock
                    ? 'Režim prváka zapnut — semináře se drží na stejném čísle skupiny.'
                    : 'Režim prváka vypnut — každý předmět si vybíráš zvlášť.',
                'info'
            );
        });
    }

    // Variants
    DOM.addVariantBtn.addEventListener('click', addVariant);
    DOM.deleteVariantBtn.addEventListener('click', deleteVariant);
    // Delete All Handler
    const resetBtn = document.getElementById('reset-all-btn');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            if (confirm('POZOR: Opravdu chcete smazat úplně všechna data?\n\n- Smaže všechny varianty\n- Smaže všechny předměty\n- Obnoví aplikaci do továrního nastavení\n\nTato akce je nevratná!')) {
                localStorage.removeItem(STORAGE_KEY);
                location.reload(); // Hard reload is safest to clear memory state
            }
        });
    }
    DOM.variantSelect.addEventListener('change', (e) => {
        AppState.currentVariant = e.target.value;
        saveToLocalStorage();
        renderSubjectList(); // Updates checkboxes
        renderSeminarList(); // Updates list
        renderSchedule();    // Updates grid
        updateStats();       // Updates stats
    });

    // Filters
    if (DOM.instructorFilter) {
        DOM.instructorFilter.addEventListener('change', (e) => {
            AppState.filters.instructor = e.target.value;
            renderSeminarList();
        });
    }
    if (DOM.subjectFilter) {
        DOM.subjectFilter.addEventListener('change', (e) => {
            AppState.filters.subject = e.target.value;
            renderSeminarList();
        });
    }

    // Import modal
    DOM.importConfirmBtn.addEventListener('click', handleImport);

    // File import handler
    const fileInput = document.getElementById('import-file-input');
    if (fileInput) {
        fileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = (event) => {
                try {
                    const json = JSON.parse(event.target.result);
                    DOM.importData.value = JSON.stringify(json, null, 2);
                    showToast('Soubor načten!', 'success');
                } catch (err) {
                    showToast('Chyba při čtení JSON souboru!', 'error');
                }
            };
            reader.readAsText(file);
        });
    }

    if (DOM.copyShareLinkBtn) {
        DOM.copyShareLinkBtn.addEventListener('click', copyShareLink);
    }

    if (DOM.exportIsBtn) {
        DOM.exportIsBtn.addEventListener('click', showIsExportModal);
    }

    if (DOM.copyIsExportBtn) {
        DOM.copyIsExportBtn.addEventListener('click', copyIsExportText);
    }

    // Share modal
    // The original DOM.copyShareLinkBtn listener was replaced by the if (DOM.copyShareLinkBtn) block above.

    // Export modal
    DOM.exportJsonBtn.addEventListener('click', exportAsJson);
    DOM.exportPngBtn.addEventListener('click', exportAsPng);

    // Modal close buttons
    document.querySelectorAll('.modal-close, .btn-secondary[data-modal]').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const modalId = e.target.dataset.modal;
            if (modalId) closeModal(modalId);
        });
    });

    // Close modal on backdrop click
    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.add('hidden');
            }
        });
    });

    // Drag and drop on schedule cells
    document.querySelectorAll('.schedule-cell').forEach(cell => {
        cell.addEventListener('dragover', handleDragOver);
        cell.addEventListener('dragleave', handleDragLeave);
        cell.addEventListener('drop', handleDrop);
    });

    // Cell click for seminar picker
    // initCellClickHandlers(); // undefined function

    // Deselect subjects when clicking outside (registered once here, not per-render)
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.subject-item') && !e.target.closest('.cell-option')) {
            DOM.subjectList?.querySelectorAll('.subject-item').forEach(i => i.classList.remove('selected'));
            highlightSubjectInGrid(null);
        }
    });
}

// ==========================================
// RENDERING
// ==========================================

function renderAll() {
    renderSubjectList();
    renderSeminarList();
    renderGroupLockPanel();
    // renderFilters(); // function removed
    renderVariants();
    renderSchedule();
    updateStats();
}

function renderSubjectList() {
    if (AppState.subjects.length === 0) {
        DOM.subjectList.innerHTML = '<p class="empty-state">Zatím žádné předměty. Použijte Import pro nahrání dat.</p>';
        return;
    }

    const currentSchedule = AppState.variants[AppState.currentVariant] || [];

    DOM.subjectList.innerHTML = AppState.subjects.map(subject => {
        const hasSeminar = currentSchedule.some(item =>
            item.type === 'seminar' && String(item.subjectId) === String(subject.id)
        );

        const escHtml = (val) => String(val ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        const escAttr = (val) => escHtml(val).replace(/"/g, '&quot;');

        // Get unique instructors for this subject's seminars
        const instructors = [...new Set((subject.seminars || []).map(s => String(s.instructor || '').trim()).filter(Boolean))];
        const selectedInstructors = AppState.subjectInstructors[subject.id] || [];

        // Build instructor checkboxes if more than 1 instructor
        let instructorCheckboxes = '';
        if (instructors.length > 1) {
            instructorCheckboxes = `
                <div class="subject-instructor-checkboxes" data-subject-id="${escAttr(subject.id)}">
                    ${instructors.map(i => `
                        <label class="instructor-checkbox" title="${escAttr(i)}">
                            <input type="checkbox" value="${escAttr(i)}" ${selectedInstructors.includes(i) ? 'checked' : ''}>
                            <span>${escHtml(i)}</span>
                        </label>
                    `).join('')}
                </div>
            `;
        } else if (instructors.length === 1) {
            instructorCheckboxes = `<span class="subject-instructor-single" title="${escAttr(instructors[0])}">Vyučující: ${escHtml(instructors[0])}</span>`;
        }

        const isFirstYearSubject = isGroupLockActive() && matchFirstYearSubject(subject.name);
        const lockIconHtml = (isFirstYearSubject && hasSeminar) ? `
            <span class="subject-lock-icon" title="Režim prváka: Seminární skupina je fixnutá">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor">
                    <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/>
                </svg>
            </span>
        ` : '';

        return `
        <div class="subject-item ${hasSeminar ? 'has-seminar' : ''}" data-subject-id="${escAttr(subject.id)}">
            <div class="subject-header">
                <div class="subject-header-top">
                    <input type="color" class="subject-color-input" value="${escAttr(subject.color)}" title="Změnit barvu">
                    <span class="subject-name" title="${escAttr(subject.name)}">${escHtml(subject.name)}</span>
                    <button type="button" class="subject-delete" title="Smazat předmět" aria-label="Smazat předmět">&times;</button>
                </div>
                <div class="subject-header-meta">
                    <input type="text" class="subject-abbr-input" value="${escAttr(getSubjectAbbreviation(subject.name, subject.id))}" maxlength="4" title="Zkratka">
                    ${lockIconHtml}
                    ${hasSeminar ? '<span class="subject-badge has-seminar-badge" title="Seminář vybrán"><img src="check_muni.png" alt="✓" style="width:13px;height:13px;display:block;"></span>' : `<span class="subject-badge">${(subject.seminars?.length || 0)} sem.</span>`}
                </div>
            </div>
            ${instructorCheckboxes ? `<div class="subject-instructor-row">${instructorCheckboxes}</div>` : ''}
        </div>
    `}).join('');

    // Add click handlers for filtering
    DOM.subjectList.querySelectorAll('.subject-item').forEach(item => {
        item.addEventListener('click', (e) => {
            // Ignore if clicking interactive elements
            if (e.target.matches('.subject-delete, input, .subject-color-input, .subject-abbr-input')) return;
            if (e.target.closest('.instructor-checkbox')) return;

            const subjectId = item.dataset.subjectId;
            if (DOM.subjectFilter) DOM.subjectFilter.value = subjectId;
            AppState.filters.subject = subjectId;
            renderSeminarList();
            // Highlighting moved to hover with delay
            // highlightSubjectInGrid(subjectId);

            // Toggle selected class
            DOM.subjectList.querySelectorAll('.subject-item').forEach(i => i.classList.remove('selected'));
            item.classList.add('selected');
        });

        // Add hover handlers with delay
        let highlightTimeout;
        item.addEventListener('mouseenter', () => {
            const subjectId = item.dataset.subjectId;
            highlightTimeout = setTimeout(() => {
                highlightSubjectInGrid(subjectId);
            }, 1000); // 1 second delay
        });

        item.addEventListener('mouseleave', () => {
            clearTimeout(highlightTimeout);
            highlightSubjectInGrid(null); // Clear highlight immediately
        });
    });

    // Deselect when clicking outside — handler moved to initEventListeners to avoid memory leak

    // Color change handlers
    DOM.subjectList.querySelectorAll('.subject-color-input').forEach(input => {
        input.addEventListener('change', (e) => {
            e.stopPropagation();
            const subjectId = e.target.closest('.subject-item').dataset.subjectId;
            const subject = AppState.subjects.find(s => String(s.id) === String(subjectId));
            if (subject) {
                subject.color = e.target.value;
                saveToLocalStorage();
                renderSchedule();
            }
        });

        // Prevent click propagation
        input.addEventListener('click', e => e.stopPropagation());
    });

    // Abbreviation change handlers
    DOM.subjectList.querySelectorAll('.subject-abbr-input').forEach(input => {
        input.addEventListener('change', (e) => {
            e.stopPropagation();
            const subjectId = e.target.closest('.subject-item').dataset.subjectId;
            const subject = AppState.subjects.find(s => String(s.id) === String(subjectId));
            if (subject) {
                let newAbbr = e.target.value.toUpperCase();
                const abbrLower = newAbbr.toLowerCase();

                // 🎮 Easter eggs for special abbreviations
                if (abbrLower.includes('shit')) {
                    newAbbr = '💩 ' + newAbbr;
                    showToast('💩 Well... that\'s one way to name it!', 'info');
                } else if (abbrLower.includes('fuck')) {
                    newAbbr = '🤬 ' + newAbbr;
                    showToast('🤬 Woah, someone\'s frustrated!', 'info');
                } else if (abbrLower.includes('hell')) {
                    newAbbr = '🔥 ' + newAbbr;
                    showToast('🔥 To bude peklo...', 'info');
                }

                subject.abbr = newAbbr;
                saveToLocalStorage();
                renderSchedule(); // Re-render to show new abbreviation
            }
        });

        // Prevent click propagation
        input.addEventListener('click', e => e.stopPropagation());
    });

    // Add delete handlers
    DOM.subjectList.querySelectorAll('.subject-delete').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const subjectId = btn.closest('.subject-item').dataset.subjectId;
            deleteSubject(subjectId);
        });
    });

    // Add instructor checkbox handlers
    DOM.subjectList.querySelectorAll('.subject-instructor-checkboxes').forEach(container => {
        const subjectId = container.dataset.subjectId;

        container.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
            checkbox.addEventListener('change', (e) => {
                e.stopPropagation();

                // Get all checked instructors for this subject
                const checkedInstructors = [...container.querySelectorAll('input:checked')]
                    .map(cb => cb.value);

                AppState.subjectInstructors[subjectId] = checkedInstructors;
                saveToLocalStorage();

                // Immediately update schedule
                renderSchedule();

                const count = checkedInstructors.length;
                showToast(count > 0 ? `Vybráno ${count} vyučující(ch)` : 'Zobrazeni všichni vyučující', 'info');
            });

            checkbox.addEventListener('click', (e) => {
                e.stopPropagation();
            });
        });
    });
}

function renderSeminarList() {
    // Get all seminars from all subjects
    let seminars = [];

    AppState.subjects.forEach(subject => {
        if (subject.seminars) {
            subject.seminars.forEach(seminar => {
                seminars.push({
                    ...seminar,
                    subjectId: subject.id,
                    subjectName: subject.name,
                    subjectColor: subject.color,
                    type: 'seminar'
                });
            });
        }
    });

    // Apply filters
    if (AppState.filters.instructor) {
        seminars = seminars.filter(s => s.instructor === AppState.filters.instructor);
    }
    if (AppState.filters.subject) {
        seminars = seminars.filter(s => String(s.subjectId) === String(AppState.filters.subject));
    }

    // Filter out already placed seminars for this subject
    const currentSchedule = AppState.variants[AppState.currentVariant] || [];
    seminars = seminars.filter(seminar => {
        // Check if this seminar OR another seminar from same subject is already placed
        const placedForSubject = currentSchedule.find(item =>
            item.type === 'seminar' && String(item.subjectId) === String(seminar.subjectId)
        );
        return !placedForSubject;
    });

    if (seminars.length === 0) {
        const message = AppState.subjects.length === 0
            ? 'Semináře se zobrazí po importu dat.'
            : 'Všechny semináře jsou již umístěny nebo filtrovány.';
        DOM.seminarList.innerHTML = `<p class="empty-state">${message}</p>`;
        window.dispatchEvent(new CustomEvent('isrozpis:schedule-rendered'));
        return;
    }

    const currentLockedGroupForList = getCurrentLockedGroupNumber();
    const escAttr = (val) => String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    DOM.seminarList.innerHTML = seminars.map(seminar => {
        const isFirstYear = matchFirstYearSubject(seminar.subjectName);
        const semGroupNum = getGroupNumber(seminar.group);
        const isMatchingLocked = isGroupLockActive() && isFirstYear && currentLockedGroupForList !== null && semGroupNum === currentLockedGroupForList;

        const groupBadgeHtml = isMatchingLocked ? `
            <span class="seminar-group is-matching-locked" title="Tato skupina odpovídá vašemu fixnutému rozvrhu prváka">
                <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor">
                    <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/>
                </svg>
                ${seminar.group || ''} (Fixnuto)
            </span>
        ` : `<span class="seminar-group">${seminar.group || ''}</span>`;

        return `
        <div class="seminar-item"
             data-subject-id="${escAttr(seminar.subjectId)}"
             data-seminar-group="${escAttr(seminar.group || '')}"
             style="cursor: pointer; border-left-color: ${seminar.subjectColor}">
            <div class="seminar-header">
                <span class="seminar-name">${seminar.subjectName}</span>
                ${groupBadgeHtml}
            </div>
            <div class="seminar-details">
                <span>📅 ${DAY_NAMES[seminar.day] || seminar.day}</span>
                <span>🕐 ${BLOCK_TIMES[seminar.block] || ''}</span>
                <span>📍 ${seminar.room || '?'}</span>
            </div>
            <div class="seminar-details">
                <span>👨‍🏫 ${seminar.instructor || '?'}</span>
            </div>
        </div>
        `;
    }).join('');

    // Add click handler to add seminar
    DOM.seminarList.querySelectorAll('.seminar-item').forEach((item, index) => {
        item.addEventListener('click', () => {
            addSeminarDirectly(seminars[index]);
        });
    });

    window.dispatchEvent(new CustomEvent('isrozpis:schedule-rendered'));
}

// ==========================================
// REŽIM PRVÁKA — LOGIKA A PANEL
// ==========================================

// Předměty 1. ročníku, které student skutečně naimportoval
function getFirstYearSubjects() {
    return AppState.subjects.filter(subject => matchFirstYearSubject(subject.name));
}

// Zámek dává smysl až od dvou předmětů — u jednoho není co držet pohromadě
function isGroupLockActive() {
    return AppState.groupLock !== false && getFirstYearSubjects().length >= 2;
}

// Po vložení semináře dosadí stejné číslo skupiny i u ostatních předmětů 1. ročníku.
// Vrací přehled { groupNumber, linked, missing } pro hlášku, nebo null když se nic nedělo.
function applyGroupLock(placedItem) {
    if (!isGroupLockActive()) return null;
    if (!matchFirstYearSubject(placedItem.subjectName)) return null;

    const groupNumber = getGroupNumber(placedItem.group);
    if (groupNumber === null) return null;

    const schedule = AppState.variants[AppState.currentVariant];
    const linked = [];
    const missing = [];

    getFirstYearSubjects().forEach(subject => {
        if (String(subject.id) === String(placedItem.subjectId)) return;

        const target = (subject.seminars || []).find(sem => getGroupNumber(sem.group) === groupNumber);
        if (!target) {
            missing.push(subject.name);
            return;
        }

        const existingIndex = schedule.findIndex(
            item => item.type === 'seminar' && String(item.subjectId) === String(subject.id)
        );
        if (existingIndex !== -1) {
            // Už tam stejná skupina sedí — není co přepisovat
            if (String(schedule[existingIndex].id) === String(target.id)) return;
            schedule.splice(existingIndex, 1);
        }

        schedule.push({
            id: target.id,
            day: target.day,
            block: target.block,
            week: target.week || 'both',
            room: target.room,
            instructor: target.instructor,
            group: target.group,
            subjectId: subject.id,
            subjectName: subject.name,
            subjectColor: subject.color,
            type: 'seminar'
        });
        linked.push(subject.name);
    });

    return { groupNumber, linked, missing };
}

function announceGroupLock(result) {
    if (!result) return;
    if (result.linked.length > 0) {
        showToast(`Skupina č. ${result.groupNumber} dosazena i u: ${result.linked.join(', ')}`, 'success');
    }
    if (result.missing.length > 0) {
        showToast(`Skupina č. ${result.groupNumber} v datech chybí u: ${result.missing.join(', ')}`, 'warning');
    }
}

// Vrátí číslo aktuálně uzamčené seminární skupiny prváka (pokud je aspoň jeden seminář prváka v rozvrhu), nebo null
function getCurrentLockedGroupNumber() {
    if (!isGroupLockActive()) return null;
    const schedule = AppState.variants[AppState.currentVariant] || [];
    for (const item of schedule) {
        if (item.type === 'seminar' && matchFirstYearSubject(item.subjectName)) {
            const num = getGroupNumber(item.group);
            if (num !== null) return num;
        }
    }
    return null;
}

function renderGroupLockPanel() {
    if (!DOM.groupLockSection) return;

    const firstYear = getFirstYearSubjects();

    // Panel se ukazuje jen prvákům — tj. když jsou naimportované aspoň dva jejich předměty
    if (firstYear.length < 2) {
        DOM.groupLockSection.style.display = 'none';
        return;
    }

    DOM.groupLockSection.style.display = '';

    const enabled = AppState.groupLock !== false;
    if (DOM.groupLockToggle) DOM.groupLockToggle.checked = enabled;

    const lockedGroupNum = getCurrentLockedGroupNumber();

    // Grafická karta se zámečkem a stavem
    const statusCard = DOM.groupLockStatusCard || document.getElementById('group-lock-status-card');
    if (statusCard) {
        if (!enabled) {
            statusCard.className = 'group-lock-status-card is-unlocked';
            statusCard.innerHTML = `
                <div class="lock-graphic-icon unlocked" title="Zámek odemknut">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                        <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6h2c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z"/>
                    </svg>
                </div>
                <div class="lock-status-content">
                    <span class="lock-status-title">Zámek skupin je odemknutý</span>
                    <span class="lock-status-desc">Semináře můžeš volit jednotlivě bez vázání skupin</span>
                </div>
            `;
        } else if (lockedGroupNum !== null) {
            statusCard.className = 'group-lock-status-card is-locked';
            statusCard.innerHTML = `
                <div class="lock-graphic-icon locked" title="Fixnutá skupina">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                        <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/>
                    </svg>
                </div>
                <div class="lock-status-content">
                    <span class="lock-status-title">Fixnuto na skupině č. ${lockedGroupNum}</span>
                    <span class="lock-status-desc">Všechny povinné předměty 1. ročníku drží tuto skupinu</span>
                </div>
            `;
        } else {
            statusCard.className = 'group-lock-status-card is-ready';
            statusCard.innerHTML = `
                <div class="lock-graphic-icon ready" title="Zámek připraven">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                        <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/>
                    </svg>
                </div>
                <div class="lock-status-content">
                    <span class="lock-status-title">Fixování skupin aktivní</span>
                    <span class="lock-status-desc">Kliknutím na libovolný seminář se skupina nastaví všem</span>
                </div>
            `;
        }
    }

    if (DOM.groupLockHint) {
        const names = firstYear.map(subject => subject.name).join(', ');
        DOM.groupLockHint.textContent = enabled
            ? `Synchronizované předměty: ${names}`
            : `Vypnuto. Předměty 1. ročníku: ${names}`;
    }
}

function updateFilters() {
    const instructors = new Set();
    AppState.subjects.forEach(subject => {
        subject.lectures?.forEach(l => instructors.add(l.instructor));
        subject.seminars?.forEach(s => instructors.add(s.instructor));
    });

    if (DOM.instructorFilter) {
        DOM.instructorFilter.innerHTML = '<option value="">Všichni</option>' +
            [...instructors].filter(i => i).sort().map(i => `<option value="${i}">${i}</option>`).join('');
    }

    if (DOM.subjectFilter) {
        DOM.subjectFilter.innerHTML = '<option value="">Všechny</option>' +
            AppState.subjects.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
    }
}

function renderVariants() {
    const variants = Object.keys(AppState.variants);
    DOM.variantSelect.innerHTML = variants.map(v =>
        `<option value="${v}" ${v === AppState.currentVariant ? 'selected' : ''}>Varianta ${v}</option>`
    ).join('');
}

function renderSchedule() {
    // Clear all cells
    document.querySelectorAll('.schedule-cell').forEach(cell => {
        cell.innerHTML = '';
        cell.classList.remove('has-conflict');
    });

    const schedule = AppState.variants[AppState.currentVariant] || [];
    const conflicts = [];

    // Helper function to get target cells based on week type
    const getTargetCells = (day, block, weekType) => {
        const weeks = [];
        if (!weekType || weekType === 'both') {
            weeks.push('odd', 'even');
        } else {
            weeks.push(weekType);
        }
        return weeks.map(week =>
            document.querySelector(`.schedule-cell[data-day="${day}"][data-block="${block}"][data-week="${week}"]`)
        ).filter(cell => cell);
    };

    // Place selected items
    schedule.forEach(item => {
        const cells = getTargetCells(item.day, item.block, item.week);

        // Ensure abbr is up to date
        const subject = AppState.subjects.find(s => String(s.id) === String(item.subjectId));
        if (subject) {
            item.subjectAbbr = getSubjectAbbreviation(subject.name, subject.id);
        }

        cells.forEach(cell => {
            const itemEl = createScheduleItemElement(item);
            cell.appendChild(itemEl);

            // Check for conflicts (multiple items in same cell)
            if (cell.querySelectorAll('.schedule-item').length > 1) {
                conflicts.push({ day: item.day, block: item.block, week: cell.dataset.week });
                cell.classList.add('has-conflict');
            }
        });
    });

    // Add all lectures automatically for imported subjects
    AppState.subjects.forEach(subject => {
        if (subject.lectures) {
            subject.lectures.forEach(lecture => {
                const cells = getTargetCells(lecture.day, lecture.block, lecture.week);
                cells.forEach(cell => {
                    const lectureItem = {
                        ...lecture,
                        subjectId: subject.id,
                        subjectName: subject.name,
                        subjectAbbr: getSubjectAbbreviation(subject.name, subject.id),
                        subjectColor: subject.color,
                        type: 'lecture'
                    };
                    const itemEl = createScheduleItemElement(lectureItem);
                    cell.appendChild(itemEl);

                    if (cell.querySelectorAll('.schedule-item').length > 1) {
                        conflicts.push({ day: lecture.day, block: lecture.block, week: cell.dataset.week });
                        cell.classList.add('has-conflict');
                    }
                });
            });
        }
    });

    // Show available seminars as inline options in each cell
    renderAvailableSeminarsInCells();

    // Show conflict warning
    if (conflicts.length > 0) {
        if (DOM.conflictWarning) DOM.conflictWarning.classList.remove('hidden');
        if (DOM.conflictMessage) DOM.conflictMessage.textContent = `Detekováno ${conflicts.length} konfliktů v rozvrhu!`;
    } else {
        if (DOM.conflictWarning) DOM.conflictWarning.classList.add('hidden');
    }

    window.dispatchEvent(new CustomEvent('isrozpis:schedule-rendered'));
}

// Show available seminars as clickable abbreviations in cells
function renderAvailableSeminarsInCells() {
    const currentSchedule = AppState.variants[AppState.currentVariant] || [];

    // Get subjects that don't have a seminar placed yet
    const subjectsWithoutSeminar = AppState.subjects.filter(subject =>
        !currentSchedule.some(item => item.type === 'seminar' && String(item.subjectId) === String(subject.id))
    );

    // For each cell, show available seminars
    document.querySelectorAll('.schedule-cell').forEach(cell => {
        const day = cell.dataset.day;
        const block = parseInt(cell.dataset.block);
        const cellWeek = cell.dataset.week; // 'odd' or 'even'

        const availableSeminars = [];

        subjectsWithoutSeminar.forEach(subject => {
            if (!subject.seminars) return;

            // Get preferred instructors for this subject
            const preferredInstructors = AppState.subjectInstructors?.[subject.id] || [];

            subject.seminars.forEach(seminar => {
                if (seminar.day === day && seminar.block === block) {
                    // Check week compatibility
                    const semWeek = seminar.week || 'both';
                    if (semWeek !== 'both' && semWeek !== cellWeek) return;

                    // Check if matches instructor filter - skip if doesn't match
                    const matchesInstructor = preferredInstructors.length === 0 ||
                        !seminar.instructor || // If seminar has no instructor, always show it
                        preferredInstructors.includes(seminar.instructor);

                    if (!matchesInstructor) return; // Skip non-matching instructors

                    availableSeminars.push({
                        ...seminar,
                        subjectId: subject.id,
                        subjectName: subject.name,
                        subjectAbbr: getSubjectAbbreviation(subject.name, subject.id),
                        subjectColor: subject.color || AppState.colorPalette[AppState.subjects.indexOf(subject) % AppState.colorPalette.length]
                    });
                }
            });
        });

        // Sort by subject name
        availableSeminars.sort((a, b) => a.subjectName.localeCompare(b.subjectName));

        if (availableSeminars.length > 0) {
            const optionsContainer = document.createElement('div');
            optionsContainer.className = 'cell-options';

            const currentLockedGroupInCells = getCurrentLockedGroupNumber();

            availableSeminars.forEach(sem => {
                const option = document.createElement('button');
                option.className = 'cell-option';

                // Determine parity from metadata OR name suffix
                const isOdd = sem.week === 'odd' || sem.subjectName.includes('(L)');
                const isEven = sem.week === 'even' || sem.subjectName.includes('(S)');

                if (isOdd) option.classList.add('is-odd');
                if (isEven) option.classList.add('is-even');

                // Režim prváka — indikace fixnuté skupiny
                const isFirstYear = matchFirstYearSubject(sem.subjectName);
                const semGroupNum = getGroupNumber(sem.group);
                const isMatchingLocked = isGroupLockActive() && isFirstYear && currentLockedGroupInCells !== null && semGroupNum === currentLockedGroupInCells;
                if (isMatchingLocked) {
                    option.classList.add('is-locked-option');
                }

                option.dataset.subjectId = sem.subjectId; // For highlighting
                option.dataset.seminarGroup = sem.group || '';
                option.style.borderColor = sem.subjectColor;
                option.style.color = sem.subjectColor;
                option.style.setProperty('--item-color', sem.subjectColor);
                option.textContent = isMatchingLocked ? `🔒 ${sem.subjectAbbr}` : sem.subjectAbbr;

                const weekLabel = sem.week === 'odd' ? ' (L)' : sem.week === 'even' ? ' (S)' : '';
                const lockLabel = isMatchingLocked ? '\n🔒 Fixnutá skupina prváka' : '';
                option.title = `${sem.subjectName}${weekLabel}\n${sem.instructor || ''}\n${sem.room || ''}${lockLabel}`;

                option.addEventListener('click', () => {
                    addSeminarDirectly(sem);
                });

                optionsContainer.appendChild(option);
            });

            cell.appendChild(optionsContainer);
        }
    });
}

// Get abbreviation from subject name (first letters of each word, max 4 chars)
function getSubjectAbbreviation(name, subjectId) {
    // Check if custom abbreviation exists in state
    if (subjectId) {
        const subject = AppState.subjects.find(s => String(s.id) === String(subjectId));
        if (subject && subject.abbr) return subject.abbr;
    }

    const words = name.split(/\s+/);
    if (words.length === 1) {
        return name.substring(0, 3).toUpperCase();
    }
    return words.map(w => w[0]).join('').substring(0, 4).toUpperCase();
}

// Add seminar directly when clicking option
function addSeminarDirectly(seminarData) {
    if (!AppState.variants[AppState.currentVariant]) {
        AppState.variants[AppState.currentVariant] = [];
    }

    // Remove any existing seminar from this subject
    AppState.variants[AppState.currentVariant] = AppState.variants[AppState.currentVariant].filter(
        item => !(item.type === 'seminar' && String(item.subjectId) === String(seminarData.subjectId))
    );

    // Add new seminar
    const placedItem = {
        id: seminarData.id,
        day: seminarData.day,
        block: seminarData.block,
        week: seminarData.week || 'both',
        room: seminarData.room,
        instructor: seminarData.instructor,
        group: seminarData.group,
        subjectId: seminarData.subjectId,
        subjectName: seminarData.subjectName,
        subjectColor: seminarData.subjectColor,
        type: 'seminar'
    };
    AppState.variants[AppState.currentVariant].push(placedItem);

    // Režim prváka — dosadí stejné číslo skupiny i u ostatních předmětů 1. ročníku
    const lockResult = applyGroupLock(placedItem);

    saveToLocalStorage();
    renderAll();
    showToast(`Přidáno: ${seminarData.subjectName}`, 'success');
    announceGroupLock(lockResult);
}

function createScheduleItemElement(item) {
    const isLockedFirstYear = item.type === 'seminar' && isGroupLockActive() && matchFirstYearSubject(item.subjectName);
    const lockedGroupNum = getGroupNumber(item.group);

    const div = document.createElement('div');
    div.className = `schedule-item ${item.type}${isLockedFirstYear ? ' is-group-locked' : ''}`;

    // Get color with fallback
    const itemColor = item.subjectColor || AppState.colorPalette[0];

    div.style.backgroundColor = itemColor;
    div.style.color = item.type === 'seminar' ? itemColor : 'white';

    // Dark mode fix for seminars
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (isDark && item.type === 'seminar') {
        div.style.setProperty('background-color', itemColor, 'important');
        div.style.setProperty('color', 'white', 'important');
        div.style.setProperty('border-color', itemColor, 'important');
    }

    div.dataset.itemId = item.id;
    div.dataset.subjectId = item.subjectId;
    div.dataset.type = item.type;

    // Use abbreviation if available, otherwise name
    const displayName = item.subjectAbbr || item.subjectName;

    const lockBadgeHtml = isLockedFirstYear ? `
        <span class="schedule-item-lock-badge" title="Režim prváka: Tato skupina č. ${lockedGroupNum || ''} je fixnutá pro všechny povinné předměty 1. ročníku">
            <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor">
                <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/>
            </svg>
            <span>Fixnuto</span>
        </span>
    ` : '';

    div.innerHTML = `
        <div class="item-top-row">
            <div class="item-name">${displayName}</div>
            ${lockBadgeHtml}
        </div>
        <div class="item-details" style="font-weight: bold; margin-top: 2px;">
            ${item.instructor ? `👨‍🏫 ${item.instructor}` : ''}
        </div>
        <div class="item-details" style="opacity: 0.8; font-size: 0.75rem;">
            ${item.room ? `📍 ${item.room}` : ''}
            ${item.group ? ` • ${item.group}` : ''}
        </div>
        ${item.type === 'seminar' ? '<button class="item-remove">×</button>' : ''}
    `;

    // Add remove handler for seminars
    const removeBtn = div.querySelector('.item-remove');
    if (removeBtn) {
        removeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            removeSeminarFromSchedule(item.subjectId);
        });
    }

    return div;
}

function updateStats() {
    const schedule = AppState.variants[AppState.currentVariant] || [];

    // Count unique subjects (seminars only, as lectures are auto-added)
    const uniqueSubjects = new Set(schedule.filter(i => i.type === 'seminar').map(i => i.subjectId));

    // Count total hours (each block = 2 hours approximately)
    let totalBlocks = 0;
    uniqueSubjects.forEach(subjectId => {
        const subject = AppState.subjects.find(s => String(s.id) === String(subjectId));
        if (subject) {
            totalBlocks += (subject.lectures?.length || 0) + 1; // +1 for the seminar
        }
    });

    // Count used blocks per day
    const blocksByDay = { Po: 0, Ut: 0, St: 0, Ct: 0, Pa: 0 };

    // From seminars
    schedule.forEach(item => {
        if (item.day && blocksByDay[item.day] !== undefined) {
            blocksByDay[item.day]++;
        }
    });

    // From lectures
    uniqueSubjects.forEach(subjectId => {
        const subject = AppState.subjects.find(s => String(s.id) === String(subjectId));
        if (subject?.lectures) {
            subject.lectures.forEach(lec => {
                if (blocksByDay[lec.day] !== undefined) {
                    blocksByDay[lec.day]++;
                }
            });
        }
    });

    const totalUsedBlocks = Object.values(blocksByDay).reduce((a, b) => a + b, 0);
    const freeBlocks = 30 - totalUsedBlocks; // 5 days * 6 blocks = 30

    const busiestDay = Object.entries(blocksByDay)
        .sort((a, b) => b[1] - a[1])[0];

    
    DOM.statFreeBlocks.textContent = freeBlocks;
    DOM.statBusiestDay.textContent = busiestDay[1] > 0 ? `${DAY_NAMES[busiestDay[0]]} (${busiestDay[1]})` : '-';
}

// ==========================================
// SUBJECT MANAGEMENT
// ==========================================

function deleteSubject(subjectId) {
    const subject = AppState.subjects.find(s => String(s.id) === String(subjectId));
    if (!subject) return;

    if (!confirm(`Opravdu chcete smazat předmět "${subject.name}"? Tato akce odstraní i všechny jeho semináře z rozvrhu.`)) {
        return;
    }

    // Remove from subjects
    AppState.subjects = AppState.subjects.filter(s => String(s.id) !== String(subjectId));

    // Remove from all variants
    Object.keys(AppState.variants).forEach(variant => {
        AppState.variants[variant] = AppState.variants[variant].filter(
            item => String(item.subjectId) !== String(subjectId)
        );
    });

    saveToLocalStorage();
    renderAll();
    showToast(`Předmět "${subject.name}" byl smazán`, 'info');
}

// ==========================================
// SEMINAR PICKER (Cell Click Selection)
// ==========================================

function getSeminarsForCell(day, block) {
    const seminars = [];
    const currentSchedule = AppState.variants[AppState.currentVariant] || [];

    AppState.subjects.forEach(subject => {
        if (!subject.seminars) return;

        // Get preferred instructors for this subject (array, empty = all)
        const preferredInstructors = AppState.subjectInstructors?.[subject.id] || [];

        subject.seminars.forEach(seminar => {
            if (seminar.day === day && seminar.block === parseInt(block)) {
                // Check if already placed in schedule
                const isPlaced = currentSchedule.some(
                    item => item.type === 'seminar' && String(item.id) === String(seminar.id) && String(item.subjectId) === String(subject.id)
                );

                // Filter by instructor if preferences set (empty array = no filter)
                const matchesInstructor = preferredInstructors.length === 0 ||
                    !seminar.instructor || // If seminar has no instructor, always show it
                    preferredInstructors.includes(seminar.instructor);

                seminars.push({
                    ...seminar,
                    subjectId: subject.id,
                    subjectName: subject.name,
                    subjectColor: subject.color,
                    isPlaced,
                    matchesInstructor,
                    type: 'seminar'
                });
            }
        });
    });

    // Sort: matching instructor first, then not placed first
    return seminars.sort((a, b) => {
        if (a.matchesInstructor !== b.matchesInstructor) return b.matchesInstructor - a.matchesInstructor;
        if (a.isPlaced !== b.isPlaced) return a.isPlaced - b.isPlaced;
        return a.subjectName.localeCompare(b.subjectName);
    });
}


// ==========================================
// DRAG & DROP
// ==========================================

let draggedItem = null;

function handleDragStart(e) {
    draggedItem = {
        id: e.target.dataset.seminarId,
        subjectId: e.target.dataset.subjectId,
        day: e.target.dataset.day,
        block: parseInt(e.target.dataset.block)
    };
    e.target.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
}

function handleDragEnd(e) {
    e.target.classList.remove('dragging');
    document.querySelectorAll('.schedule-cell').forEach(cell => {
        cell.classList.remove('drag-over');
    });
}

function handleDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    e.currentTarget.classList.add('drag-over');
}

function handleDragLeave(e) {
    e.currentTarget.classList.remove('drag-over');
}

function handleDrop(e) {
    e.preventDefault();
    e.currentTarget.classList.remove('drag-over');

    if (!draggedItem) return;

    const targetDay = e.currentTarget.dataset.day;
    const targetBlock = parseInt(e.currentTarget.dataset.block);

    // Check if the seminar matches this slot
    if (draggedItem.day !== targetDay || draggedItem.block !== targetBlock) {
        showToast('Seminář lze umístit pouze do jeho původního časového slotu!', 'error');
        return;
    }

    // Add seminar to schedule
    addSeminarToSchedule(draggedItem);

    draggedItem = null;
}

function addSeminarToSchedule(seminarData) {
    const subject = AppState.subjects.find(s => String(s.id) === String(seminarData.subjectId));
    const seminar = subject?.seminars?.find(s => String(s.id) === String(seminarData.id));

    if (!seminar || !subject) {
        showToast('Seminář nebyl nalezen!', 'error');
        return;
    }

    // Remove any existing seminar from the same subject
    const schedule = AppState.variants[AppState.currentVariant];
    const existingIndex = schedule.findIndex(i =>
        i.type === 'seminar' && String(i.subjectId) === String(seminarData.subjectId)
    );
    if (existingIndex !== -1) {
        schedule.splice(existingIndex, 1);
    }

    // Add new seminar
    const placedItem = {
        ...seminar,
        subjectId: subject.id,
        subjectName: subject.name,
        subjectColor: subject.color,
        type: 'seminar'
    };
    schedule.push(placedItem);

    // Režim prváka — dosadí stejné číslo skupiny i u ostatních předmětů 1. ročníku
    const lockResult = applyGroupLock(placedItem);

    saveToLocalStorage();
    renderSeminarList();
    renderSubjectList(); // Update sidebar checkmarks
    renderGroupLockPanel();
    renderSchedule();
    updateStats();

    showToast(`${subject.name} přidáno do rozvrhu!`, 'success');
    announceGroupLock(lockResult);
}

function removeSeminarFromSchedule(subjectId) {
    const schedule = AppState.variants[AppState.currentVariant];
    const index = schedule.findIndex(i => i.type === 'seminar' && String(i.subjectId) === String(subjectId));

    if (index !== -1) {
        const removed = schedule.splice(index, 1)[0];
        saveToLocalStorage();
        renderSeminarList();
        renderSubjectList(); // Update sidebar checkmarks
        renderSchedule();
        updateStats();
        showToast(`${removed.subjectName} odebráno z rozvrhu.`, 'info');
    }
}

// ==========================================
// VARIANTS
// ==========================================

function addVariant() {
    const variants = Object.keys(AppState.variants);
    const nextLetter = String.fromCharCode(65 + variants.length); // A, B, C, ...

    if (variants.length >= 10) {
        showToast('Maximálně 10 variant!', 'error');
        return;
    }

    // Copy current variant
    AppState.variants[nextLetter] = JSON.parse(JSON.stringify(
        AppState.variants[AppState.currentVariant] || []
    ));
    AppState.currentVariant = nextLetter;

    saveToLocalStorage();
    renderAll();
    showToast(`Varianta ${nextLetter} vytvořena jako kopie.`, 'success');
}

function deleteVariant() {
    const variants = Object.keys(AppState.variants);

    if (variants.length <= 1) {
        showToast('Musíte mít alespoň jednu variantu!', 'error');
        return;
    }

    if (!confirm(`Opravdu smazat Variantu ${AppState.currentVariant}?`)) return;

    delete AppState.variants[AppState.currentVariant];
    AppState.currentVariant = Object.keys(AppState.variants)[0];

    saveToLocalStorage();
    renderAll();
    showToast('Varianta smazána.', 'info');
}

// ==========================================
// IMPORT / EXPORT
// ==========================================

function handleImport() {
    try {
        const data = JSON.parse(DOM.importData.value);

        if (!data.subjects || !Array.isArray(data.subjects)) {
            throw new Error('Data musí obsahovat pole "subjects"');
        }

        // Assign colors and sanitize names to remove any [i] indicators
        data.subjects.forEach(subject => {
            if (subject.name) {
                subject.name = subject.name.replace(/\[i\]/gi, '').replace(/\s+/g, ' ').trim();
            }
            if (!subject.color) {
                subject.color = AppState.colorPalette[AppState.nextColorIndex % AppState.colorPalette.length];
                AppState.nextColorIndex++;
            }
        });

        let addedCount = 0;
        let updatedCount = 0;
        let lastSubjectName = '';

        if (DOM.mergeImport.checked) {
            // Merge with existing - UPDATE existing subjects
            const existingMap = new Map(AppState.subjects.map(s => [s.id, s]));

            data.subjects.forEach(subject => {
                lastSubjectName = subject.name;

                // Collect all instructors for this subject
                let allInstructors = new Set();
                if (subject.lectures) subject.lectures.forEach(l => { if (l.instructor) allInstructors.add(l.instructor); });
                if (subject.seminars) subject.seminars.forEach(s => { if (s.instructor) allInstructors.add(s.instructor); });

                if (existingMap.has(subject.id)) {
                    // Update existing subject (keep color if not provided in import)
                    const existing = existingMap.get(subject.id);
                    Object.assign(existing, subject, {
                        color: existing.color // Preserve existing color
                    });
                    updatedCount++;

                    // Add any new instructors to the checked list
                    const existingChecked = new Set(AppState.subjectInstructors[subject.id] || []);
                    allInstructors.forEach(inst => existingChecked.add(inst));
                    AppState.subjectInstructors[subject.id] = Array.from(existingChecked);
                } else {
                    // Add new
                    AppState.subjects.push(subject);
                    addedCount++;
                    AppState.subjectInstructors[subject.id] = Array.from(allInstructors);
                }
            });
        } else {
            // Replace
            AppState.subjects = data.subjects;
            AppState.nextColorIndex = data.subjects.length;
            addedCount = data.subjects.length;
            if (data.subjects.length > 0) lastSubjectName = data.subjects[0].name;

            // Initialize all instructors as checked
            data.subjects.forEach(subject => {
                let allInstructors = new Set();
                if (subject.lectures) subject.lectures.forEach(l => { if (l.instructor) allInstructors.add(l.instructor); });
                if (subject.seminars) subject.seminars.forEach(s => { if (s.instructor) allInstructors.add(s.instructor); });
                AppState.subjectInstructors[subject.id] = Array.from(allInstructors);
            });
        }

        // Also import variants if present
        if (data.variants) {
            AppState.variants = data.variants;
            AppState.currentVariant = Object.keys(data.variants)[0] || 'A';
        }

        saveToLocalStorage();
        renderAll();
        closeModal('import-modal');
        DOM.importData.value = '';

        // Specific toast logic
        if (data.subjects.length === 1) {
            if (addedCount > 0) {
                showToast(`✅ Předmět přidán: ${lastSubjectName}`, 'success');
            } else {
                showToast(`ℹ️ Předmět již existuje (aktualizován): ${lastSubjectName}`, 'info');
            }
        } else {
            showToast(`Importováno ${addedCount} nových, ${updatedCount} aktualizováno.`, 'success');
        }

    } catch (error) {
        showToast(`Chyba při importu: ${error.message}`, 'error');
    }
}

function exportAsJson() {
    const data = {
        subjects: AppState.subjects,
        variants: AppState.variants,
        exportedAt: new Date().toISOString()
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rozvrh_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);

    closeModal('export-modal');
    showToast('JSON exportován!', 'success');
}

function exportAsPng() {
    // Simple implementation using html2canvas (loaded dynamically)
    const script = document.createElement('script');
    script.src = 'https://html2canvas.hertzen.com/dist/html2canvas.min.js';
    script.onload = () => {
        const scheduleGrid = document.querySelector('.schedule-grid');
        html2canvas(scheduleGrid, {
            backgroundColor: '#1a1a2e',
            scale: 2
        }).then(canvas => {
            const link = document.createElement('a');
            link.download = `rozvrh_${AppState.currentVariant}_${new Date().toISOString().split('T')[0]}.png`;
            link.href = canvas.toDataURL();
            link.click();

            closeModal('export-modal');
            showToast('PNG exportován!', 'success');
        });
    };
    document.body.appendChild(script);
}

function handleShare() {
    // Generate shareable link with data encoded
    const data = {
        s: AppState.subjects,
        v: AppState.variants,
        c: AppState.currentVariant
    };

    const encoded = btoa(encodeURIComponent(JSON.stringify(data)));
    const url = `${window.location.origin}${window.location.pathname}?d=${encoded}`;

    DOM.shareLink.value = url;
    openModal('share-modal');
}

function checkUrlParams() {
    const params = new URLSearchParams(window.location.search);
    const data = params.get('d');

    if (data) {
        try {
            const decoded = JSON.parse(decodeURIComponent(atob(data)));
            AppState.subjects = decoded.s || [];
            AppState.variants = decoded.v || { 'A': [] };
            AppState.currentVariant = decoded.c || 'A';

            saveToLocalStorage();
            renderAll();
            showToast('Rozvrh načten ze sdíleného odkazu!', 'success');

            // Clean URL
            window.history.replaceState({}, '', window.location.pathname);
        } catch (e) {
            console.error('Failed to parse shared data:', e);
        }
    }
}

// ==========================================
// LOCAL STORAGE
// ==========================================

const STORAGE_KEY = 'schedulePlanner_v1';

function saveToLocalStorage() {
    const data = {
        subjects: AppState.subjects,
        variants: AppState.variants,
        currentVariant: AppState.currentVariant,
        nextColorIndex: AppState.nextColorIndex,
        subjectInstructors: AppState.subjectInstructors,
        groupLock: AppState.groupLock
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function loadFromLocalStorage() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
        try {
            const data = JSON.parse(saved);
            AppState.subjects = data.subjects || [];
            
            // Clean up any [i] remnants from historical imports
            let needsSave = false;
            AppState.subjects.forEach(subject => {
                if (subject.name && (subject.name.includes('[i]') || subject.name.includes('[I]'))) {
                    subject.name = subject.name.replace(/\[i\]/gi, '').replace(/\s+/g, ' ').trim();
                    needsSave = true;
                }
            });
            
            AppState.variants = data.variants || { 'A': [] };
            AppState.currentVariant = data.currentVariant || 'A';
            AppState.nextColorIndex = data.nextColorIndex || 0;
            AppState.subjectInstructors = data.subjectInstructors || {};
            AppState.groupLock = data.groupLock !== false; // výchozí: zapnuto
            
            if (needsSave) {
                saveToLocalStorage();
            }
        } catch (e) {
            console.error('Failed to load from localStorage:', e);
        }
    }
}

// ==========================================
// MODALS
// ==========================================

function openModal(modalId) {
    document.getElementById(modalId).classList.remove('hidden');
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.add('hidden');
}

// ==========================================
// UTILITIES
// ==========================================

function copyToClipboard(text) {
    navigator.clipboard.writeText(text).catch(() => {
        // Fallback for older browsers
        const textarea = document.createElement('textarea');
        textarea.value = text;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
    });
}

// Show IS Export Modal for Registration
function showIsExportModal() {
    const currentSchedule = AppState.variants[AppState.currentVariant] || [];
    const lines = [];

    // 1. Get all seminar items from current schedule
    const seminarItems = currentSchedule.filter(item => item.type === 'seminar');

    // 2. Format them as CODE/GROUP
    seminarItems.forEach(item => {
        let code = item.subjectId;

        // Basic cleanup/fallback if ID is weird
        if (!code || code.includes(' ') || code.length > 10) {
            const parts = item.subjectName.split(' ');
            if (parts.length > 0) code = parts[0];
        }

        if (item.group) {
            // "Předmět (KÓD) - Seminární skupina č. X"
            // If group is like "MP803Z/01", we want just "01"
            let groupLabel = item.group;

            // Remove "Skupina " prefix if present
            groupLabel = groupLabel.replace(/^Skupina\s+/i, '');

            // If it contains a slash, take the part after the last slash
            if (groupLabel.includes('/')) {
                groupLabel = groupLabel.split('/').pop();
            }

            lines.push(`${item.subjectName} (${code}) – Seminární skupina č. ${groupLabel}`);
        } else {
            // Fallback: try to find group in other properties if existing
            // Sometimes the group might be hidden in the note or similar field if scraped poorly
            lines.push(`${item.subjectName} (${code})`);
        }
    });

    if (lines.length === 0) {
        DOM.isExportText.value = "Žádné semináře k exportu.";
    } else {
        DOM.isExportText.value = lines.join('\n');
    }

    DOM.exportIsModal.classList.remove('hidden');
}

function copyIsExportText() {
    DOM.isExportText.select();
    document.execCommand('copy');

    const originalText = DOM.copyIsExportBtn.textContent;
    DOM.copyIsExportBtn.textContent = "✅ Zkopírováno!";
    setTimeout(() => {
        DOM.copyIsExportBtn.textContent = originalText;
    }, 2000);
}

function showToast(message, type = 'info') {
    const icons = {
        success: '✅',
        error: '❌',
        info: '',
        warning: '⚠️'
    };

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <span class="toast-icon">${icons[type]}</span>
        <span class="toast-message">${message}</span>
    `;

    DOM.toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.style.animation = 'slideInRight 0.25s ease reverse';
        setTimeout(() => toast.remove(), 250);
    }, 3000);
}

// ==========================================
// DEMO DATA (for testing)
// ==========================================

window.loadDemoData = function () {
    const demoData = {
        subjects: [
            {
                id: 'mat1',
                name: 'Matematika 1',
                color: '#3b82f6',
                lectures: [
                    { day: 'Po', block: 1, room: 'D1', instructor: 'Prof. Novák' }
                ],
                seminars: [
                    { id: 'mat1-s1', day: 'Ut', block: 2, room: 'B203', instructor: 'Ing. Dvořák', group: 'Sk. 1' },
                    { id: 'mat1-s2', day: 'St', block: 3, room: 'B204', instructor: 'Ing. Svoboda', group: 'Sk. 2' },
                    { id: 'mat1-s3', day: 'Ct', block: 2, room: 'B205', instructor: 'Ing. Dvořák', group: 'Sk. 3' }
                ]
            },
            {
                id: 'prog1',
                name: 'Programování 1',
                color: '#22c55e',
                lectures: [
                    { day: 'Ut', block: 1, room: 'D2', instructor: 'Doc. Černý' }
                ],
                seminars: [
                    { id: 'prog1-s1', day: 'Po', block: 3, room: 'PC1', instructor: 'Mgr. Malý', group: 'Sk. 1' },
                    { id: 'prog1-s2', day: 'St', block: 4, room: 'PC2', instructor: 'Mgr. Velký', group: 'Sk. 2' }
                ]
            },
            {
                id: 'fyz1',
                name: 'Fyzika 1',
                color: '#f97316',
                lectures: [
                    { day: 'St', block: 1, room: 'D3', instructor: 'Prof. Einstein' }
                ],
                seminars: [
                    { id: 'fyz1-s1', day: 'Pa', block: 2, room: 'F101', instructor: 'RNDr. Newton', group: 'Sk. 1' },
                    { id: 'fyz1-s2', day: 'Pa', block: 3, room: 'F102', instructor: 'RNDr. Tesla', group: 'Sk. 2' }
                ]
            }
        ]
    };

    AppState.subjects = demoData.subjects;
    AppState.nextColorIndex = 3;
    saveToLocalStorage();
    renderAll();
    showToast('Demo data načtena!', 'success');
};

function checkUrlImport() {
    if (window.location.hash.startsWith('#import=')) {
        try {
            const json = decodeURIComponent(window.location.hash.substring(8));
            const data = JSON.parse(json);

            // Uložit lokální SHA-256 klíč odvozený z UČO (surové UČO nikdy nepřichází)
            if (data && typeof data.keyHash === 'string') {
                saveKeyHash(data.keyHash);
            }

            // Set import data via DOM element first (reusing existing logic)
            DOM.importData.value = JSON.stringify({ subjects: data.subjects || [] });
            DOM.mergeImport.checked = true; // Default to merge
            handleImport();

            // Clear hash
            history.replaceState(null, null, ' ');

            // Tichá kontrola, zda už uživatel dříve odemkl Růžové téma
            if (!isThemeUnlocked('pink') && getKeyHash() && hasImportedSubject()) {
                verifyPinkThemeUnlock({ silent: true });
            }

        } catch (e) {
            console.error('Import failed:', e);
            showToast('Chyba importu z URL', 'error');
        }
    }
}

// Check for import on load and hash change
window.addEventListener('load', checkUrlImport);
window.addEventListener('hashchange', checkUrlImport);

// Highlight seminars in grid for selected subject
function highlightSubjectInGrid(subjectId) {
    const grids = document.querySelectorAll('.schedule-grid');
    if (grids.length === 0) return;

    if (!subjectId) {
        grids.forEach(grid => grid.classList.remove('highlight-active'));
        document.querySelectorAll('.cell-option').forEach(opt => {
            opt.classList.remove('is-highlighted');
            opt.classList.remove('is-dimmed');
        });
        return;
    }

    grids.forEach(grid => grid.classList.add('highlight-active'));
    document.querySelectorAll('.cell-option').forEach(opt => {
        if (String(opt.dataset.subjectId) === String(subjectId)) {
            opt.classList.add('is-highlighted');
            opt.classList.remove('is-dimmed');
        } else {
            opt.classList.remove('is-highlighted');
            opt.classList.add('is-dimmed');
        }
    });
}






