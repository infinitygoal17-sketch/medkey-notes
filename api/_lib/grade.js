/* Exam grading. Runs on the server only; the answer key never reaches the browser.

   mcq       exact option id.
   complete  full marks when the answer matches any accepted phrase.
   define /  key points: each point lists phrases that say it in different words.
   reason    A point counts when every word of one phrase appears in the answer
             (any order, small spelling slips and word endings forgiven).
             The owner asked that an answer close in meaning gets FULL marks, so a
             question reaches full marks at `full_at` points (default: all but one),
             and also when the answer covers most of the model answer's words. */

const STOP = new Set('a an the of to in on at by for and or is are was were be been it its this that these those with as from into due because so which who than then there their they he she we you i also very more most such can may will would should has have had do does did'.split(' '));
const NEG = new Set(['not', 'no', 'cannot', 'cant', 'dont', 'doesnt', 'isnt', 'wont', 'never', 'unable', 'without', 'لا', 'لم', 'ليس', 'مش', 'غير']);

export function norm(s) {
    let t = String(s || '').toLowerCase();
    t = t.replace(/[\u064B-\u065F\u0670\u0640]/g, '')            // Arabic diacritics and tatweel
        .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
        .replace(/[₀-₉]/g, d => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(d)))
        .replace(/β/g, ' beta ').replace(/α/g, ' alpha ')
        .replace(/\b(beta|alpha)\s*-?\s*(\d)\b/g, '$1$2')
        .replace(/\bb\s*-?\s*(\d)\b/g, 'beta$1')
        .replace(/n['’]t\b/g, ' not').replace(/\bcan\s*not\b/g, 'not')
        .replace(/\bach\b/g, 'acetylcholine').replace(/\bbbb\b/g, 'blood brain barrier')
        .replace(/\bbp\b/g, 'blood pressure').replace(/\bgit\b/g, 'gastrointestinal')
        .replace(/[^a-z0-9\u0600-\u06FF]+/g, ' ');
    return t.trim();
}
const toks = s => norm(s).split(' ').filter(Boolean).map(w => (NEG.has(w) ? 'not' : w));
const content = s => toks(s).filter(w => !STOP.has(w));

function lev(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    const m = a.length, n = b.length;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
        const cur = [i];
        for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = cur;
    }
    return prev[n];
}
/* Does the student's word w say the key word k? */
function same(k, w) {
    if (k === w) return true;
    if (k.length >= 4 && w.startsWith(k)) return true;              // reabsorb → reabsorbed
    if (w.length >= 5 && k.startsWith(w)) return true;              // vasoconstrict ← vasoconstriction (stem written short)
    if (k.length >= 6 && w.includes(k)) return true;                // cholinesterase ⊂ acetylcholinesterase
    if (k.length >= 5 && w.length >= 5) {
        const cut = w.slice(0, k.length + 1);
        const d = Math.min(lev(k, w), lev(k, w.slice(0, k.length)), lev(k, cut));
        if (d <= (k.length >= 9 ? 2 : 1)) return true;              // spelling slips
    }
    return false;
}
const has = (words, k) => words.some(w => same(k, w));
export function phraseIn(words, phrase) {
    const need = content(phrase);
    if (!need.length) return false;
    return need.every(k => has(words, k));
}

function coverage(words, model, question) {
    const q = new Set(content(question));
    const key = [...new Set(content(model))].filter(k => k.length > 2 && ![...q].some(x => same(k, x)));
    if (key.length < 3) return 0;
    return key.filter(k => has(words, k)).length / key.length;
}

export function gradeOne(q, ans) {
    const marks = Number(q.marks) || 1;
    if (q.type === 'mcq') return { got: ans && ans === q.answer ? marks : 0, max: marks };
    const text = String(ans || '').slice(0, 4000);
    const words = toks(text);
    if (!words.length) return { got: 0, max: marks, points: [] };
    if (q.type === 'complete') {
        /* The exact term only: no synonyms beyond the accept list, and no hedging with a list of guesses. */
        const longest = Math.max(1, ...(q.accept || []).map(p => toks(p).length));
        const ok = words.length <= longest + 2 && (q.accept || []).some(p => phraseIn(words, p)) && !(q.reject || []).some(p => phraseIn(words, p));
        return { got: ok ? marks : 0, max: marks };
    }
    const pts = q.points || [];
    const hit = pts.map(p => (p.any || []).some(ph => phraseIn(words, ph)));
    const n = hit.filter(Boolean).length;
    const fullAt = Math.max(1, Number(q.full_at) || Math.max(1, pts.length - 1));
    const byPoints = Math.min(1, n / fullAt);
    const cov = q.model ? coverage(words, q.model, q.text) : 0;
    const byCover = cov >= 0.5 ? 1 : cov >= 0.3 ? 0.5 : 0;
    const frac = Math.max(byPoints, byCover);
    const got = Math.round(frac * marks * 2) / 2;                   // half marks at most
    return { got, max: marks, points: hit.map((h, i) => (h ? i : -1)).filter(i => i >= 0), cover: Math.round(cov * 100) / 100 };
}

export function gradeAll(questions, answers, overrides) {
    const detail = {};
    let score = 0, max = 0;
    for (const q of questions) {
        const r = gradeOne(q, answers ? answers[q.id] : undefined);
        if (overrides && overrides[q.id] !== undefined && overrides[q.id] !== null) { r.auto = r.got; r.got = Math.max(0, Math.min(r.max, Number(overrides[q.id]) || 0)); }
        detail[q.id] = r;
        score += r.got; max += r.max;
    }
    return { score: Math.round(score * 2) / 2, max, detail };
}
