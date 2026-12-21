import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useI18n } from './i18n';
import { getSb } from './lib';
import { MyResultRow } from './exam';
import './students.css';

type C = { email: string | null; owner: boolean; ready: boolean };

type Attempt = {
    id: string;
    slug: string | null;
    title: string | null;
    year: number | null;
    status: 'active' | 'submitted';
    score: number | null;
    max: number | null;
    started_at: string;
    submitted_at: string | null;
    deadline: string | null;
    end_reason: string | null;
    review: RItem[] | null;
};
type RItem = { n: number; type: string; text: string; your: string | null; got: number; max: number; state: 'right' | 'half' | 'wrong'; options?: { id: string; text: string }[]; answer?: string; why?: string | null; model?: string | null; missed?: string[] };

type Cert = { exam_slug: string; exam_title: string; kind: string; score: number | null; file_name: string | null; issued_at: string | null; visible: boolean };

type Row = {
    id: string;
    email: string;
    name: string;
    year: number | null;
    college: string | null;
    joined_at: string;
    last_sign_in_at: string | null;
    last_active: string | null;
    attempts: number;
    submitted: number;
    avg: number | null;
    last_attempt: Attempt | null;
    certificates: Cert[];
};

type Loose = { email: string; name: string; certificates: Cert[] };
type ListData = { students: Row[]; orphans: Row[]; loose: Loose[]; total: number; now: number };
type OneData = { certificates: Cert[]; student: { id: string; email: string; name: string; is_account: boolean; joined_at: string | null; last_sign_in_at: string | null; year: number | null; college: string | null }; attempts: Attempt[]; now: number };

async function token() {
    const { data } = await (await getSb()).auth.getSession();
    return data.session?.access_token || '';
}

