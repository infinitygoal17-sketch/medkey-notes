import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, Navigate, useParams } from 'react-router-dom';
import { getSb, maySignedIn } from './lib';
import { useI18n } from './i18n';
import { xlsxBlob, type Cell } from './xlsx';
import { ExamSheet, TitleParts, countQ, fmtWhen, type Kind, type Pub } from './exam-sheet';
import { useProgress, Write } from './ink';
import { NotifyButton } from './notify';
import { Arw, readYear } from './ui';

/* بلوك الامتحان. The questions and the key stay on the server (/api/exam); this page
   only ever holds the questions the student is answering, in that student's order.
   The runner is calm on purpose: one question at a time, nothing else on screen. */

type Q = { id: string; type: Kind; text: string; marks: number; options?: { id: string; text: string }[] };
type Result = { status: 'submitted'; end_reason: string | null; score: number | null; max: number; submitted_at: string; review_at?: string | null; held?: boolean; review?: RItem[] };
type Leave = { at: string; s: number };
type Active = { status: 'active'; id: string; deadline: string; name: string; email: string; code: string; answers: Record<string, string>; leaves?: Leave[] };

const T = {
    ar: {
        block: 'الامتحانات', blockSub: 'امتحانات أونلاين مجانية. ادخل بحساب جوجل، وجاوب في هدوء.',
        enter: 'ادخل الامتحان', results: 'النتائج', none: 'مفيش امتحانات مفتوحة دلوقتي.',
        min: 'دقيقة', q: 'سؤال', marks: 'درجة', soon: 'يفتح', closed: 'اتقفل', open: 'مفتوح',
        mcq: 'اختر الإجابة الصحيحة', complete: 'أكمل', define: 'عرّف', reason: 'علّل',
        signTitle: 'سجّل دخولك الأول', signSub: 'الامتحان بحساب جوجل، عشان كل طالب يدخل مرة واحدة ونتيجته تتسجل باسمه.', signBtn: 'الدخول بجوجل',
        rules: 'قبل ما تبدأ', start: 'ابدأ الامتحان', starting: 'بنجهّز امتحانك…', yourName: 'الاسم الذي تريد أن يظهر في الشهادة',
        r1: 'الوقت {m} دقيقة، والعدّاد بيبدأ أول ما تدوس ابدأ.',
        r2: 'لو خرجت من صفحة الامتحان أو قفلت المتصفح، امتحانك مش بيتقفل. افتح نفس اللينك ودوس ابدأ، وهتكمّل من مكانك بإجاباتك.',
        rRing: 'إشعار جالك أو مكالمة بترن ورجعت للامتحان على طول؟ عادي، امتحانك مكمّل. بس كل مرة بتخرج فيها بتتسجل.',
        r3: 'قبل ما تبدأ: اشحن الموبايل، وحطه على وضع عدم الإزعاج، واتأكد إن النت كويس، وخلي مدة قفل الشاشة أطول حاجة في الإعدادات. الموقع بيمنع الشاشة تطفي لوحدها، بس متعتمدش على ده.',
        r4: 'إجاباتك بتتحفظ أول بأول. الأسئلة المكتوبة بتتصحح بالمعنى، مش لازم نفس كلام الكتاب.',
        r4mcq: 'إجاباتك بتتحفظ أول بأول على موبايلك وعلى الموقع.',
        rClose: 'الامتحان بيقفل {t}. لو بدأت متأخر، وقتك بيخلص مع قفل الامتحان وإجاباتك بتتسلّم لوحدها.',
        r5: 'لو الصفحة عملت ريفريش أو النت فصل، امتحانك مش بيتقفل. إجاباتك محفوظة على موبايلك، افتح اللينك تاني وكمّل.',
        resumeBtn: 'كمّل الامتحان', resumeNote: 'امتحانك لسه شغال. دوس كمّل وهترجع لإجاباتك.',
        movedTitle: 'الامتحان مفتوح في صفحة تانية', movedSub: 'فتحت الامتحان في صفحة أو جهاز تاني، فالصفحة دي وقفت حفظ عشان الإجابات متتلخبطش. كمّل من هناك، أو دوس كمّل هنا.', movedBtn: 'كمّل هنا',
        stuckTitle: 'لسه بنسلّم إجاباتك', stuckSub: 'النت ضعيف ومقدرناش نوصل. إجاباتك محفوظة على موبايلك، متقفلش الصفحة ودوس جرّب تاني.', sending: 'بنسلّم إجاباتك…',
        once: 'عندك محاولة واحدة بس.',
        rName: 'اكتب اسمك الحقيقي كامل زي ما عايزه يظهر في الشهادة. الاسم ده هو اللي بيتسجل، ومش هتقدر تغيّره بعد ما تبدأ.',
        nameHint: 'اسمك الحقيقي كامل، كلمتين على الأقل، بالعربي أو بالإنجليزي.',
        nameBad: 'اكتب اسمك الحقيقي كامل بحروف بس، كلمتين على الأقل.',
        prev: 'السابق', next: 'التالي', finish: 'تسليم الامتحان', answered: 'اتجاوب {n} من {t}',
        sure: 'تسلّم الامتحان دلوقتي؟', sureLeft: 'لسه فيه {n} سؤال من غير إجابة.', sureAll: 'جاوبت كل الأسئلة.', yes: 'أيوه، سلّم', back: 'ارجع للأسئلة',
        typeHere: 'اكتب إجابتك هنا…', saving: 'بيتحفظ…', saved: 'اتحفظ', offline: 'مفيش نت، هنحفظ أول ما يرجع',
        done: 'امتحانك اتسلّم', score: 'درجتك', after: 'الدرجة النهائية ممكن تتعدل بعد مراجعة الدكتور للأسئلة المكتوبة.',
        why_submit: 'سلّمت الامتحان بنفسك.', why_timeout: 'الوقت خلص واتسلّم لوحده.', why_left: 'اتسلّم لأنك خرجت من صفحة الامتحان.',
        why_fullscreen: 'اتسلّم لأنك قفلت الشاشة الكاملة.', why_screenshot: 'اتسلّم لأنك حاولت تاخد سكرين شوت.', why_reload: 'اتسلّم لأن الصفحة اتفتحت من جديد أو من جهاز تاني.',
        soonAt: 'الامتحان يفتح {t}', closedNow: 'الامتحان ده اتقفل.', err: 'حصلت مشكلة في الاتصال. جرّب تاني.', retry: 'جرّب تاني', loading: 'بيحمّل…', home: 'الرئيسية',
        left: 'متبقي', showTime: 'اعرض الوقت',
        howTitle: 'إزاي تدخل', how1: 'ادخل بحساب جوجل', how2: 'اكتب اسمك زي ما عايزه في الشهادة', how3: 'ابدأ، ودرجتك تظهر أول ما تسلّم',
        yearN: 'سنة {y}', taken: 'اتحلّ', yourMark: 'درجتك', seeResult: 'شوف نتيجتك', noneYear: 'مفيش امتحانات للسنة دي لسه.',
        welcomeTitle: 'أهلاً بيك في امتحانات MedKey', welcomeSub: 'قبل ما تبدأ عرّفنا بنفسك. البيانات دي بتظبط صفحتك وبتوريك امتحانات سنتك، وتقدر تعدّلها بعدين.',
        fullName: 'اسمك الكامل', fullNameHint: 'اكتبه زي ما عايزه يظهر في الشهادة والنتيجة، كلمتين على الأقل بالعربي أو بالإنجليزي.',
        yourCollege: 'الكلية والجامعة (اختياري)', collegePh: 'مثلاً: طب قصر العيني', letsGo: 'يلا نبدأ',
        reviewShow: 'شوف التصحيح', reviewHide: 'اقفل التصحيح', reviewWait: 'التصحيح هيظهر هنا بعد ما الامتحان يقفل الساعة {t}.',
        reviewWaitExam: 'هتلاقي التصحيح كامل في صفحتك بعد ما الامتحان يقفل الساعة {t}.', reviewHere: 'التصحيح كامل موجود في صفحتك.',
        yourAns: 'إجابتك', rightAns: 'الإجابة الصح', whyLbl: 'ليه؟', noAns: 'مجاوبتش', missed: 'النقط اللي فاتتك', modelAns: 'الإجابة النموذجية',
        heldNote: 'النتيجة والتصحيح هيتعلنوا هنا بعد ما الدكتور يراجع الإجابات.',
        scoreOut: 'دي درجتك النهائية بعد مراجعة الدكتور.',
        st_right: 'صح', st_wrong: 'غلط', st_half: 'نص درجة', onlyWrong: 'الغلط بس', showAll: 'الكل', rightN: '{n} صح', wrongN: '{n} غلط', qOf: 'سؤال {a} من {b}', mapLbl: 'خريطة الأسئلة', mineRight: 'إجابتك، وهي الصح', nextWrong: 'الغلط اللي بعده', endRv: 'خلصت المراجعة', again: 'من الأول',
        m_top: 'شغل ممتاز، ورقتك تشرّف.', m_good: 'كويس جدًا، فاضلك حاجات بسيطة.', m_mid: 'عدّيت. راجع الغلط وهتثبّت الباقي.', m_low: 'الامتحان ده كان صعب عليك. ابدأ بالأسئلة الغلط، وكل سؤال معاه السبب.', m_low0: 'الامتحان ده كان صعب عليك. أول ما التصحيح ينزل ابدأ بالأسئلة الغلط.',
        myPage: 'صفحتي', signSubMe: 'صفحتك فيها امتحاناتك ونتايجك. ادخل بحساب جوجل.', editProfile: 'تعديل بياناتي',
        setupTitle: 'أهلاً بيك', setupSub: 'اكتب اسمك واختار سنتك، عشان نوريك امتحانات سنتك ونسجل نتايجك باسمك.', yourYear: 'سنتك الدراسية', saveProfile: 'حفظ',
        dueN: 'امتحانات عليك', takenN: 'امتحانات حليتها', avgN: 'متوسط درجاتك', dueTitle: 'عليك دلوقتي', dueNone: 'مفيش امتحانات مفتوحة عليك دلوقتي.',
        certSub: 'شهادتك جاهزة، تقدر تشوفها وتحمّلها في أي وقت.', certView: 'عرض الشهادة', certDl: 'تحميل PDF', certHidden: 'مخفية عن الطلبة لحد ما تظهرها',
        certExc: 'Certificate of Excellence', certApp: 'Certificate of Appreciation', certFrom: 'مع تحيات Medkey team',
        soonTitle: 'جاية قريب', myResults: 'نتايجي', noResults: 'لسه محليتش امتحانات.', allExams: 'كل الامتحانات',
    },
    en: {
        block: 'Exams', blockSub: 'Free online exams. Sign in with Google and answer at your own pace.',
        enter: 'Enter the exam', results: 'Results', none: 'No exams are open right now.',
        min: 'min', q: 'questions', marks: 'marks', soon: 'Opens', closed: 'Closed', open: 'Open',
        mcq: 'Choose the correct answer', complete: 'Complete', define: 'Define', reason: 'Give reason',
        signTitle: 'Sign in first', signSub: 'The exam uses your Google account, so each student sits it once under their own name.', signBtn: 'Sign in with Google',
        rules: 'Before you start', start: 'Start the exam', starting: 'Preparing your exam…', yourName: 'The name you want on your certificate',
        r1: 'You have {m} minutes. The timer starts when you press Start.',
        r2: 'Leaving the exam page or closing the browser does not end your exam. Open the same link and press Start to carry on with your answers.',
        rRing: 'A notification or a ringing call and you came straight back? That is fine, your exam goes on. Each time you leave is recorded.',
        r3: 'Before you start: charge your phone, turn on Do Not Disturb, check your internet, and set the screen timeout to the longest. The site keeps the screen on, but do not rely on it.',
        r4: 'Your answers save as you go. Written answers are marked by meaning, not word for word.',
        r4mcq: 'Your answers save as you go, on your phone and on the site.',
        rClose: 'The exam closes {t}. If you start late, your time ends when the exam closes and your answers are handed in automatically.',
        r5: 'If the page reloads or the internet drops, your exam does not end. Your answers are kept on your phone: open the link again and carry on.',
        resumeBtn: 'Continue the exam', resumeNote: 'Your exam is still running. Press Continue to get back to your answers.',
        movedTitle: 'The exam is open on another page', movedSub: 'You opened the exam on another page or device, so this page stopped saving to keep your answers in order. Carry on there, or press Continue here.', movedBtn: 'Continue here',
        stuckTitle: 'Still handing in your answers', stuckSub: 'The connection is weak and we could not get through. Your answers are kept on your phone: keep this page open and press Try again.', sending: 'Handing in your answers…',
        once: 'You have one attempt only.',
        rName: 'Write your real full name exactly as you want it on your certificate. This name is recorded and cannot be changed after you start.',
        nameHint: 'Your real full name, at least two words, in Arabic or English.',
        nameBad: 'Write your real full name in letters only, at least two words.',
        prev: 'Previous', next: 'Next', finish: 'Submit exam', answered: '{n} of {t} answered',
        sure: 'Submit the exam now?', sureLeft: '{n} questions are still unanswered.', sureAll: 'You answered every question.', yes: 'Yes, submit', back: 'Back to the questions',
        typeHere: 'Write your answer here…', saving: 'Saving…', saved: 'Saved', offline: 'Offline, will save when back',
        done: 'Your exam is submitted', score: 'Your score', after: 'The final mark may change after the doctor reviews the written answers.',
        why_submit: 'You submitted it yourself.', why_timeout: 'Time ran out and it was submitted automatically.', why_left: 'It was submitted because you left the exam page.',
        why_fullscreen: 'It was submitted because you exited full screen.', why_screenshot: 'It was submitted because a screenshot was attempted.', why_reload: 'It was submitted because the page was opened again or on another device.',
        soonAt: 'The exam opens {t}', closedNow: 'This exam is closed.', err: 'Connection problem. Please try again.', retry: 'Try again', loading: 'Loading…', home: 'Home',
        left: 'Left', showTime: 'Show time',
        howTitle: 'How it works', how1: 'Sign in with Google', how2: 'Type your name as it should appear on the certificate', how3: 'Start, and see your mark as soon as you hand in',
        yearN: 'Year {y}', taken: 'Done', yourMark: 'your mark', seeResult: 'See your result', noneYear: 'No exams for this year yet.',
        welcomeTitle: 'Welcome to MedKey exams', welcomeSub: 'Tell us about yourself first. This sets up your page and shows your year\'s exams, and you can change it later.',
        fullName: 'Your full name', fullNameHint: 'Write it as you want it on your certificate and result, at least two words.',
        yourCollege: 'Faculty and university (optional)', collegePh: 'e.g. Kasr Al Ainy Medicine', letsGo: 'Let\'s start',
        reviewShow: 'See the answers', reviewHide: 'Hide the answers', reviewWait: 'The answers show here once the exam closes at {t}.',
        reviewWaitExam: 'You\'ll find the full answers on your page once the exam closes at {t}.', reviewHere: 'The full answers are on your page.',
        yourAns: 'Your answer', rightAns: 'Right answer', whyLbl: 'Why?', noAns: 'Not answered', missed: 'Points you missed', modelAns: 'Model answer',
        heldNote: 'Your result and the answers will be posted here once the doctor reviews them.',
        scoreOut: 'This is your final mark, checked by the doctor.',
        st_right: 'Right', st_wrong: 'Wrong', st_half: 'Half mark', onlyWrong: 'Wrong only', showAll: 'All', rightN: '{n} right', wrongN: '{n} wrong', qOf: 'Question {a} of {b}', mapLbl: 'Question map', mineRight: 'Your answer, and it is right', nextWrong: 'Next wrong one', endRv: 'You reviewed them all', again: 'Start over',
        m_top: 'Excellent work, a paper to be proud of.', m_good: 'Very good, only small gaps left.', m_mid: 'You passed. Go over the wrong ones to fix the rest.', m_low: 'This one was hard for you. Start with the wrong questions: each one shows the reason.', m_low0: 'This one was hard for you. Once the answers are out, start with the wrong questions.',
        myPage: 'My page', signSubMe: 'Your page holds your exams and results. Sign in with Google.', editProfile: 'Edit my details',
        setupTitle: 'Welcome', setupSub: 'Write your name and pick your year, so we show your year\'s exams and record results under your name.', yourYear: 'Your academic year', saveProfile: 'Save',
        dueN: 'exams due', takenN: 'exams taken', avgN: 'your average', dueTitle: 'Due now', dueNone: 'No open exams are due for you right now.',
        certSub: 'Your certificate is ready. View or download it any time.', certView: 'View certificate', certDl: 'Download PDF', certHidden: 'Hidden from students until you show it',
        certExc: 'Certificate of Excellence', certApp: 'Certificate of Appreciation', certFrom: 'With warm regards, Medkey team',
        soonTitle: 'Coming soon', myResults: 'My results', noResults: 'You have not taken any exams yet.', allExams: 'All exams',
    },
};
type Key = keyof typeof T.ar;
function useT() {
    const { lang } = useI18n();
    const d = T[lang === 'en' ? 'en' : 'ar'];
    return { lang, x: (k: Key, v?: Record<string, string | number>) => String(d[k]).replace(/\{(\w+)\}/g, (_, n) => String(v?.[n] ?? '')) };
}

