import { useCallback, useEffect, useState } from 'react';

export const getSb = () => import('./sb').then(m => m.sb);
/* Most visitors never sign in. The account code (60 KB) is only fetched when this device holds a
   session, or when Google has just sent the visitor back with one. */
export const maySignedIn = () => {
  try {
    if (/[?#&](code|access_token|error|error_description)=/.test(location.search + location.hash)) return true;
    for (let i = 0; i < localStorage.length; i++) if (/^sb-.+-auth-token/.test(localStorage.key(i) || '')) return true;
    return false;
  } catch { return true; }
};
/* The public exam list. The notice, the year page and the exams page ask for it at the same moment:
   they share one request. */
let exams: { at: number; p: Promise<any> } | null = null;
export const examList = (): Promise<any> => {
  if (!exams || Date.now() - exams.at > 15_000) {
    const p = fetch('/api/exam', { cache: 'no-store' }).then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
    exams = { at: Date.now(), p }; p.catch(() => { exams = null; });
  }
  return exams.p;
};

export type Mod = { id: string; year: number; slug: string; name: string; position: number };
export type Subject = { id: string; year: number; module: string; name: string; position: number; created_at: string };
/* What an update is, not just that it exists. */
export type UpdateKind = 'questions' | 'correction' | 'removed' | 'new';
/* One corrected question: the question, what it now says, and why it changed. */
export type UpdateItem = { q?: string; t?: string; r?: string };
export type Addition = { subject_id?: string | null; id: string; year: number; module: string; title: string; kind?: UpdateKind | null; reason?: string | null; items?: UpdateItem[] | null; color: string | null; importance: number; body_html: string; file_path: string | null; file_name: string | null; file_size: number | null; position: number; created_at: string; updated_at: string };
/* Rows written before the kinds migration have no kind: they were extra material. */
export const kindOf = (a: Addition): UpdateKind => (a.kind ?? 'new');
export const itemsOf = (a: Addition): UpdateItem[] => (Array.isArray(a.items) ? a.items.filter(x => x && (x.q || x.t || x.r)) : []);
export const COLORS = ['#0a8f98', '#3b6fd8', '#7a4fd1', '#d6456b', '#e4572e', '#d99a14', '#2f9e63'];
export const IMPORTANCE = ['', 'Important', 'More important', 'Very important'];
export type FileRow = { id: string; year: number; module: string; kind: 'note' | 'addition'; title: string; path: string; size: number | null; created_at: string };

export function useSession() {
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [owner, setOwner] = useState(false);
  useEffect(() => {
    const apply = async (e: string | null) => {
      setEmail(e);
      if (e) { const sb = await getSb(); const { data } = await sb.from('owners').select('email').limit(1); setOwner(!!data?.length); } else setOwner(false);
      setReady(true);
    };
    let unsub = () => {}; let gone = false, begun = false;
    const begin = () => { if (begun) return; begun = true; getSb().then(sb => {
      if (gone) return;
      sb.auth.getSession().then(({ data }) => apply(data.session?.user.email ?? null));
      const { data: sub } = sb.auth.onAuthStateChange((_e, s) => { apply(s?.user.email ?? null); });
      unsub = () => sub.subscription.unsubscribe();
    }); };
    // signing in happens on Google's page, or in another tab: both leave the session in storage
    const other = (e: StorageEvent) => { if (e.key?.startsWith('sb-')) begin(); };
    if (maySignedIn()) begin(); else setReady(true);
    addEventListener('storage', other);
    return () => { gone = true; unsub(); removeEventListener('storage', other); };
  }, []);
  return { email, ready, owner };
}

/* Until the direct public reads are closed, a failed endpoint can still fall back to them.
   Flip VITE_ALLOW_DIRECT_READS to false in the same change that revokes them. */
const ALLOW_DIRECT = String(import.meta.env.VITE_ALLOW_DIRECT_READS ?? 'true') !== 'false';

/* The public catalogue as this device last saw it: a returning visitor reads it at once while the
   fresh copy is on its way. `loading` stays true until that copy arrives. */
const CAT_KEY = 'medkey-cat.v1';
const lastCat = (): { modules?: Mod[]; files?: FileRow[]; subjects?: Subject[] } => { try { return JSON.parse(localStorage.getItem(CAT_KEY) || '{}') || {}; } catch { return {}; } };

export function useCatalog(key: string | null) {
  const [seen] = useState(lastCat);
  const [mods, setMods] = useState<Mod[]>(seen.modules ?? []);
  const [files, setFiles] = useState<FileRow[]>(seen.files ?? []);
  const [adds, setAdds] = useState<Addition[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>(seen.subjects ?? []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    (async () => {
      const take = (m: unknown, f: unknown, a: unknown, sj: unknown) => {
        if (!live) return;
        setMods((m ?? []) as Mod[]); setFiles((f ?? []) as FileRow[]); setAdds((a ?? []) as Addition[]); setSubjects((sj ?? []) as Subject[]);
        setError(false); setLoading(false);
        try { localStorage.setItem(CAT_KEY, JSON.stringify({ modules: m ?? [], files: f ?? [], subjects: sj ?? [] })); } catch {}
      };
      // index.html already started this request; take it when we have no module key.
      const pre = (window as unknown as { __mkPre?: Promise<any> | null }).__mkPre;
      if (!key && pre) {
        (window as unknown as { __mkPre?: Promise<any> | null }).__mkPre = null;
        const j = await pre;
        if (j && j.modules) { take(j.modules, j.files, j.additions, j.subjects); return; }
      }
      // Content reads go through our own endpoint: signed session, per-IP limits.
      // A manual reload carries a token so it never comes back from the short cache.
      const url = '/api/content' + (key ? '?key=' + encodeURIComponent(key) : '') + (tick ? (key ? '&' : '?') + 'r=' + tick : '');
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const r = await fetch(url, { credentials: 'same-origin' });
          if (r.ok) { const j = await r.json(); take(j.modules, j.files, j.additions, j.subjects); return; }
        } catch {}
        if (attempt === 0) await new Promise(res => setTimeout(res, 400));
      }
      if (!ALLOW_DIRECT) { if (live) { setError(true); setLoading(false); } return; }
      const sb = await getSb();
      const [m, f, a, sj] = await Promise.all([
        sb.from('modules').select('*').order('year').order('position'),
        sb.from('files').select('*').eq('kind', 'note').order('created_at', { ascending: false }),
        key ? sb.from('additions').select('*').order('position').order('created_at', { ascending: false }) : Promise.resolve({ data: [] as Addition[] }),
        // before the subjects migration is applied this errors; treat that as no subjects
        sb.from('subjects').select('*').order('position').order('created_at'),
      ]);
      if (!live) return;
      if (m.error || f.error) { setError(true); setLoading(false); return; }
      take(m.data, f.data, a.data, sj.error ? [] : sj.data);
    })();
    return () => { live = false; };
  }, [key, tick]);
  const reload = useCallback(() => setTick(t => t + 1), []);
  return { mods, files, adds, subjects, loading, error, reload };
}