async function api<T>(q = ''): Promise<T> {
    const tok = await token();
    const r = await fetch('/api/students' + q, { headers: tok ? { Authorization: 'Bearer ' + tok } : {}, cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e: any = new Error(j.error || String(r.status)); e.status = r.status; throw e; }
    return j as T;
}

const fmt = (iso: string | null, lang: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(+d) || d.getUTCFullYear() < 2000) return '—';
    return d.toLocaleString(lang === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

const certKind = (k: string, t: (key: any, v?: any) => string) =>
    k === 'excellence' ? t('stCertExcellence') : k === 'appreciation' ? t('stCertAppreciation') : k;

function CertCell({ certs }: { certs?: Cert[] }) {
    const { t, lang } = useI18n();
    const list = certs || [];
    if (!list.length) return <span className="mk-stu-none">—</span>;
    const c = list[0];
    return <span className="mk-stu-cert">
        <b>{certKind(c.kind, t)}</b>
        <small>{c.score !== null ? c.score + ' · ' : ''}{fmt(c.issued_at, lang)}</small>
        {!c.visible && <span className="mk-stu-chip is-hidden">{t('stCertHidden')}</span>}
    </span>;
}

/* ------------------------------------------------------------------ list --- */

export function StudentsAdmin({ c }: { c: C }) {
    const { t, lang } = useI18n();
    const [data, setData] = useState<ListData | null>(null);
    const [err, setErr] = useState('');
    const [q, setQ] = useState('');

    const load = useCallback(() => {
        setErr('');
        api<ListData>().then(setData).catch((e) => setErr(e.status === 403 ? t('stForbidden') : t('stLoadFail')));
    }, [t]);

    useEffect(() => { if (c.ready && c.owner) load(); }, [c.ready, c.owner, load]);

    if (!c.ready) return <p className="mk-empty">{t('loading')}</p>;
    if (!c.email) return <section className="mk-auth"><h1>{t('stSignIn')}</h1><Link className="mk-btn mk-btn-note" to="/account?next=/owner/students">{t('signIn')}</Link></section>;
    if (!c.owner) return <section className="mk-auth"><h1>{t('ownerOnlyTitle')}</h1><p className="mk-auth-s">{t('ownerOnlySub', { email: c.email })}</p></section>;

    const needle = q.trim().toLowerCase();
    const hit = (s: Row) => !needle || s.name.toLowerCase().includes(needle) || s.email.toLowerCase().includes(needle);
    const rows = (data?.students || []).filter(hit);
    const orphans = (data?.orphans || []).filter(hit);

    const row = (s: Row) => <div className="mk-stu-row" role="row" key={s.id}>
        <span className="mk-stu-who" role="cell">
            <b>{s.name}</b>
            <small dir="ltr">{s.email}</small>
            {s.year ? <span className="mk-stu-chip is-year">{t('stYearN', { y: String(s.year) })}</span> : null}
        </span>
        <span className="mk-stu-cell" role="cell"><small className="mk-stu-lbl">{t('stJoined')}</small>{fmt(s.joined_at, lang)}</span>
        <span className="mk-stu-cell" role="cell"><small className="mk-stu-lbl">{t('stLastActive')}</small>{fmt(s.last_active, lang)}</span>
        <span className="mk-stu-cell" role="cell">
            <small className="mk-stu-lbl">{t('stExam')}</small>
            {s.last_attempt && s.last_attempt.title
                ? <>{s.last_attempt.title}<small className="mk-stu-tiny">{s.last_attempt.status === 'submitted' ? t('stSubmitted') : t('stInProgress')} · {fmt(s.last_attempt.submitted_at || s.last_attempt.started_at, lang)}</small></>
                : <span className="mk-stu-none">{t('stNoAttempts')}</span>}
        </span>
        <span className="mk-stu-cell" role="cell">
            <small className="mk-stu-lbl">{t('stScore')}</small>
            {s.last_attempt && s.last_attempt.score !== null && s.last_attempt.max
                ? <span className="mk-stu-score" dir="ltr">{s.last_attempt.score}<small>/{s.last_attempt.max}</small></span>
                : <span className="mk-stu-none">—</span>}
        </span>
        <span className="mk-stu-cell" role="cell"><small className="mk-stu-lbl">{t('stCert')}</small><CertCell certs={s.certificates} /></span>
        <span className="mk-stu-go" role="cell">
            <Link className="mk-btn mk-btn-note" to={`/owner/student/${encodeURIComponent(s.id)}`}>{t('stOpenPage')}</Link>
        </span>
    </div>;

    return <section className="mk-stu">
        <header className="mk-stu-head">
            <div>
                <h1>{t('stTitle')}</h1>
                <p className="mk-exam-sub">{t('stSub')}</p>
            </div>
            <p className="mk-stu-counts">
                {data ? t('stCount', { n: data.total }) : err ? '' : t('loading')}
                {data && data.orphans.length ? <> · {t('stOrphans', { n: data.orphans.length })}</> : null}
            </p>
        </header>

        <div className="mk-stu-tools">
            <input className="mk-stu-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('stSearch')} aria-label={t('stSearch')} />
            <Link className="mk-pill mk-pill-ghost" to="/owner">{t('stBackDash')}</Link>
        </div>

        {err && <p className="mk-empty" role="alert">{err} <button type="button" className="mk-linkbtn" onClick={load}>{t('stRetry')}</button></p>}
        {!data && !err && <p className="mk-empty">{t('loading')}</p>}

        {data && <div className="mk-stu-table" role="table" aria-label={t('stTitle')}>
            <div className="mk-stu-row is-head" role="row">
                <span role="columnheader">{t('stName')}</span>
                <span role="columnheader">{t('stJoined')}</span>
                <span role="columnheader">{t('stLastActive')}</span>
                <span role="columnheader">{t('stExam')}</span>
                <span role="columnheader">{t('stScore')}</span>
                <span role="columnheader">{t('stCert')}</span>
                <span aria-hidden="true" />
            </div>
            {rows.length === 0 && <p className="mk-empty">{needle ? t('stNoMatch') : t('stNoAccounts')}</p>}
            {rows.map(row)}
        </div>}

        {data && (data.loose || []).length > 0 && <>
            <h2 className="mk-stu-h2">{t('stLooseTitle')}</h2>
            <p className="mk-exam-sub">{t('stLooseSub')}</p>
            <div className="mk-stu-table" role="table" aria-label={t('stLooseTitle')}>
                {(data.loose || []).filter(x => hit({ name: x.name, email: x.email } as Row)).map(x => <div className="mk-stu-row" role="row" key={x.email}>
                    <span className="mk-stu-who" role="cell">
                        <b>{x.name}</b>
                        <small dir="ltr">{x.email}</small>
                        <span className="mk-stu-chip is-guest">{t('stAccountNo')}</span>
                    </span>
                    <span className="mk-stu-cell" role="cell"><small className="mk-stu-lbl">{t('stJoined')}</small>—</span>
                    <span className="mk-stu-cell" role="cell"><small className="mk-stu-lbl">{t('stLastActive')}</small>—</span>
                    <span className="mk-stu-cell" role="cell"><small className="mk-stu-lbl">{t('stExam')}</small>{x.certificates[0] ? x.certificates[0].exam_title : '—'}</span>
                    <span className="mk-stu-cell" role="cell"><small className="mk-stu-lbl">{t('stScore')}</small>{x.certificates[0] && x.certificates[0].score !== null ? <span className="mk-stu-score" dir="ltr">{x.certificates[0].score}</span> : '—'}</span>
                    <span className="mk-stu-cell" role="cell"><small className="mk-stu-lbl">{t('stCert')}</small><CertCell certs={x.certificates} /></span>
                    <span className="mk-stu-go" role="cell"><span className="mk-stu-none">{t('stNoPage')}</span></span>
                </div>)}
            </div>
        </>}

        {data && orphans.length > 0 && <>
            <h2 className="mk-stu-h2">{t('stOrphansTitle')}</h2>
            <p className="mk-exam-sub">{t('stOrphansSub')}</p>
            <div className="mk-stu-table" role="table" aria-label={t('stOrphansTitle')}>{orphans.map(row)}</div>
        </>}
    </section>;
}

/* ------------------------------------------------------------ one student --- */

export function StudentPage({ c }: { c: C }) {
    const { t, lang } = useI18n();
    const { id = '' } = useParams();
    const [data, setData] = useState<OneData | null>(null);
    const [err, setErr] = useState('');

    const load = useCallback(() => {
        setErr(''); setData(null);
        api<OneData>('?user=' + encodeURIComponent(id))
            .then(setData)
            .catch((e) => setErr(e.status === 403 ? t('stForbidden') : e.status === 404 ? t('stNotFound') : t('stLoadFail')));
    }, [id, t]);

    useEffect(() => { if (c.ready && c.owner && id) load(); }, [c.ready, c.owner, id, load]);

    if (!c.ready) return <p className="mk-empty">{t('loading')}</p>;
    if (!c.email) return <section className="mk-auth"><h1>{t('stSignIn')}</h1><Link className="mk-btn mk-btn-note" to="/account?next=/owner/students">{t('signIn')}</Link></section>;
    if (!c.owner) return <section className="mk-auth"><h1>{t('ownerOnlyTitle')}</h1><p className="mk-auth-s">{t('ownerOnlySub', { email: c.email })}</p></section>;

    const submitted = (data?.attempts || []).filter(a => a.status === 'submitted');
    const active = (data?.attempts || []).filter(a => a.status === 'active');
    const avg = submitted.filter(a => a.score !== null && a.max).length
        ? Math.round(submitted.filter(a => a.score !== null && a.max).reduce((s, a) => s + (Number(a.score) / Number(a.max)), 0) / submitted.filter(a => a.score !== null && a.max).length * 100)
        : null;

    return <section className="mk-me mk-stu-one">
        <p className="mk-stu-back"><Link to="/owner/students"><span className="mk-arw" />{t('stBackList')}</Link></p>
        {err && <p className="mk-empty" role="alert">{err} <button type="button" className="mk-linkbtn" onClick={load}>{t('stRetry')}</button></p>}
        {!data && !err && <p className="mk-empty">{t('loading')}</p>}
        {data && <>
            <div className="mk-me-head">
                <span className="mk-me-av" aria-hidden="true">{(data.student.name || data.student.email).trim().charAt(0).toUpperCase()}</span>
                <div>
                    <p className="mk-kick">{t('stOwnerView')}</p>
                    <h1>{data.student.name}</h1>
                    <p className="mk-exam-sub">
                        {data.student.year ? t('stYearN', { y: String(data.student.year) }) : t('stNoYear')}
                        {data.student.college ? ' · ' + data.student.college : ''}
                        {' · '}<span dir="ltr">{data.student.email}</span>
                    </p>
                </div>
                <span className={`mk-stu-chip ${data.student.is_account ? 'is-account' : 'is-guest'}`}>{data.student.is_account ? t('stAccountYes') : t('stAccountNo')}</span>
            </div>
            <dl className="mk-stu-facts">
                <div><dt>{t('stJoined')}</dt><dd>{fmt(data.student.joined_at, lang)}</dd></div>
                <div><dt>{t('stLastSignIn')}</dt><dd>{fmt(data.student.last_sign_in_at, lang)}</dd></div>
                <div><dt>{t('stAttempts')}</dt><dd>{data.attempts.length}</dd></div>
            </dl>
            <div className="mk-exam-stats">
                <div><b>{submitted.length}</b><span>{t('stTakenN')}</span></div>
                <div><b dir="ltr">{avg === null ? '—' : avg + '%'}</b><span>{t('stAvgN')}</span></div>
            </div>
            <h2 className="mk-me-h">{t('stMyResults')}</h2>
            {submitted.length ? <div className="mk-me-results">
                {submitted.map(a => <MyResultRow key={a.id} r={{ slug: a.slug || '', title: a.title || '', year: a.year, status: a.status, score: a.score, max: a.max, end_reason: a.end_reason, submitted_at: a.submitted_at || a.started_at, review: a.review }} />)}
            </div> : <p className="mk-empty mk-me-empty">{t('stNoResults')}</p>}
            {active.length > 0 && <>
                <h2 className="mk-me-h">{t('stRunning')}</h2>
                <div className="mk-stu-active">
                    {active.map(a => <div key={a.id} className="mk-stu-active-row">
                        <span><b>{a.title}</b><small>{t('stStartedAt', { t: fmt(a.started_at, lang) })}</small></span>
                        <span className="mk-stu-chip is-live">{t('stInProgress')}</span>
                    </div>)}
                </div>
            </>}
            <h2 className="mk-me-h">{t('stCerts')}</h2>
            {data.certificates.length ? <div className="mk-stu-certs">
                {data.certificates.map(c => <div className="mk-stu-cert-row" key={c.exam_slug + ':' + (c.issued_at || '')}>
                    <span className="mk-stu-cert-main">
                        <b>{certKind(c.kind, t)}</b>
                        <small>{c.exam_title}</small>
                    </span>
                    <span className="mk-stu-cert-facts">
                        <span><small>{t('stCertIssued')}</small>{fmt(c.issued_at, lang)}</span>
                        <span><small>{t('stCertScoreLbl')}</small><span dir="ltr">{c.score === null ? '—' : c.score}</span></span>
                        <span><small>{t('stCertFile')}</small><span dir="ltr">{c.file_name || '—'}</span></span>
                        <span><small>{t('stCertVisibleLbl')}</small>{c.visible ? t('stCertVisibleYes') : t('stCertHidden')}</span>
                    </span>
                </div>)}
            </div> : <p className="mk-empty mk-me-empty">{t('stCertNone')}</p>}
            <p className="mk-exam-sub mk-stu-note">{t('stCertNotSent')}</p>
            <p className="mk-exam-sub mk-stu-note">{t('stReadOnly')}</p>
        </>}
    </section>;
}
