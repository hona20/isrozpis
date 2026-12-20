// Centrální konfigurace webu isrozpis.cz
(function (global) {
    'use strict';

    global.ISROZPIS_CONFIG = {
        SITE_URL: 'https://isrozpis.cz',
        PLANNER_PATH: '/planovac/',
        // Po schválení v Chrome Web Store stačí vložit URL (např. https://chromewebstore.google.com/detail/...)
        CWS_URL: '',
        EXTENSION_ZIP_URL: '/downloads/isrozpis-rozsireni.zip',
        EXTENSION_VERSION: '2.0.0',

        // Samostatný Fio účet jen na tampony (doplní se zde nebo přes Cloudflare env TAMPON_ACCOUNT).
        // Dokud není účet vložen, stránka zobrazí přátelský stav "Čeká na vložení účtu".
        // Pro lokální náhled QR flow lze otevřít stránku s ?demo=1.
        TAMPON_ACCOUNT_FALLBACK: '',

        CHARITA_OSTRAVA: {
            name: 'Charita Ostrava',
            accountNumber: '19-6352520277/0100',
            bank: 'Komerční banka Ostrava',
            url: 'https://ostrava.charita.cz',
            defaultMessage: 'Dar - isrozpis.cz'
        },

        GOAL_STEP_CZK: 1000,
        THEME_UNLOCK_MIN_CZK: 100,
        REFRESH_INTERVAL_MINUTES: 30,
        STATS_ENDPOINT: '/api/tampon-stats',
        VERIFY_ENDPOINT: '/api/verify-donation',
        PURCHASES_URL: '/data/purchases.json',
        CONTACT_EMAIL: 'honza.zubik@gmail.com'
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
