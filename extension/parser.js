// RozpIS v2.0 — lokální parser rozvrhu ze stránky "Informace o předmětu" v IS MUNI.
// Běží 100 % v prohlížeči (zero server calls, zero tracking).

(function (global) {
    'use strict';

    const DAY_MAP = {
        po: 'Po',
        'pondělí': 'Po',
        pondeli: 'Po',
        mon: 'Po',
        monday: 'Po',
        'út': 'Ut',
        ut: 'Ut',
        'úterý': 'Ut',
        utery: 'Ut',
        tue: 'Ut',
        tuesday: 'Ut',
        st: 'St',
        'středa': 'St',
        streda: 'St',
        'středu': 'St',
        stredu: 'St',
        wed: 'St',
        wednesday: 'St',
        'čt': 'Ct',
        ct: 'Ct',
        'čtvrtek': 'Ct',
        ctvrtek: 'Ct',
        thu: 'Ct',
        thursday: 'Ct',
        'pá': 'Pa',
        pa: 'Pa',
        'pátek': 'Pa',
        patek: 'Pa',
        fri: 'Pa',
        friday: 'Pa',
        so: 'So',
        sobota: 'So',
        sobotu: 'So',
        sat: 'So',
        saturday: 'So',
        ne: 'Ne',
        'neděle': 'Ne',
        nedele: 'Ne',
        'neděli': 'Ne',
        nedeli: 'Ne',
        sun: 'Ne',
        sunday: 'Ne'
    };

    const BLOCK_MAP = {
        '08:00': 1,
        '8:00': 1,
        '8': 1,
        '10:00': 2,
        '10': 2,
        '12:00': 3,
        '12': 3,
        '14:00': 4,
        '14': 4,
        '16:00': 5,
        '16': 5,
        '18:00': 6,
        '18': 6
    };

    function parseLine(line) {
        if (!line || typeof line !== 'string') return null;

        const timeMatch = line.match(/(\d{1,2}(?::\d{2})?)\s*[–-]\s*(\d{1,2}(?::\d{2})?)/);
        if (!timeMatch) return null;

        const startStr = timeMatch[1].includes(':') ? timeMatch[1] : `${timeMatch[1]}:00`;
        const [startH] = startStr.split(':').map(Number);

        let block =
            BLOCK_MAP[startStr] ||
            BLOCK_MAP[`${String(startH).padStart(2, '0')}:00`] ||
            BLOCK_MAP[String(startH)];

        if (!block && !Number.isNaN(startH)) {
            block = Math.floor((startH - 8) / 2) + 1;
            if (block < 1) block = 1;
            if (block > 6) block = 6;
        }
        if (!block) return null;

        let day = null;
        const timeIndex = timeMatch.index || 0;
        const beforeTime = line.substring(0, timeIndex);

        // 1. Prioritní shoda: explicitní rozvrhový den typu "každé liché pondělí", "každou sudou středu"
        const explicitDayMatch = beforeTime.match(
            /(?:každ[éýou]|každ[eou]|v\s+|ve\s+)(?:(?:lich[éýou]|sud[éýou])\s+)?([a-záčďéěíňóřšťúůýž]+)/i
        );
        if (explicitDayMatch) {
            const word = explicitDayMatch[1].toLowerCase();
            if (DAY_MAP[word]) {
                day = DAY_MAP[word];
            }
        }

        // 2. Záložní shoda: poslední název dne před časem výuky
        if (!day) {
            let lastDayIndex = -1;
            for (const [key, normalized] of Object.entries(DAY_MAP)) {
                const dayRegex = new RegExp(
                    `(?:^|[^a-záčďéěíňóřšťúůýž0-9])${key}(?:[^a-záčďéěíňóřšťúůýž0-9]|$)`,
                    'gi'
                );
                let match;
                while ((match = dayRegex.exec(beforeTime)) !== null) {
                    if (match.index > lastDayIndex) {
                        lastDayIndex = match.index;
                        day = normalized;
                    }
                }
            }
        }

        if (!day) return null;

        let week = 'both';
        const beforeLower = beforeTime.toLowerCase();
        const hasLich = beforeLower.includes('lich');
        const hasSud = beforeLower.includes('sud');
        if (hasLich && !hasSud) week = 'odd';
        if (hasSud && !hasLich) week = 'even';

        let room = '';
        const afterTime = line.substring(timeIndex + timeMatch[0].length).trim();
        const roomMatch = afterTime.match(/(?:\[([A-Za-z0-9]+)\]|\b([A-Za-z0-9]{2,6})\b)/);
        if (roomMatch) {
            const cand = roomMatch[1] || roomMatch[2];
            if (!/^(každ|lich|sud)/i.test(cand)) {
                room = cand;
            }
        }
        if (!room) {
            const tokens = afterTime.split(/[\s,]+/);
            for (const token of tokens) {
                if (/^(každ|lich|sud)/i.test(token)) continue;
                if (token.length < 2) continue;
                room = token;
                break;
            }
        }

        return { day, block, week, room };
    }

    function extractInstructor(line) {
        if (!line || typeof line !== 'string') return '';

        // 1. Očistit [i] a vše za případným slitým kódem skupiny (musí začínat písmenem) nebo další sekcí
        let cleaned = line
            .replace(/\[i\]/gi, ' ')
            .replace(/(?:[A-Z][A-Z0-9]{1,11}[a-z]{0,2}\/\d{1,3}:?|[Pp]ředpoklady|[Oo]mezení|[Rr]ozvrh|[Aa]notace|[Oo]snova|[Vv]ýstupy|[Kk]líčová|[Ss]tudijní|[Dd]alší)[\s\S]*$/, (match, offset) => {
                // Neodřezávat kód skupiny ani "Rozvrh" na začátku vlastního řádku
                return offset === 0 ? match : '';
            })
            .trim();

        // Zkontrolovat text za časovým rozsahem (pokud existuje), aby se nepletla data před časem
        const timeMatch = cleaned.match(/\d{1,2}(?::\d{2})?\s*[–-]\s*\d{1,2}(?::\d{2})?/);
        let tail = timeMatch ? cleaned.substring(timeMatch.index + timeMatch[0].length) : cleaned;
        tail = tail
            .replace(/(?:[A-Z][A-Z0-9]{1,11}[a-z]{0,2}\/\d{1,3}:?|[Pp]ředpoklady|[Oo]mezení|[Rr]ozvrh|[Aa]notace|[Oo]snova|[Vv]ýstupy|[Kk]líčová|[Ss]tudijní|[Dd]alší)[\s\S]*$/, '')
            .replace(/\s+/g, ' ')
            .trim();

        if (tail.includes(',')) {
            const valid = [];
            for (const rawPart of tail.split(',')) {
                const candidate = rawPart.replace(/\s+/g, ' ').trim();
                if (!candidate || /\d/.test(candidate)) continue;
                if (candidate.length < 3 || candidate.length > 45) continue;
                if (!/^[A-Za-zÁČĎÉĚÍŇÓŘŠŤÚŮÝŽáčďéěíňóřšťúůýž.\-\s]+$/.test(candidate)) continue;
                if (!/[A-Za-zÁČĎÉĚÍŇÓŘŠŤÚŮÝŽáčďéěíňóřšťúůýž]/.test(candidate)) continue;
                if (/^(?:každ|lich|sud|ponděl|úter|střed|čtvrt|pát|sobot|neděl)/i.test(candidate)) continue;
                valid.push(candidate);
            }
            if (valid.length > 0) {
                return valid.join(', ');
            }
        }

        const nameMatch = tail.match(
            /([A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]\.(?:\s*[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]\.)*\s*[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ][a-záčďéěíňóřšťúůýž]+(?:-[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ][a-záčďéěíňóřšťúůýž]+)?)/
        );
        if (nameMatch) {
            return nameMatch[1].replace(/\s+/g, ' ').trim();
        }

        return '';
    }

    function cleanSubjectName(name) {
        if (!name) return '';
        return name
            .replace(/\[i\]/gi, '')
            .replace(/Informace o předmětu.*/i, '')
            .replace(/Rozvrh.*/i, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function parseScheduleSnapshot(raw) {
        const title = String(raw?.title || '').trim();
        const h1 = String(raw?.h1 || '').trim();
        const fullText = String(raw?.text || '').replace(/\r\n/g, '\n');

        let subjectCode = '';
        let subjectName = '';

        const titleMatch = title.match(/([A-Za-z0-9]{2,12})\s+(.+?)\s+-\s+Informace/i);
        if (titleMatch) {
            subjectCode = titleMatch[1];
            subjectName = titleMatch[2];
        } else {
            const h1Match = h1.match(/(?:^|:\s*)([A-Za-z0-9]{2,12})\s+(.+)$/);
            if (h1Match) {
                subjectCode = h1Match[1];
                subjectName = h1Match[2];
            } else {
                const bodyCodeMatch = fullText.match(/Kód předmětu\s*:\s*([A-Za-z0-9]+)/i);
                if (bodyCodeMatch) {
                    subjectCode = bodyCodeMatch[1];
                    subjectName = 'Neznámý (z kódu)';
                }
            }
        }

        subjectName = cleanSubjectName(subjectName);

        // Normalizace slitých řádků z innerText (kód musí začínat písmenem, aby nedělil poměry typu 12/03)
        const normalizedText = fullText
            .replace(/([^\n])\s*([A-Z][A-Z0-9]{1,11}[a-z]{0,2}\/\d{1,3}:?)/g, '$1\n$2')
            .replace(/([^\n])\s*(Rozvrh seminárních\/paralelních skupin:?)/gi, '$1\n$2')
            .replace(
                /([^\n])\s*(Předpoklady|Omezení|Osnova|Anotace|Výstupy|Klíčová témata|Studijní zdroje|Další)/gi,
                '$1\n$2'
            );

        // Přednášky (přeskočí případný výskyt "Rozvrh" v levém menu Moje aplikace)
        const lectureSection = normalizedText.match(
            /Rozvrh\s*\n((?:(?!\nRozvrh\s*\n)[\s\S])+?)(?=\n\s*(?:Rozvrh seminárních|Další|Předpoklady|Omezení)|$)/i
        );
        const lectures = [];

        if (lectureSection) {
            for (const line of lectureSection[1].split('\n')) {
                if (!line.trim()) continue;
                const parsed = parseLine(line);
                if (parsed) {
                    lectures.push({
                        day: parsed.day,
                        block: parsed.block,
                        week: parsed.week,
                        room: parsed.room,
                        type: 'lecture',
                        instructor: extractInstructor(line)
                    });
                }
            }
        }

        // Semináře
        const seminarSection = normalizedText.match(
            /Rozvrh seminárních\/paralelních skupin:?\s*\n([\s\S]+?)(?=\n\s*(?:Předpoklady|Omezení|Osnova|Anotace|Výstupy|Klíčová témata|Studijní zdroje|Další)|$)/i
        );
        const seminars = [];

        if (seminarSection) {
            for (const line of seminarSection[1].split('\n')) {
                if (!line.trim()) continue;
                const groupMatch = line.match(/(?:^|\s)([A-Z][A-Z0-9a-z]{1,11}\/\d{1,3}):?/);
                const group = groupMatch ? groupMatch[1] : '';
                const parsed = parseLine(line);
                if (parsed) {
                    seminars.push({
                        id: group || `SEM-${Math.random().toString(36).substring(2, 7)}`,
                        group,
                        day: parsed.day,
                        block: parsed.block,
                        room: parsed.room,
                        week: parsed.week,
                        instructor: extractInstructor(line)
                    });
                }
            }
        }

        if (!subjectCode && lectures.length === 0 && seminars.length === 0) {
            return {
                success: false,
                error: 'Nenašla se data rozvrhu. Otevři v IS MUNI stránku „Katalog předmětu“.'
            };
        }

        return {
            success: true,
            subject: {
                id: subjectCode || 'UNKNOWN',
                name: subjectName || 'Neznámý předmět',
                lectures,
                seminars
            }
        };
    }

    const api = { parseScheduleSnapshot, parseLine, extractInstructor, cleanSubjectName };
    global.RozpisParser = api;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
