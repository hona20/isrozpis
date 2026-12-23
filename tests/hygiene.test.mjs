import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const FORBIDDEN = [
    'Feidippid',
    'TURBO_FIRE',
    '18733',
    'reload_all_tabs',
    'offscreen',
    'rozp-isweb-beryl',
    'annaai.cz',
    'feidippides.netlify',
    'MUNI_FEIDIPPIDES',
    'bypass.js',
    'sniper'
];

const TEXT_EXTS = new Set(['.js', '.mjs', '.html', '.css', '.json', '.jsonc', '.md', '.txt']);
const SKIP_DIRS = new Set(['.git', 'node_modules', '.wrangler', 'tests']);

function walk(dir, out = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (SKIP_DIRS.has(entry.name)) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            walk(full, out);
        } else if (entry.isFile() && TEXT_EXTS.has(path.extname(entry.name).toLowerCase())) {
            out.push(full);
        }
    }
    return out;
}

test('repository contains zero forbidden legacy/Feidippides strings', () => {
    const hits = [];
    for (const file of walk(ROOT)) {
        const content = fs.readFileSync(file, 'utf8');
        const lower = content.toLowerCase();
        for (const term of FORBIDDEN) {
            if (lower.includes(term.toLowerCase())) {
                hits.push(`${path.relative(ROOT, file)} -> ${term}`);
            }
        }
    }
    assert.deepEqual(hits, []);
});

test('extension manifest is clean MV3 without background, offscreen or external hosts', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'extension', 'manifest.json'), 'utf8'));
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.background, undefined);
    assert.equal(manifest.commands, undefined);
    assert.ok(!manifest.permissions.includes('offscreen'));
    assert.deepEqual(manifest.host_permissions, ['*://is.muni.cz/*']);
});

test('built ZIP exists and contains only clean forward-slash entries', () => {
    const zipPath = path.join(ROOT, 'chrome-web-store', 'isrozpis-chrome-web-store.zip');
    assert.ok(fs.existsSync(zipPath), 'ZIP file missing — run npm run build:ext');
    const buf = fs.readFileSync(zipPath);

    // Přečteme jména souborů z centrálního adresáře ZIPu
    const names = [];
    let i = 0;
    while (i + 46 <= buf.length) {
        if (buf.readUInt32LE(i) === 0x02014b50) {
            const nameLen = buf.readUInt16LE(i + 28);
            const extraLen = buf.readUInt16LE(i + 30);
            const commentLen = buf.readUInt16LE(i + 32);
            const name = buf.subarray(i + 46, i + 46 + nameLen).toString('utf8');
            names.push(name);
            i += 46 + nameLen + extraLen + commentLen;
        } else {
            i += 1;
        }
    }

    assert.ok(names.includes('manifest.json'));
    assert.ok(names.includes('parser.js'));
    assert.ok(names.includes('content.js'));
    assert.ok(names.includes('popup.html'));
    assert.ok(names.includes('popup.js'));
    assert.ok(names.includes('icons/icon128.png'));
    assert.ok(!names.some((n) => n.includes('background.js') || n.includes('offscreen')));
    assert.ok(!names.some((n) => n.includes('\\')), 'ZIP must use forward slashes');
});

test('extension installs only from Chrome Web Store: no public ZIP, old URL redirects', () => {
    assert.ok(!fs.existsSync(path.join(ROOT, 'public', 'downloads', 'isrozpis-rozsireni.zip')));
    const redirects = fs.readFileSync(path.join(ROOT, 'public', '_redirects'), 'utf8');
    assert.match(redirects, /^\/downloads\/isrozpis-rozsireni\.zip https:\/\/chromewebstore\.google\.com\//m);
    const page = fs.readFileSync(path.join(ROOT, 'public', 'rozsireni', 'index.html'), 'utf8');
    assert.ok(page.includes('https://chromewebstore.google.com/detail/'));
    assert.ok(!page.includes('.zip'));
});
