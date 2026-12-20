// Sestaví čisté, neobfuskované ZIP balíčky rozšíření s POSIX cestami ("/"),
// aby 100 % fungovaly v Chrome i Chrome Web Store na všech OS.
// Bez externích závislostí (používá vestavěný node:zlib).

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const EXT_DIR = path.join(ROOT, 'extension');
const OUTPUTS = [
    path.join(ROOT, 'public', 'downloads', 'isrozpis-rozsireni.zip'),
    path.join(ROOT, 'chrome-web-store', 'isrozpis-chrome-web-store.zip')
];

function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
        c ^= buf[i];
        for (let k = 0; k < 8; k++) {
            c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
        }
    }
    return (c ^ 0xffffffff) >>> 0;
}

function collectFiles(dir, baseDir = dir) {
    const entries = [];
    for (const item of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        const fullPath = path.join(dir, item.name);
        if (item.isDirectory()) {
            entries.push(...collectFiles(fullPath, baseDir));
        } else if (item.isFile()) {
            const relPosix = path.relative(baseDir, fullPath).split(path.sep).join('/');
            entries.push({ fullPath, name: relPosix });
        }
    }
    return entries;
}

function buildZipBuffer(files) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    // Fixní deterministické datum pro reprodukovatelné buildy (2026-09-01 00:00)
    const dosTime = 0x0000;
    const dosDate = ((2026 - 1980) << 9) | (9 << 5) | 1;

    for (const file of files) {
        const nameBuf = Buffer.from(file.name, 'utf8');
        const data = fs.readFileSync(file.fullPath);
        const compressed = zlib.deflateRawSync(data, { level: 9 });
        const crc = crc32(data);

        const localHeader = Buffer.alloc(30);
        localHeader.writeUInt32LE(0x04034b50, 0); // local file header signature
        localHeader.writeUInt16LE(20, 4);         // version needed to extract
        localHeader.writeUInt16LE(0x0800, 6);     // UTF-8 flag
        localHeader.writeUInt16LE(8, 8);          // deflate
        localHeader.writeUInt16LE(dosTime, 10);
        localHeader.writeUInt16LE(dosDate, 12);
        localHeader.writeUInt32LE(crc, 14);
        localHeader.writeUInt32LE(compressed.length, 18);
        localHeader.writeUInt32LE(data.length, 22);
        localHeader.writeUInt16LE(nameBuf.length, 26);
        localHeader.writeUInt16LE(0, 28);

        localParts.push(localHeader, nameBuf, compressed);

        const centralHeader = Buffer.alloc(46);
        centralHeader.writeUInt32LE(0x02014b50, 0); // central dir signature
        centralHeader.writeUInt16LE(20, 4);         // version made by
        centralHeader.writeUInt16LE(20, 6);         // version needed
        centralHeader.writeUInt16LE(0x0800, 8);     // UTF-8 flag
        centralHeader.writeUInt16LE(8, 10);         // deflate
        centralHeader.writeUInt16LE(dosTime, 12);
        centralHeader.writeUInt16LE(dosDate, 14);
        centralHeader.writeUInt32LE(crc, 16);
        centralHeader.writeUInt32LE(compressed.length, 20);
        centralHeader.writeUInt32LE(data.length, 24);
        centralHeader.writeUInt16LE(nameBuf.length, 28);
        centralHeader.writeUInt16LE(0, 30);         // extra length
        centralHeader.writeUInt16LE(0, 32);         // comment length
        centralHeader.writeUInt16LE(0, 34);         // disk number start
        centralHeader.writeUInt16LE(0, 36);         // internal attrs
        centralHeader.writeUInt32LE(0, 38);         // external attrs
        centralHeader.writeUInt32LE(offset, 42);    // local header offset

        centralParts.push(centralHeader, nameBuf);
        offset += localHeader.length + nameBuf.length + compressed.length;
    }

    const centralDirSize = centralParts.reduce((sum, b) => sum + b.length, 0);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(files.length, 8);
    eocd.writeUInt16LE(files.length, 10);
    eocd.writeUInt32LE(centralDirSize, 12);
    eocd.writeUInt32LE(offset, 16);
    eocd.writeUInt16LE(0, 20);

    return Buffer.concat([...localParts, ...centralParts, eocd]);
}

const files = collectFiles(EXT_DIR);
const zipBuffer = buildZipBuffer(files);

for (const outPath of OUTPUTS) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, zipBuffer);
    console.log(`Built ${path.relative(ROOT, outPath)} (${zipBuffer.length} B, ${files.length} files)`);
}
console.log('Files in ZIP:', files.map((f) => f.name).join(', '));
