'use strict';

/**
 * Fuzzy word detection.
 *
 * Handles: case, leetspeak, Unicode lookalikes, stretched letters, typos,
 * separators ("l.l.o.y.d", "l l o y d", "ll oyd") and zero-width characters.
 *
 * Run the self test with:  node utils/wordFilter.js --test
 */

const DEFAULTS = {
    target: 'lloyd',

    // Max edit distance (Damerau-Levenshtein) from the target for a whole token.
    maxDistance: 1,

    // Also flag tokens that merely contain the word, e.g. "lloydisthebest".
    matchInsideWords: true,

    // Real words that sit near the target. Matched against the token, and also
    // stripped out of larger tokens so "pinkfloydfan" or "lloydsbank" don't hit.
    allowlist: ['floyd', 'lloyds', 'pinkfloyd', 'cloyd'],
};

// Leetspeak + Unicode lookalikes folded to plain ASCII.
const FOLD = {
    0: 'o', 1: 'l', 3: 'e', 4: 'a', 5: 's', 7: 't',
    '@': 'a', $: 's',
    'ł': 'l', 'ø': 'o', 'ı': 'i', 'ɩ': 'i', 'ӏ': 'l',
    // Cyrillic / Greek lookalikes
    'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'і': 'i',
    'ѕ': 's', 'ԁ': 'd', 'ј': 'j', 'ν': 'v', 'ο': 'o', 'ι': 'i', 'υ': 'u',
};

const ZERO_WIDTH = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u00AD]/g;
const DISCORD_NOISE = /<a?:\w+:\d+>|<[@#][!&]?\d+>|https?:\/\/\S+/g;

function normalize(input) {
    const stripped = String(input)
        .replace(DISCORD_NOISE, ' ')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(ZERO_WIDTH, '')
        .toLowerCase();
    return Array.from(stripped, (ch) => FOLD[ch] ?? ch).join('');
}

const collapse = (s) => s.replace(/(.)\1+/g, '$1');

// Optimal string alignment distance (Levenshtein + adjacent transposition).
function osa(a, b) {
    const m = a.length;
    const n = b.length;
    if (!m) return n;
    if (!n) return m;
    const d = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) d[i][0] = i;
    for (let j = 0; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
            }
        }
    }
    return d[m][n];
}

function createDetector(options = {}) {
    const cfg = { ...DEFAULTS, ...options };
    const target = normalize(cfg.target);
    const targetCollapsed = collapse(target);

    // Longest first so "pinkfloyd" is stripped before "floyd".
    const allow = [...new Set(cfg.allowlist.map((w) => collapse(normalize(w))))]
        .sort((a, b) => b.length - a.length);
    const allowSet = new Set(allow);

    function tokenMatches(token) {
        const c = collapse(token);
        if (allowSet.has(c)) return false;
        if (c === targetCollapsed) return true;

        if (cfg.matchInsideWords) {
            let rest = c;
            for (const word of allow) rest = rest.split(word).join('');
            if (rest.includes(targetCollapsed)) return true;
        }

        if (token.length >= 4 && token.length <= target.length + 2) {
            return osa(token, target) <= cfg.maxDistance;
        }
        return false;
    }

    /** Returns { token } for the first hit, or null. */
    return function detect(content) {
        if (!content) return null;
        const tokens = normalize(content).split(/[^a-z0-9]+/).filter(Boolean);

        // 1. Whole tokens
        for (const t of tokens) {
            if (tokenMatches(t)) return { token: t };
        }

        // 2. Runs of single characters: "l l o y d", "l.l.o.y.d", "l*l*o*y*d"
        for (let i = 0; i < tokens.length; i++) {
            if (tokens[i].length !== 1) continue;
            let j = i;
            let joined = '';
            while (j < tokens.length && tokens[j].length === 1) joined += tokens[j++];
            if (joined.length >= 4 && tokenMatches(joined)) return { token: joined };
            i = j;
        }

        // 3. Short fragments glued together: "ll oyd", "llo yd", "l loyd"
        for (let i = 0; i < tokens.length; i++) {
            let joined = '';
            for (let j = i; j < Math.min(i + 5, tokens.length); j++) {
                if (tokens[j].length > 3) break;
                joined += tokens[j];
                if (j > i && collapse(joined) === targetCollapsed) return { token: joined };
            }
        }

        return null;
    };
}

function runSelfTest() {
    const detect = createDetector();
    const shouldHit = [
        'lloyd', 'LLOYD', 'Lloyd is here', 'l l o y d', 'l.l.o.y.d', 'l*l*o*y*d',
        'l1oyd', 'llllooyyd', 'lloyed', 'loyd', 'llyod', "lloyd's", 'll oyd',
        'lłoyd', 'lloydisthebest', 'l\u200Bloyd', 'LL0YD', 'lloydfloyd',
    ];
    const shouldMiss = [
        'floyd', 'lloyds bank', 'hello there', 'load', 'lord', 'loyal',
        'employed', 'alloyed', 'void', 'i love gold', '<@123456789012345678>',
        'pink floyd', 'pinkfloyd', 'cloyd', 'floyds', 'lloydsbank',
    ];
    let fail = 0;
    for (const s of shouldHit) if (!detect(s)) { console.log('MISSED  :', s); fail++; }
    for (const s of shouldMiss) if (detect(s)) { console.log('FALSE+  :', s); fail++; }
    console.log(fail ? `\n${fail} failing` : 'all tests passed');
    process.exit(fail ? 1 : 0);
}

module.exports = { createDetector, normalize, osa };

if (require.main === module && process.argv.includes('--test')) runSelfTest();