export const publicUrl = (path: string) => `${String(import.meta.env.VITE_SUPABASE_URL).replace(/\/+$/, '')}/storage/v1/object/public/notes/${encodeURI(path)}`;
async function fileUrl(path: string) {
  try {
    const r = await fetch('/api/content?file=' + encodeURIComponent(path), { credentials: 'same-origin' });
    if (r.ok) { const j = await r.json(); if (j.url) return j.url as string; }
  } catch {}
  const sb = await getSb();
  const { data } = await sb.storage.from('additions').createSignedUrl(path, 300);
  return data?.signedUrl ?? null;
}
export async function openAddition(path: string) {
  const w = window.open('', '_blank');
  const url = await fileUrl(path);
  if (!url) { w?.close(); alert('Could not open this file. Please try again.'); return; }
  if (w) w.location.href = url; else window.location.href = url;
}
export const fmtSize = (n: number | null) => !n ? '' : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
export const fmtDate = (s: string) => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export async function openAttachment(path: string) {
  const w = window.open('', '_blank');
  const url = await fileUrl(path);
  if (!url) { w?.close(); alert('Could not open this file. Please try again.'); return; }
  if (w) w.location.href = url; else window.location.href = url;
}
export const plain = (html: string) => (new DOMParser().parseFromString(html.replace(/<\/(p|h2|h3|li|blockquote|ul|ol)>|<br\s*\/?>|<hr\s*\/?>/gi, ' '), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim();