/* The last sign-in token we had: if renewing it fails mid-exam (weak network), the server still
   accepts it for saving and handing in. Never waits more than 8 seconds for the renewal. */
let lastTok = '';
async function token() {
    if (!lastTok && !maySignedIn()) return '';
    try {
        const t = await Promise.race([
            (async () => { const { data } = await (await getSb()).auth.getSession(); return data.session?.access_token || ''; })(),
            new Promise<string>(r => setTimeout(() => r(''), 8000)),
        ]);
        if (t) lastTok = t;
    } catch { /* keep the last one */ }
    return lastTok;
}
async function api(method: 'GET' | 'POST', q: string, body?: unknown, keepalive = false) {
    const tok = await token();
    /* A weak network can leave a request hanging forever: give up after 20 seconds so the caller tries again. */
    const r = await fetch('/api/exam' + q, {
        method, keepalive, cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(20_000) : undefined,
        headers: { ...(tok ? { Authorization: 'Bearer ' + tok } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e: any = new Error(j.error || String(r.status)); e.status = r.status; e.body = j; throw e; }
    return j;
}

/* ---------------- /exam ---------------- */
type Profile = { name: string; year: number | null; college?: string | null };
type Cert = { slug: string; title: string; name: string; score: number; max: number; kind: 'excellence' | 'appreciation'; url: string; preview?: string | null; download: string | null; hidden: boolean; file?: string };
type MeData = { me: { email: string; google_name: string }; profile: Profile | null; exams: Pub[]; results: MyResult[]; certificates?: Cert[]; owner: boolean; now: number };
type RItem = { n: number; type: Kind; text: string; your: string | null; got: number; max: number; state: 'right' | 'half' | 'wrong'; options?: { id: string; text: string }[]; answer?: string; why?: string | null; model?: string | null; missed?: string[] };
type MyResult = { slug: string; title: string; year: number | null; status: string; score: number | null; max: number | null; end_reason: string | null; submitted_at: string; review_at?: string | null; held?: boolean; review?: RItem[] | null };

function useMe(email: string | null, ready: boolean) {
    const [me, setMe] = useState<MeData | null>(null);
    const [err, setErr] = useState(false);
    const load = useCallback(() => { setErr(false); api('GET', '?me=1').then(setMe).catch(() => setErr(true)); }, []);
    useEffect(() => { if (ready && email) load(); if (ready && !email) setMe(null); }, [ready, email, load]);
    return { me, setMe, err, load };
}

function YearTabsX({ y, setY }: { y: number; setY: (n: number) => void }) {
    const { d } = useI18n();
    const { x } = useT();
    return <div className="mk-yrs" role="group" aria-label={x('yourYear')}>
        {[1, 2, 3, 4, 5].map(n => <button key={n} type="button" aria-pressed={y === n} onClick={() => setY(n)}>{d.yearName[n]}</button>)}
    </div>;
}


/* A blank sheet while the exams load, so the page never looks empty. */
function ExamSkeleton({ n = 2 }: { n?: number }) {
    return <div aria-busy="true" aria-label="loading">{Array.from({ length: n }, (_, i) => <div key={i} className="mk-sheet mk-skel"><div className="mk-sheet-in"><div className="mk-sheet-bub" aria-hidden="true">{Array.from({ length: 9 }, (_, r) => <span key={r}><i /><i /><i /><i /></span>)}</div>
        <div className="mk-sheet-tx"><i className="mk-skel-l is-t" /><i className="mk-skel-l is-s" /><i className="mk-skel-b" /></div></div></div>)}</div>;
}
const doneOf = (r?: MyResult) => (r ? { score: r.score, max: r.max || 0 } : undefined);

const atTime = (iso: string | null | undefined, lang: string) => iso ? new Date(iso).toLocaleTimeString(lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' }) : '';

/* ---------------- first visit: who are you ---------------- */
function Welcome({ init, onSaved, onCancel }: { init: { name: string; year: number | null; college?: string | null }; onSaved: (p: Profile) => void; onCancel?: () => void }) {
    const { x } = useT();
    const { d } = useI18n();
    const [name, setName] = useState(init.name || '');
    const [year, setYear] = useState(init.year || 0);
    const [college, setCollege] = useState(init.college || '');
    const [busy, setBusy] = useState(false);
    const [bad, setBad] = useState(false);
    const ok = nameOk(name) && year > 0;
    const save = async () => {
        setBusy(true); setBad(false);
        try { const j = await api('POST', '', { a: 'profile', name: name.trim(), year, college: college.trim() }); onSaved(j.profile); }
        catch (e: any) { setBad(true); }
        setBusy(false);
    };
    return <section className="mk-exam-intro mk-welcome">
        <h1>{onCancel ? x('editProfile') : x('welcomeTitle')}</h1>
        {!onCancel && <p className="mk-exam-sub">{x('welcomeSub')}</p>}
        <label className="mk-exam-name is-cert"><span>{x('fullName')}</span>
            <input value={name} onChange={e => setName(e.target.value)} maxLength={80} autoComplete="name" dir="auto" />
            <small className={name && !nameOk(name) ? 'is-bad' : ''}>{name && !nameOk(name) ? x('nameBad') : x('fullNameHint')}</small>
        </label>
        <div className="mk-exam-name"><span>{x('yourYear')}</span>
            <div className="mk-exam-years mk-me-years">{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" className={year === n ? 'is-on' : ''} onClick={() => setYear(n)}>{x('yearN', { y: d.yearName[n] })}</button>)}</div>
        </div>
        <label className="mk-exam-name"><span>{x('yourCollege')}</span>
            <input value={college} onChange={e => setCollege(e.target.value)} maxLength={120} placeholder={x('collegePh')} dir="auto" />
        </label>
        {bad && <p className="mk-exam-err" role="alert">{x('err')}</p>}
        <div className="mk-exam-actions">
            <button type="button" className="mk-btn mk-btn-note" onClick={save} disabled={busy || !ok}>{onCancel ? x('saveProfile') : x('letsGo')}</button>
            {onCancel && <button type="button" className="mk-btn mk-btn-add" onClick={onCancel}>{x('back')}</button>}
        </div>
    </section>;
}

/* ---------------- the review, on the student's page ---------------- */
/* One question at a time, marked with a pen: a green circle round the right answer, a red cross
   on a wrong one, the reason under it. The bubbles on top are the whole paper at a glance. */
const Ring = () => <svg className="mk-pen is-ring" viewBox="0 0 44 44" aria-hidden="true"><path pathLength={1} d="M31 5 C18 -1 4 8 4 22 C4 36 16 42 27 40 C39 37 43 25 39 15 C35 5 24 2 14 6" /></svg>;
const Cross = () => <svg className="mk-pen is-cross" viewBox="0 0 44 44" aria-hidden="true"><path pathLength={1} d="M8 9 L36 37" /><path pathLength={1} d="M37 7 L7 38" /></svg>;

function Review({ items }: { items: RItem[] }) {
    const { x } = useT();
    const wrong = items.filter(i => i.state !== 'right').length;
    const [wrongOnly, setWrongOnly] = useState(wrong > 0);
    const [at, setAt] = useState(() => Math.max(0, items.findIndex(i => i.state !== 'right')));
    const q = useRef<HTMLElement>(null);
    const set = items.map((_, i) => i).filter(i => !wrongOnly || items[i].state !== 'right');
    const pos = set.indexOf(at), it = items[at];
    const go = (i: number) => {
        setAt(i);
        requestAnimationFrame(() => { const el = q.current; if (el && (el.getBoundingClientRect().top < 80 || el.getBoundingClientRect().top > innerHeight * .7)) el.scrollIntoView({ block: 'start' }); });
    };
    const filter = (w: boolean) => { setWrongOnly(w); if (w && it.state === 'right') setAt(items.findIndex(i => i.state !== 'right')); };
    if (!it) return null;
    return <div className="mk-rv">
        <div className="mk-rv-filter" role="group">
            {wrong > 0 && <button type="button" className="is-wrong" aria-pressed={wrongOnly} onClick={() => filter(true)}>{x('onlyWrong')} <small>{wrong}</small></button>}
            <button type="button" aria-pressed={!wrongOnly} onClick={() => filter(false)}>{x('showAll')} <small>{items.length}</small></button>
        </div>
        <ol className="mk-rv-map" dir="ltr" aria-label={x('mapLbl')}>{items.map((r, i) => <li key={r.n}>
            <button type="button" className={'is-' + r.state} aria-current={i === at ? 'true' : undefined} aria-label={`${r.n}, ${x(('st_' + r.state) as Key)}`} onClick={() => { if (wrongOnly && r.state === 'right') setWrongOnly(false); go(i); }}>{r.n}</button>
        </li>)}</ol>
        <div className="mk-rv-one"><article key={at} ref={q} className={'mk-rv-q is-' + it.state} aria-live="polite">
            <header><b>{x('qOf', { a: it.n, b: items.length })}</b><span className="mk-rv-st">{x(('st_' + it.state) as Key)}</span><span className="mk-rv-m" dir="ltr">{it.got} / {it.max}</span></header>
            <div dir={/[\u0600-\u06FF]/.test(it.text) ? 'rtl' : 'ltr'}>
            <p className="mk-rv-text" dir="auto">{it.text}</p>
            {it.type === 'mcq' ? <>
                <ul className="mk-rv-opts">{(it.options || []).map(o => {
                    const isAns = o.id === it.answer, mine = o.id === it.your;
                    return <li key={o.id} className={isAns ? 'is-ans' : mine ? 'is-mine' : ''}>
                        <span className="mk-rv-l">{o.id}{isAns ? <Ring /> : mine ? <Cross /> : null}</span>
                        <span><bdi>{o.text}</bdi>{(isAns || mine) && <em>{isAns ? (mine ? x('mineRight') : x('rightAns')) : x('yourAns')}</em>}</span>
                    </li>;
                })}</ul>
                {!it.your && <p className="mk-rv-none">{x('noAns')}</p>}
                {it.why && <p className="mk-fx-why"><b>{x('whyLbl')}</b><span dir="auto">{it.why}</span></p>}
            </> : <div className="mk-rv-w">
                <p className="mk-rv-your"><small>{x('yourAns')}</small>{it.your ? <span dir="auto">{it.your}</span> : <span className="mk-rv-none">{x('noAns')}</span>}</p>
                {it.state !== 'right' && it.model && <p className="mk-rv-model"><small>{it.type === 'complete' ? x('rightAns') : x('modelAns')}</small><span dir="auto">{it.model}</span></p>}
                {it.state !== 'right' && it.missed && it.missed.length > 0 && <div className="mk-rv-miss"><small>{x('missed')}</small><ul dir="auto">{it.missed.map((m, j) => <li key={j}>{m}</li>)}</ul></div>}
            </div>}
            </div>
        </article>
        <div className="mk-rv-nav">
            <button type="button" className="mk-btn mk-btn-add" disabled={pos <= 0} onClick={() => go(set[pos - 1])}>{x('prev')}</button>
            <span dir="ltr">{pos + 1} / {set.length}</span>
            {pos < set.length - 1
                ? <button type="button" className="mk-btn mk-btn-note" onClick={() => go(set[pos + 1])}>{wrongOnly ? x('nextWrong') : x('next')}</button>
                : <button type="button" className="mk-btn mk-btn-add" disabled={set.length < 2} onClick={() => go(set[0])}>{x('again')}</button>}
        </div></div>
    </div>;
}

/* The mark as a doctor leaves it on the paper: red pen, with a ring round it. */
function PenMark({ score, max }: { score: number; max: number }) {
    return <p className="mk-pm" dir="ltr"><b>{score}</b><i>{max}</i><svg viewBox="0 0 200 180" preserveAspectRatio="none" aria-hidden="true"><path pathLength={1} d="M150 20 C92 -8 14 26 12 92 C10 152 78 176 128 164 C182 150 202 96 180 54 C160 16 96 4 52 26" /></svg></p>;
}

/* Wraps a JPEG certificate in a one-page PDF in the browser, for certificates stored as a picture. */
async function jpgToPdf(src: string, name: string) {
    const bytes = new Uint8Array(await (await fetch(src)).arrayBuffer());
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })); });
    const w = img.naturalWidth, h = img.naturalHeight, W = 842, H = Math.round(842 * h / w);
    const enc = new TextEncoder(); const parts: Uint8Array[] = []; const offs: number[] = []; let len = 0;
    const put = (x: string | Uint8Array) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const obj = (n: number, body: string) => { offs[n] = len; put(`${n} 0 obj\n${body}\nendobj\n`); };
    put('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
    offs[4] = len; put(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`); put(bytes); put('\nendstream\nendobj\n');
    const cs = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
    obj(5, `<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
    const x = len; put(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map(n => String(offs[n]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(parts as BlobPart[], { type: 'application/pdf' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
}

function CertCard({ c }: { c: Cert }) {
    const { x, lang } = useT();
    const ar = lang !== 'en';
    const kind = c.kind === 'excellence' ? 'Certificate of Excellence' : 'Certificate of Appreciation';
    const exam = /pharma/i.test(c.slug) ? 'General Pharmacology Exam' : c.title;
    return <article className={'mk-cert' + (ar ? ' mk-cert-ar' : '')} dir={ar ? 'rtl' : 'ltr'} lang={ar ? 'ar' : 'en'}>
        {c.preview && <a className="mk-cert-mat" href={c.url} target="_blank" rel="noopener noreferrer" aria-label={x('certView')}>
            <img src={c.preview} alt={kind + ', ' + c.name} loading="lazy" />
        </a>}
        <div className="mk-cert-body">
            {c.hidden && <p className="mk-cert-hidden">{x('certHidden')}</p>}
            <h3>{ar ? 'شهادتك جاهزة' : 'Your certificate is ready'}</h3>
            <p className="mk-cert-kind" dir="ltr">{kind}, {exam}</p>
            <p className="mk-cert-text">{ar
                ? <>مبروك يا <b dir="auto">{c.name}</b>، حصلت على <b><bdi>{c.score}</bdi> من <bdi>{c.max}</bdi></b>. شكرًا إنك دخلت الامتحان معانا.</>
                : <>Well done, <b>{c.name}</b>. You scored <b>{c.score} out of {c.max}</b>. Thank you for taking the exam with us.</>}</p>
            <div className="mk-cert-btns">
                <a className="mk-cert-btn" href={c.url} target="_blank" rel="noopener noreferrer">{x('certView')}</a>
                {c.download
                    ? <a className="mk-cert-btn mk-cert-btn-2" href={c.download}>{x('certDl')}</a>
                    : <button type="button" className="mk-cert-btn mk-cert-btn-2" onClick={() => { if (c.preview) jpgToPdf(c.preview, c.file || 'Certificate.pdf').catch(() => window.open(c.url, '_blank')); }}>{x('certDl')}</button>}
            </div>
        </div>
    </article>;
}

export function MyResultRow({ r, cert }: { r: MyResult; cert?: Cert }) {
    const { x, lang } = useT();
    const [open, setOpen] = useState(false);
    return <div className={`mk-res-row${open ? ' is-open' : ''}`}>
        <div className="mk-res-h">
            <div><TitleParts t={r.title} as="h3" /><time dateTime={r.submitted_at}>{new Date(r.submitted_at).toLocaleDateString(lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' })}</time></div>
            {r.score !== null && r.max && <PenMark score={r.score} max={r.max} />}
        </div>
        {r.review && r.review.length > 0
            ? <button type="button" className={`mk-btn ${open ? 'mk-btn-add' : 'mk-btn-note'}`} onClick={() => setOpen(o => !o)} aria-expanded={open}>{open ? x('reviewHide') : x('reviewShow')}</button>
            : <p className="mk-exam-sub">{r.held && r.score !== null ? x('scoreOut') : r.held || !r.review_at ? x('heldNote') : x('reviewWait', { t: atTime(r.review_at, lang) })}</p>}
        {open && r.review && <Review items={r.review} />}
        {cert && <CertCard c={cert} />}
    </div>;
}

/* Exam papers turn round the title, some still blank, some already marked; the scroll sends them down to the list. */
function PaperOrbit({ children }: { children: React.ReactNode }) {
    const ref = useProgress<HTMLDivElement>(.16, -.42, (el, p) => {
        (el.querySelector('.mk-orb-tilt') as HTMLElement).style.setProperty('--lp', p.toFixed(4));
        // faded one by one: opacity on their parent would flatten the ring onto the title
        el.querySelectorAll<SVGElement>('.mk-orb-ring svg').forEach(v => { v.style.opacity = p ? (1 - p).toFixed(3) : ''; });
    });
    return <div ref={ref} className="mk-orb"><div className="mk-orb-in">
        <div className="mk-orb-tilt" aria-hidden="true"><div className="mk-orb-ring">
            {[0, 1, 2, 3, 4, 5, 6, 7].map(i => <svg key={i} viewBox="0 0 80 109" style={{ ['--i' as string]: i, ['--rz' as string]: `${[-5, 4, -2, 6, -6, 3, -3, 5][i]}deg` }}>
                <rect className="is-sheet" width="80" height="109" rx="3" /><rect className="is-l" x="10" y="11" width={i % 2 ? 34 : 26} height="5" rx="2.5" />
                {[0, 1, 2, 3, 4].map(r => <React.Fragment key={r}>{[0, 1, 2, 3].map(c => <circle key={c} className={i % 3 !== 2 && c === (i * 3 + r * 5 + r) % 4 ? 'is-on' : 'is-o'} cx={18 + c * 14.6} cy={32 + r * 15} r="4.6" />)}</React.Fragment>)}
                {i % 4 === 1 && <path className="is-red" d="M50 14 l7 8 L72 3" />}{i % 4 === 3 && <path className="is-red" d="M62 24 C48 24 46 6 60 4 C76 2 78 22 58 26" />}
            </svg>)}
        </div></div>
        {children}
    </div></div>;
}

export function ExamHub({ owner, email, ready }: { owner: boolean; email: string | null; ready: boolean }) {
    const { x } = useT();
    const { me, setMe } = useMe(email, ready);
    const [list, setList] = useState<Pub[] | null>(null);
    const [err, setErr] = useState(false);
    const [y, setY] = useState(0);
    const load = useCallback(() => { setErr(false); api('GET', '').then(j => setList(j.exams || [])).catch(() => setErr(true)); }, []);
    useEffect(load, [load]);
    useEffect(() => { if (!y && me?.profile?.year) setY(me.profile.year); }, [me, y]);
    const year = y || readYear() || 1; // the year this visitor picked last
    const order = { open: 0, soon: 1, closed: 2, hidden: 3 };
    const shown = (list || []).filter(e => !e.year || e.year === year).sort((a, b) => order[a.state] - order[b.state]);
    const doneBy = new Map((me?.results || []).filter(r => r.status === 'submitted').map(r => [r.slug, r]));
    if (me && !me.profile?.year) return <Welcome init={{ name: me.profile?.name || me.me.google_name || '', year: null }} onSaved={p => { setMe(m => m && { ...m, profile: p }); if (p.year) setY(p.year); }} />;
    return <>
        <section className="mk-yhead is-hub">
            <PaperOrbit><Write as="h1">{x('block')}</Write></PaperOrbit>
            <p className="mk-exam-sub">{x('blockSub')}</p>
        </section>
        <YearTabsX y={year} setY={setY} />
        {err && <p className="mk-empty" role="alert">{x('err')} <button type="button" className="mk-linkbtn" onClick={load}>{x('retry')}</button></p>}
        {!list && !err && <ExamSkeleton />}
        {list && !shown.length && <p className="mk-empty">{x('noneYear')}</p>}
        {shown.map(e => <ExamSheet key={e.slug} e={e} done={doneOf(doneBy.get(e.slug))} owner={owner} />)}
        <div className="mk-ysec-acts"><NotifyButton />{email && <Link to="/me" className="mk-go">{x('myPage')}<Arw size={18} /></Link>}</div>
    </>;
}

/* ---------------- /me: the student's own page ---------------- */
export function StudentHome({ email, ready }: { email: string | null; ready: boolean }) {
    const { x, lang } = useT();
    const { d } = useI18n();
    const { me, setMe, err, load } = useMe(email, ready);
    const [edit, setEdit] = useState(false);
    if (!ready) return <p className="mk-empty">{x('loading')}</p>;
    if (!email) return <section className="mk-auth mk-exam-intro">
        <h1>{x('signTitle')}</h1><p className="mk-auth-s">{x('signSubMe')}</p>
        <Link className="mk-btn mk-btn-note" to={`/account?next=${encodeURIComponent('/me')}`}>{x('signBtn')}</Link>
    </section>;
    if (err) return <p className="mk-empty" role="alert">{x('err')} <button type="button" className="mk-linkbtn" onClick={load}>{x('retry')}</button></p>;
    if (!me) return <p className="mk-empty">{x('loading')}</p>;
    const setup = !me.profile || !me.profile.year || edit;
    if (setup) return <Welcome init={{ name: me.profile?.name || me.me.google_name || '', year: me.profile?.year || null, college: me.profile?.college }}
        onSaved={p => { setMe(m => m && { ...m, profile: p }); setEdit(false); }} onCancel={me.profile?.year ? () => setEdit(false) : undefined} />;
    const yr = me.profile?.year || 0;
    const doneBy = new Map(me.results.filter(r => r.status === 'submitted').map(r => [r.slug, r]));
    const mine = me.exams.filter(e => !e.year || e.year === yr);
    const due = mine.filter(e => e.state === 'open' && !doneBy.has(e.slug));
    const soon = mine.filter(e => e.state === 'soon');
    const results = me.results.filter(r => r.status === 'submitted');
    const avg = results.length && results.every(r => r.score !== null && r.max) ? Math.round(results.reduce((s, r) => s + (r.score! / r.max!), 0) / results.length * 100) : null;
    return <section className="mk-me">
        <div className="mk-me-head">
            <span className="mk-me-av" aria-hidden="true">{(me.profile?.name || me.me.email).trim().charAt(0).toUpperCase()}</span>
            <div>
                <h1>{me.profile?.name || me.me.google_name || me.me.email}</h1>
                <p className="mk-exam-sub">{yr > 0 && <span>{x('yearN', { y: d.yearName[yr] })}</span>}{me.profile?.college && <bdi>{me.profile.college}</bdi>}<span dir="ltr">{me.me.email}</span></p>
            </div>
            {!setup && <button type="button" className="mk-pill mk-pill-ghost" onClick={() => setEdit(true)}>{x('editProfile')}</button>}
        </div>
        {!setup && <>
            <dl className="mk-me-sum">
                <div><dd>{due.length}</dd><dt>{x('dueN')}</dt></div>
                <div><dd>{results.length}</dd><dt>{x('takenN')}</dt></div>
                {avg !== null && <div><dd dir="ltr">{avg}%</dd><dt>{x('avgN')}</dt></div>}
            </dl>
            <Write as="h2">{x('dueTitle')}</Write>
            {due.length ? due.map(e => <ExamSheet key={e.slug} e={e} owner={me.owner} as="h3" />) : <p className="mk-exam-sub">{x('dueNone')}</p>}
            {soon.length > 0 && <>
                <Write as="h2">{x('soonTitle')}</Write>
                {soon.map(e => <ExamSheet key={e.slug} e={e} owner={me.owner} as="h3" />)}
            </>}
            <Write as="h2">{x('myResults')}</Write>
            {results.length ? <div className="mk-me-results">
                {results.map(r => <MyResultRow key={r.slug} r={r} cert={(me.certificates || []).find(c => c.slug === r.slug)} />)}
            </div> : <p className="mk-exam-sub">{x('noResults')}</p>}
            {(me.certificates || []).filter(c => !results.some(r => r.slug === c.slug)).map(c => <CertCard key={c.slug} c={c} />)}
            <p className="mk-ysec-acts"><Link className="mk-go" to="/exam">{x('allExams')}<Arw size={18} /></Link></p>
        </>}
    </section>;
}

/* ---------------- /exam/:slug ---------------- */
export function ExamPage({ email, ready }: { email: string | null; ready: boolean }) {
    const { slug = '' } = useParams();
    const { x, lang } = useT();
    const [info, setInfo] = useState<any>(null);
    const [err, setErr] = useState('');
    const [run, setRun] = useState<{ att: Active; qs: Q[]; skew: number; k: string } | null>(null);
    const [res, setRes] = useState<Result | null>(null);
    const [busy, setBusy] = useState(false);
    const [name, setName] = useState('');

    const load = useCallback(async () => {
        setErr('');
        try {
            const j = await api('GET', '?slug=' + encodeURIComponent(slug));
            setInfo(j);
            if (j.me) setName(n => n || j.me.name || '');
            if (j.attempt && j.attempt.status === 'submitted') setRes(j.attempt);
            /* An attempt still running means the student left or reloaded: the Continue button picks it up again. */
        } catch (e: any) { setErr(e.status === 404 ? 'none' : 'net'); }
    }, [slug]);
    useEffect(() => { if (ready) load(); }, [ready, email, load]);

    const start = async () => {
        setBusy(true); setErr('');
        const k = crypto.getRandomValues(new Uint32Array(4)).join('-');
        /* No full screen and no lock: the exam opens like any page, and leaving it never ends it. */
        try {
            let dev = '';
            try { dev = localStorage.getItem('mk_dev') || ''; if (!dev) { dev = crypto.getRandomValues(new Uint32Array(4)).join('-'); localStorage.setItem('mk_dev', dev); } } catch { /* private mode: no device id */ }
            const j = await api('POST', '', { a: 'start', slug, k, name: name.trim(), dev, again: !!(info && info.attempt && info.attempt.status === 'active') });
            if (j.attempt.status === 'submitted') { setRes(j.attempt); leaveFull(); }
            else setRun({ att: j.attempt, qs: j.questions, skew: (j.now || Date.now()) - Date.now(), k });
        } catch (e: any) {
            leaveFull();
            if (e.status === 400 && e.body && e.body.error === 'name') setErr('name');
            else if (e.status === 403 && e.body && e.body.error === 'device') setErr('device');
            else if (e.status === 403 && e.body && e.body.exam) setInfo((i: any) => ({ ...i, exam: e.body.exam }));
            else setErr('net');
        } finally { setBusy(false); }
    };

    if (!ready || (!info && !err)) return <ExamSkeleton n={1} />;
    if (err === 'none') return <p className="mk-empty">{x('none')}</p>;
    if (run) return <Runner slug={slug} att={run.att} qs={run.qs} skew={run.skew} k={run.k} onDone={r => { setRun(null); setRes(r); leaveFull(); }} />;
    if (res) return <ResultView r={res} title={info?.exam?.title} />;
    if (!email || !info?.signed) return <section className="mk-auth mk-exam-intro">
        {info?.exam && <ExamSheet e={info.exam} plain />}
        <h1>{x('signTitle')}</h1><p className="mk-auth-s">{x('signSub')}</p>
        <ol className="mk-steps" aria-label={x('howTitle')}>
            <li><i>1</i><span>{x('how1')}</span></li>
            <li><i>2</i><span>{x('how2')}</span></li>
            <li><i>3</i><span>{x('how3')}</span></li>
        </ol>
        <Link className="mk-btn mk-btn-note" to={`/account?next=${encodeURIComponent('/exam/' + slug)}`}>{x('signBtn')}</Link>
    </section>;
    if (info.me && !info.me.year) return <Welcome init={{ name: info.me.name || '', year: null }}
        onSaved={p => { setInfo((i: any) => ({ ...i, me: { ...i.me, name: p.name, year: p.year } })); setName(p.name || ''); }} />;
    const e: Pub = info.exam;
    return <section className="mk-exam-intro">
        <ExamSheet e={e} as="h1" plain />
        <div className="mk-exam-mix">
            {(['mcq', 'complete', 'define', 'reason'] as Kind[]).filter(k => e.counts[k]).map(k => <span key={k}>{x(k)} <b>{e.counts[k]}</b></span>)}
        </div>
        {e.state === 'closed' && <p className="mk-exam-note">{x('closedNow')}</p>}
        {e.ownerTry && <p className="mk-exam-note">{lang === 'en' ? 'Owner preview: the exam is not open to students yet. Your try is timed like a student\'s, and you can clear it afterwards from the results page with "Allow another attempt".' : 'معاينة الأدمن: الامتحان لسه مش مفتوح للطلاب. تجربتك بتتحسب زي الطالب، وتقدر تمسحها بعدين من صفحة النتايج بزرار "السماح بدخول تاني".'}</p>}
        {e.state === 'open' && <>
            <div className="mk-exam-rules">
                <h2>{x('rules')}</h2>
                <ol>
                    <li>{x('r1', { m: e.duration_min })}</li>
                    <li><b>{x('r2')}</b></li>
                    <li>{x('rRing')}</li>
                    <li>{x('r3')}</li>
                    <li>{x('r5')}</li>
                    <li>{x(e.counts.complete || e.counts.define || e.counts.reason ? 'r4' : 'r4mcq')}</li>
                    {e.closes_at && <li><b>{x('rClose', { t: fmtWhen(e.closes_at, lang) })}</b></li>}
                    <li><b>{x('rName')}</b></li>
                </ol>
                <p className="mk-exam-once">{x('once')}</p>
            </div>
            <label className="mk-exam-name is-cert">
                <span>{x('yourName')}</span>
                <input value={name} onChange={ev => setName(ev.target.value)} maxLength={80} autoComplete="name" dir="auto" aria-describedby="mk-name-hint" />
                <small id="mk-name-hint" className={name.trim() && !nameOk(name) ? 'is-bad' : ''}>{name.trim() && !nameOk(name) ? x('nameBad') : x('nameHint')}</small>
            </label>
            {info.attempt && info.attempt.status === 'active' && <p className="mk-exam-note">{x('resumeNote')}</p>}
            <button type="button" className="mk-btn mk-btn-note mk-exam-go" onClick={start} disabled={busy || !nameOk(name)}>{busy ? x('starting') : info.attempt && info.attempt.status === 'active' ? x('resumeBtn') : x('start')}</button>
        </>}
        {err === 'net' && <p className="mk-err" role="alert">{x('err')}</p>}
        {err === 'name' && <p className="mk-err" role="alert">{x('nameBad')}</p>}
        {err === 'device' && <p className="mk-err" role="alert">{lang === 'en' ? 'Another account already took this exam on this device. Each device can enter with one account only.' : 'الجهاز ده دخل منه حساب تاني الامتحان ده. كل جهاز يدخل بحساب واحد بس.'}</p>}
    </section>;
}

export function nameOk(v: string) { const n = v.replace(/\s+/g, ' ').trim(); const w = n.split(' '); return /^[\p{L}\p{M} .'\u2019-]+$/u.test(n) && w.filter(x => x.replace(/[.'\u2019-]/g, '').length >= 2).length >= 2; }


function leaveFull() { try { if (document.fullscreenElement) document.exitFullscreen(); } catch { /* nothing to leave */ } }

/* The paper handed back: title, the mark in red pen, one line on where to start, then the questions. */
function ResultView({ r, title }: { r: Result; title?: string }) {
    const { x, lang } = useT();
    const why = ('why_' + (r.end_reason || 'submit')) as Key;
    const pct = r.score !== null && r.max ? Math.round((r.score / r.max) * 100) : null;
    const rv = r.review && r.review.length > 0 ? r.review : null;
    const msg = pct === null ? null : pct >= 85 ? 'm_top' : pct >= 65 ? 'm_good' : pct >= 50 ? 'm_mid' : rv ? 'm_low' : 'm_low0';
    return <section className="mk-res">
        <div className="mk-paper">
            <header>
                <div>
                    {title ? <TitleParts t={title} as="h1" /> : <h1>{x('done')}</h1>}
                    <p>{title && <><b>{x('done')}</b>. </>}{x(why in T.ar ? why : 'why_submit')}</p>
                </div>
                {r.score !== null && <><span className="mk-sr">{x('score')}</span><PenMark score={r.score} max={r.max} /></>}
            </header>
            {msg && <Write as="p" className="mk-res-msg" delay={.7} speed={1.4}>{x(msg)}</Write>}
            <p className="mk-res-note">{r.held && r.score !== null ? x('scoreOut') : r.held ? x('heldNote') : rv ? x('after') : <>{r.review_at && Date.parse(r.review_at) > Date.now() ? x('reviewWaitExam', { t: atTime(r.review_at, lang) }) : x('reviewHere')} {x('after')}</>}</p>
            {rv && <Review items={rv} />}
        </div>
        <div className="mk-exam-actions">
            <Link className="mk-btn mk-btn-note" to="/me">{x('myPage')}</Link>
            <Link className="mk-btn mk-btn-add" to="/">{x('home')}</Link>
        </div>
    </section>;
}

/* ---------------- the runner ---------------- */
function Runner({ slug, att, qs, skew, k, onDone }: { slug: string; att: Active; qs: Q[]; skew: number; k: string; onDone: (r: Result) => void }) {
    const { x } = useT();
    const [i, setI] = useState(0);
    /* A copy of the answers stays on the student's own phone, so closing the page loses nothing. */
    const localKey = `mk_ans_${slug}_${att.id}`;
    const [ans, setAns] = useState<Record<string, string>>(() => {
        let local: Record<string, string> = {};
        try { local = JSON.parse(localStorage.getItem(localKey) || '{}') || {}; } catch { /* no local copy */ }
        return { ...(att.answers || {}), ...local };
    });
    const [left, setLeft] = useState(() => Date.parse(att.deadline) - (Date.now() + skew));
    const [save, setSave] = useState<'idle' | 'saving' | 'saved' | 'off'>('idle');
    /* The clock stays hidden so nobody watches it tick: shown for a few seconds at the start (so they know it's there),
       on a tap, and by itself every 30 minutes as a reminder. Nothing here talks to the server. */
    const [peek, setPeek] = useState(true);
    const peekT = useRef(0);
    const showClock = useCallback((ms: number) => { setPeek(true); clearTimeout(peekT.current); peekT.current = window.setTimeout(() => setPeek(false), ms); }, []);
    const hideClock = useCallback(() => { clearTimeout(peekT.current); setPeek(false); }, []);
    useEffect(() => {
        const t0 = Date.now(); let shown = 0;
        showClock(10_000);
        const t = setInterval(() => { const n = Math.floor((Date.now() - t0) / 1_800_000); if (n > shown) { shown = n; showClock(15_000); } }, 5000);
        return () => { clearInterval(t); clearTimeout(peekT.current); };
    }, [showClock]);
    const [confirm, setConfirm] = useState(false);
    const [grid, setGrid] = useState(false);
    const [moved, setMoved] = useState(false);
    const [stuck, setStuck] = useState(false);
    const [sending, setSending] = useState(false);
    const ended = useRef(false);
    const ansRef = useRef(ans); ansRef.current = ans;
    const dirty = useRef(true);
    /* Times away from the page, kept here and sent along with the next save. */
    const leavesKey = `mk_lv_${slug}_${att.id}`;
    const leaves = useRef<Leave[]>((() => {
        let local: Leave[] = [];
        try { local = JSON.parse(localStorage.getItem(leavesKey) || '[]') || []; } catch { /* none */ }
        return local.length >= (att.leaves || []).length ? local : (att.leaves || []);
    })());
    const wasFull = useRef(!!document.fullscreenElement);

    /* Hand in. When the clock runs out everyone's page would send at the same second, so each
       waits a random few seconds first (the server still counts answers up to 3 minutes late).
       A failed send is tried again for about two minutes; the answers stay on the phone meanwhile. */
    const lastReason = useRef('submit');
    const holdUntil = useRef(0);
    const end = useCallback(async (reason: string) => {
        if (ended.current || Date.now() < holdUntil.current) return;
        ended.current = true; lastReason.current = reason; setStuck(false); setSending(true);
        if (reason === 'timeout') await new Promise(r => setTimeout(r, Math.random() * 20_000));
        const body = { a: 'submit', slug, k, answers: ansRef.current, reason, leaves: leaves.current };
        const until = Date.now() + 120_000;
        for (let i = 0; Date.now() < until; i++) {
            try {
                const j = await api('POST', '', body, true);
                if (j.attempt && j.attempt.status === 'submitted') { onDone(j.attempt); return; }
                if (j.attempt && j.attempt.status === 'active') { holdUntil.current = Date.now() + 30_000; ended.current = false; setSending(false); return; }
            } catch { /* try again */ }
            await new Promise(r => setTimeout(r, Math.min(20_000, 2000 * 2 ** i) + Math.random() * 2000));
        }
        ended.current = false; setSending(false); setStuck(true);
    }, [slug, k, onDone]);

    /* Backup to the server every 2 minutes while anything is new, and when the page is hidden. */
    const flush = useCallback(async (keep = false) => {
        if (!dirty.current || ended.current) return;
        dirty.current = false; setSave('saving');
        try {
            const j = await api('POST', '', { a: 'save', slug, k, answers: ansRef.current, leaves: leaves.current }, keep);
            if (j.attempt) { ended.current = true; onDone(j.attempt); return; }
            if (j.moved) { ended.current = true; setMoved(true); return; }
            setSave('saved');
        }
        catch { dirty.current = true; setSave('off'); }
    }, [slug, k, onDone]);
    useEffect(() => { const t = setInterval(() => flush(), 120_000); return () => clearInterval(t); }, [flush]);

    /* The clock is the server's. */
    useEffect(() => {
        const t = setInterval(() => {
            const l = Date.parse(att.deadline) - (Date.now() + skew);
            setLeft(l);
            if (l <= 0) end('timeout');
        }, 500);
        return () => clearInterval(t);
    }, [att.deadline, skew, end]);

    /* The locks. Leaving the page never ends the exam: the time away is noted, and the answers are saved on the way out. */
    useEffect(() => {
        const fine = window.matchMedia('(pointer: fine)').matches;
        let blurT = 0;
        let awayAt = 0;
        const onVis = () => {
            if (document.visibilityState === 'hidden') { if (!awayAt) awayAt = Date.now(); flush(true); return; }
            if (!awayAt) return;
            const ms = Date.now() - awayAt; awayAt = 0;
            leaves.current = [...leaves.current, { at: new Date(Date.now() - ms).toISOString(), s: Math.round(ms / 1000) }].slice(-50);
            try { localStorage.setItem(leavesKey, JSON.stringify(leaves.current)); } catch { /* storage full */ }
        };
        const onHide = () => flush(true);
        const onBlur = () => { if (!fine) return; blurT = 0; };
        const onFocus = () => clearTimeout(blurT);
        const onFull = () => { if (document.fullscreenElement) wasFull.current = true; };
        const inField = (e: Event) => !!(e.target as Element | null)?.closest?.('textarea, input');
        const stop = (e: Event) => { if (e.type === 'paste' || !inField(e)) e.preventDefault(); };
        const onKey = (e: KeyboardEvent) => {
            const mod = e.ctrlKey || e.metaKey;
            if (e.key === 'F12' || (mod && ['p', 's', 'u', 'c', 'x'].includes(e.key.toLowerCase()) && !inField(e)) || (mod && e.key.toLowerCase() === 'v') || (mod && e.shiftKey && ['i', 'j', 'c'].includes(e.key.toLowerCase()))) e.preventDefault();
        };
        const onPop = () => { history.pushState({ mkExam: 1 }, ''); };
        /* Keep the screen on, so it never times out and locks mid-exam. */
        let lock: any = null;
        try { (navigator as any).wakeLock?.request('screen').then((l: any) => { lock = l; }).catch(() => { /* not allowed here */ }); } catch { /* no wake lock */ }
        history.pushState({ mkExam: 1 }, '');
        document.addEventListener('visibilitychange', onVis);
        window.addEventListener('pagehide', onHide);
        window.addEventListener('blur', onBlur);
        window.addEventListener('focus', onFocus);
        document.addEventListener('fullscreenchange', onFull);
        window.addEventListener('popstate', onPop);
        ['contextmenu', 'copy', 'cut', 'paste', 'dragstart', 'selectstart'].forEach(t => document.addEventListener(t, stop));
        window.addEventListener('keydown', onKey, true);
        document.documentElement.classList.add('mk-exam-on');
        return () => {
            try { lock?.release(); } catch { /* already gone */ }
            document.removeEventListener('visibilitychange', onVis);
            window.removeEventListener('pagehide', onHide);
            window.removeEventListener('blur', onBlur);
            window.removeEventListener('focus', onFocus);
            document.removeEventListener('fullscreenchange', onFull);
            window.removeEventListener('popstate', onPop);
            ['contextmenu', 'copy', 'cut', 'paste', 'dragstart', 'selectstart'].forEach(t => document.removeEventListener(t, stop));
            window.removeEventListener('keydown', onKey, true);
            document.documentElement.classList.remove('mk-exam-on');
            clearTimeout(blurT);
            /* Leaving the exam screen inside the site: save, the exam goes on. */
            flush(true);
        };
    }, [end, flush, slug, k, leavesKey]);

    const set = (id: string, v: string) => {
        dirty.current = true;
        setAns(a => { const n = { ...a, [id]: v }; try { localStorage.setItem(localKey, JSON.stringify(n)); } catch { /* storage full or private mode */ } return n; });
    };
    const q = qs[i];
    const done = qs.filter(z => (ans[z.id] || '').trim()).length;
    const mm = Math.max(0, Math.floor(left / 60000)), ss = Math.max(0, Math.floor(left / 1000) % 60);
    const hh = Math.floor(mm / 60);
    const clock = hh ? `${hh}:${String(mm % 60).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
    const mark = useMemo(() => {
        const s = `${att.name} · ${att.email} · ${att.code}`.replace(/[<&>"]/g, '');
        const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='420' height='220'><text x='0' y='120' transform='rotate(-22 210 110)' fill='rgba(128,128,128,0.16)' font-family='system-ui,sans-serif' font-size='15'>${s}</text></svg>`;
        return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
    }, [att]);

    return createPortal(<div className="mk-run" dir="rtl">
        <header className="mk-run-top">
            <button type="button" className={`mk-run-clock${peek ? ' is-open' : ''}${peek && left < 5 * 60000 ? ' is-low' : ''}`} aria-live="off" aria-expanded={peek} aria-label={peek ? `${x('left')} ${clock}` : x('showTime')} title={x('showTime')} onClick={() => peek ? hideClock() : showClock(8000)}>
                <svg className="mk-run-clock-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2.5M9.5 2.5h5" /></svg>
                <span className="mk-run-clock-t" aria-hidden={!peek}><b dir="ltr">{clock}</b></span>
            </button>
            <button type="button" className="mk-run-count" onClick={() => setGrid(g => !g)} aria-expanded={grid}>{x('answered', { n: done, t: qs.length })}</button>
            <span className={`mk-run-save is-${save}`}>{save === 'saving' ? x('saving') : save === 'saved' ? x('saved') : save === 'off' ? x('offline') : ''}</span>
        </header>
        <div className="mk-run-bar"><i style={{ width: `${((i + 1) / qs.length) * 100}%` }} /></div>
        {grid && <nav className="mk-run-grid" aria-label="questions">
            {qs.map((z, n) => <button key={z.id} type="button" className={`${n === i ? 'is-cur' : ''} ${(ans[z.id] || '').trim() ? 'is-ans' : ''}`} onClick={() => { setI(n); setGrid(false); }}>{n + 1}</button>)}
        </nav>}
        <main className="mk-run-main">
            <div className="mk-run-card" key={q.id}>
                <p className="mk-run-kind">{x(q.type)} <span>· {q.marks} {x('marks')}</span></p>
                <div className="mk-run-q" dir="ltr"><span className="mk-run-n">{i + 1}</span><p>{q.text}</p></div>
                {q.type === 'mcq' && <div className="mk-run-opts" dir="ltr" role="radiogroup">
                    {(q.options || []).map((o, n) => <button key={o.id} type="button" role="radio" aria-checked={ans[q.id] === o.id} className={ans[q.id] === o.id ? 'is-on' : ''} onClick={() => set(q.id, o.id)}>
                        <span className="mk-run-l">{String.fromCharCode(97 + n)}</span><span>{o.text}</span>
                    </button>)}
                </div>}
                {q.type === 'complete' && <input className="mk-run-in" dir="auto" value={ans[q.id] || ''} onChange={e => set(q.id, e.target.value)} placeholder={x('typeHere')} maxLength={300} autoComplete="off" spellCheck={false} />}
                {(q.type === 'define' || q.type === 'reason') && <textarea className="mk-run-in mk-run-ta" dir="auto" value={ans[q.id] || ''} onChange={e => set(q.id, e.target.value)} placeholder={x('typeHere')} maxLength={4000} rows={6} autoComplete="off" spellCheck={false} />}
            </div>
        </main>
        <footer className="mk-run-foot">
            <button type="button" className="mk-btn mk-btn-add" onClick={() => setI(n => Math.max(0, n - 1))} disabled={i === 0}>{x('prev')}</button>
            {i < qs.length - 1
                ? <button type="button" className="mk-btn mk-btn-note" onClick={() => setI(n => Math.min(qs.length - 1, n + 1))}>{x('next')}</button>
                : <button type="button" className="mk-btn mk-btn-note" onClick={() => setConfirm(true)}>{x('finish')}</button>}
        </footer>
        {i < qs.length - 1 && <button type="button" className="mk-run-submit" onClick={() => setConfirm(true)}>{x('finish')}</button>}
        {confirm && <div className="mk-run-modal" role="dialog" aria-modal="true">
            <div>
                <h2>{x('sure')}</h2>
                <p>{qs.length - done ? x('sureLeft', { n: qs.length - done }) : x('sureAll')}</p>
                <div className="mk-run-modal-b">
                    <button type="button" className="mk-btn mk-btn-note" onClick={() => end('submit')}>{x('yes')}</button>
                    <button type="button" className="mk-btn mk-btn-add" onClick={() => setConfirm(false)}>{x('back')}</button>
                </div>
            </div>
        </div>}
        {(moved || stuck || sending) && <div className="mk-run-modal" role="dialog" aria-modal="true">
            <div>
                <h2>{moved ? x('movedTitle') : stuck ? x('stuckTitle') : x('sending')}</h2>
                {moved && <p>{x('movedSub')}</p>}
                {stuck && <p>{x('stuckSub')}</p>}
                {(moved || stuck) && <div className="mk-run-modal-b">
                    {moved ? <button type="button" className="mk-btn mk-btn-note" onClick={() => location.reload()}>{x('movedBtn')}</button>
                        : <button type="button" className="mk-btn mk-btn-note" onClick={() => end(lastReason.current)}>{x('retry')}</button>}
                </div>}
            </div>
        </div>}
        <div className="mk-run-wm" style={{ backgroundImage: mark }} aria-hidden="true" />
        <div className="mk-run-id" aria-hidden="true" dir="ltr">{att.name} · {att.code}</div>
    </div>, document.body);
}

/* ---------------- /owner/exam/:slug ---------------- */
type Att = { id: string; leaves?: { at: string; s: number }[]; ip?: string | null; year?: number | null; name: string; email: string; status: string; started_at: string; submitted_at: string | null; end_reason: string | null; score: number | null; max_score: number | null; qids: string[]; answers: Record<string, string>; overrides: Record<string, number>; detail: Record<string, { got: number; max: number; points?: number[]; auto?: number }> | null };
export function ExamAdmin() {
    const { slug = '' } = useParams();
    const { x, lang } = useT();
    const [data, setData] = useState<{ exam: any; attempts: Att[] } | null>(null);
    const [err, setErr] = useState('');
    const [open, setOpen] = useState<string | null>(null);
    const [showKey, setShowKey] = useState(false);
    const load = useCallback(() => { api('GET', `?slug=${encodeURIComponent(slug)}&admin=1`).then(setData).catch(e => setErr(e.status === 401 ? 'sign' : e.status === 403 ? 'owner' : e.status === 404 ? 'none' : 'net')); }, [slug]);
    useEffect(load, [load]);
    if (err === 'sign') return <Navigate to={`/account?next=${encodeURIComponent(`/owner/exam/${slug}`)}`} replace />;
    if (err) return <p className="mk-empty">{err === 'owner' ? (lang === 'en' ? 'This page is for the site owner only.' : 'الصفحة دي لصاحب الموقع بس.') : err === 'none' ? (lang === 'en' ? 'No exam with this link.' : 'مفيش امتحان باللينك ده.') : x('err')}</p>;
    if (!data) return <p className="mk-empty">{x('loading')}</p>;
    const byId = new Map<string, any>((data.exam.questions || []).map((q: any) => [q.id, q]));
    const done = data.attempts.filter(a => a.status === 'submitted');
    const avg = done.length ? Math.round((done.reduce((s, a) => s + (a.score || 0), 0) / done.length) * 10) / 10 : 0;
    const ar = lang !== 'en';
    const why: Record<string, string> = { submit: ar ? 'سلّم' : 'submitted', timeout: ar ? 'الوقت' : 'time', left: ar ? 'خرج' : 'left', fullscreen: ar ? 'شاشة كاملة' : 'full screen', screenshot: ar ? 'سكرين' : 'screenshot', reload: ar ? 'فتح تاني' : 'reopened' };
    const override = async (att: Att, qid: string, v: string) => {
        const j = await api('POST', '', { a: 'override', slug, attempt: att.id, qid, marks: v === '' ? null : Number(v) });
        if (j.attempt) setData(d => d && { ...d, attempts: d.attempts.map(a => a.id === att.id ? j.attempt : a) });
    };
    const reset = async (att: Att) => { await api('POST', '', { a: 'reset', slug, attempt: att.id }); load(); };
    const excel = () => {
        const qs: any[] = data.exam.questions || [];
        const optText = (q: any, id: string) => { const o = (q.options || []).find((z: any) => z.id === id); return o ? o.text : ''; };
        const kindAr: Record<string, string> = { mcq: 'اختر', complete: 'أكمل', define: 'عرّف', reason: 'علّل' };
        const fmt = (iso: string | null) => iso ? new Date(iso).toLocaleString('en-GB', { timeZone: 'Africa/Cairo' }) : '';
        const head: Cell[] = ['#', 'الاسم', 'الإيميل', 'السنة', 'الدرجة', 'من', '%', 'الاختياري', 'المكتوب', 'طريقة التسليم', 'بدأ', 'سلّم', 'IP', 'نفس الـ IP مع', 'مرات الخروج القصير', 'ثواني بره الصفحة'];
        qs.forEach((q, n) => { head.push(`س${n + 1} إجابة`, `س${n + 1} درجة`); });
        const rows: Cell[][] = [head];
        data.attempts.forEach((a, i) => {
            const isM = (id: string) => byId.get(id)?.type === 'mcq';
            const sumOf = (f: (id: string) => boolean) => (a.qids || []).filter(f).reduce((s, id) => s + (a.detail?.[id]?.got || 0), 0);
            const r: Cell[] = [i + 1, a.name, a.email, a.year || '', a.score ?? '', a.max_score ?? '', a.score !== null && a.max_score ? Math.round((a.score / a.max_score) * 1000) / 10 : '',
                sumOf(isM), sumOf(id => !isM(id)), a.status === 'active' ? 'بيحل' : why[a.end_reason || 'submit'], fmt(a.started_at), fmt(a.submitted_at), a.ip || '', a.ip ? data.attempts.filter(b => b.id !== a.id && b.ip === a.ip).map(b => b.name).join('، ') : '', (a.leaves || []).length, (a.leaves || []).reduce((t, l) => t + (l.s || 0), 0)];
            qs.forEach(q => {
                const got = (a.qids || []).includes(q.id);
                const v = a.answers?.[q.id] || '';
                r.push(got ? (q.type === 'mcq' ? (v ? `${v}) ${optText(q, v)}` : '') : v) : '', got ? (a.detail?.[q.id]?.got ?? 0) : '');
            });
            rows.push(r);
        });
        const keyRows: Cell[][] = [['#', 'النوع', 'السؤال', 'الاختيارات', 'الإجابة الصحيحة', 'الدرجة', 'جاوبوه صح', 'حلّوه']];
        qs.forEach((q, n) => {
            const takers = data.attempts.filter(a => (a.qids || []).includes(q.id));
            const right = takers.filter(a => (a.detail?.[q.id]?.got || 0) >= (q.marks || 1)).length;
            keyRows.push([n + 1, kindAr[q.type] || q.type, q.text, q.type === 'mcq' ? (q.options || []).map((o: any) => `${o.id}) ${o.text}`).join('\n') : '',
                q.type === 'mcq' ? `${q.answer}) ${optText(q, q.answer)}` : (q.model || ''), q.marks || 1, right, takers.length]);
        });
        const blob = xlsxBlob([
            { name: 'النتائج', rows, rtl: true, widths: [5, 24, 30, 7, 8, 6, 7, 10, 10, 14, 20, 20, ...qs.flatMap(() => [30, 8])] },
            { name: 'الأسئلة والإجابات', rows: keyRows, widths: [5, 8, 60, 40, 50, 7, 10, 8] },
        ]);
        const u = URL.createObjectURL(blob); const l = document.createElement('a'); l.href = u; l.download = `${slug}-results.xlsx`; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
    };
    return <section className="mk-exam-admin">
        <h1>{data.exam.title}</h1>
        <div className="mk-exam-stats">
            <div><b>{data.attempts.length}</b><span>{ar ? 'دخلوا' : 'started'}</span></div>
            <div><b>{done.length}</b><span>{ar ? 'سلّموا' : 'submitted'}</span></div>
            <div><b dir="ltr">{avg} / {data.exam.max}</b><span>{ar ? 'المتوسط' : 'average'}</span></div>
        </div>
        <div className="mk-exam-actions">
            <button type="button" className="mk-btn mk-btn-note" onClick={excel}>{ar ? 'تنزيل شيت الإكسل' : 'Download Excel sheet'}</button>
            <button type="button" className="mk-btn mk-btn-add" onClick={load}>{ar ? 'تحديث' : 'Refresh'}</button>
            <button type="button" className="mk-btn mk-btn-add" onClick={() => setShowKey(s => !s)}>{ar ? 'الأسئلة والإجابات' : 'Questions and key'}</button>
        </div>
        {showKey && <ol className="mk-exam-key" dir="ltr">
            {(data.exam.questions || []).map((q: any) => <li key={q.id} className={q.flag ? 'is-flag' : ''}>
                <p><b>[{q.type}]</b> {q.text}</p>
                {q.type === 'mcq' ? <p>✓ {(q.options.find((o: any) => o.id === q.answer) || {}).text}</p> : <p>✓ {q.model}</p>}
                {q.flag && <p className="mk-err">{q.flag}</p>}
            </li>)}
        </ol>}
        <div className="mk-exam-table">
            {data.attempts.map(a => <div key={a.id} className="mk-exam-row">
                <button type="button" className="mk-exam-row-h" onClick={() => setOpen(o => o === a.id ? null : a.id)}>
                    <span><b>{a.name}</b><small dir="ltr">{a.email}</small></span>
                    <span dir="ltr" className="mk-exam-row-s">{a.status === 'active' ? '…' : `${a.score} / ${a.max_score}`}</span>
                    <span className={`mk-exam-why is-${a.end_reason || 'active'}`}>{a.status === 'active' ? (ar ? 'بيحل' : 'in progress') : why[a.end_reason || 'submit']}</span>
                    {(a.leaves || []).length > 0 && <span className="mk-exam-why is-left" title={ar ? 'مرات خرج فيها من الصفحة ورجع في أقل من 30 ثانية' : 'Times they left the page and came back within 30 seconds'}>{ar ? `خرج ${(a.leaves || []).length} مرة` : `left ${(a.leaves || []).length}×`}</span>}
                </button>
                {open === a.id && <div className="mk-exam-row-b">
                    {(a.qids || []).filter(id => byId.get(id) && byId.get(id).type !== 'mcq').map(id => {
                        const q = byId.get(id); const dt = a.detail?.[id];
                        return <div key={id} className="mk-exam-ans" dir="ltr">
                            <p className="mk-exam-ans-q">{q.text}</p>
                            <p className="mk-exam-ans-a">{a.answers?.[id] || '—'}</p>
                            {q.points && <p className="mk-exam-ans-p">{q.points.map((p: any, n: number) => <span key={n} className={dt?.points?.includes(n) ? 'is-hit' : ''}>{p.text}</span>)}</p>}
                            <label className="mk-exam-ans-m">{ar ? 'الدرجة' : 'Mark'} <input type="number" min={0} max={q.marks} step={0.5} defaultValue={a.overrides?.[id] ?? dt?.got ?? 0} onBlur={e => override(a, id, e.target.value)} /> / {q.marks}{dt?.auto !== undefined && <small> (auto {dt.auto})</small>}</label>
                        </div>;
                    })}
                    <p className="mk-exam-mcq">{ar ? 'الاختياري' : 'MCQ'}: <b dir="ltr">{(a.qids || []).filter(id => byId.get(id)?.type === 'mcq').reduce((s, id) => s + (a.detail?.[id]?.got || 0), 0)} / {(a.qids || []).filter(id => byId.get(id)?.type === 'mcq').length}</b></p>
                    <button type="button" className="mk-linkbtn mk-del" onClick={() => { if (window.confirm(ar ? 'تمسح محاولة الطالب ده وتسمح له يدخل تاني؟' : 'Delete this attempt and let the student sit again?')) reset(a); }}>{ar ? 'السماح بدخول تاني' : 'Allow another attempt'}</button>
                </div>}
            </div>)}
        </div>
    </section>;
}

/* ---------------- the exams panel on /owner ---------------- */
export function OwnerExams() {
    const { x, lang } = useT();
    const [list, setList] = useState<Pub[] | null>(null);
    const [err, setErr] = useState(false);
    useEffect(() => { api('GET', '').then(j => setList(j.exams || [])).catch(() => setErr(true)); }, []);
    const ar = lang !== 'en';
    return <div className="mk-own-exams">
        <h2 className="mk-sub">{x('block')}</h2>
        {err && <p className="mk-empty">{x('err')}</p>}
        {!list && !err && <p className="mk-empty">{x('loading')}</p>}
        {list && !list.length && <p className="mk-empty">{x('none')}</p>}
        {list && list.map(e => <div key={e.slug} className="mk-own-exam">
            <div><b>{e.title}</b><small>{(ar ? 'سنة ' : 'Year ') + (e.year || 1)} · {countQ(e.counts)} {x('q')} · {e.max} {x('marks')} · {e.state === 'open' ? x('open') : e.state === 'soon' ? x('soon') : x('closed')}</small></div>
            <div className="mk-exam-actions">
                <Link className="mk-btn mk-btn-note" to={`/owner/exam/${e.slug}`}>{ar ? 'النتايج والإجابات والشيت' : 'Results, answers and sheet'}</Link>
                <Link className="mk-btn mk-btn-add" to={`/exam/${e.slug}`}>{ar ? 'افتح الامتحان' : 'Open the exam'}</Link>
            </div>
        </div>)}
    </div>;
}
