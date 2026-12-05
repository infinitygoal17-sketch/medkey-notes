import { useCallback, useEffect, useState } from 'react';

export const getSb = () => import('./sb').then(m => m.sb);

export type Mod = { id: string; year: number; slug: string; name: string; position: number };
export type Subject = { id: string; year: number; module: string; name: string; position: number; created_at: string };
export type Addition = { subject_id?: string | null; id: string; year: number; module: string; title: string; color: string | null; importance: number; body_html: string; file_path: string | null; file_name: string | null; file_size: number | null; position: number; created_at: string; updated_at: string };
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
    let unsub = () => {}; let gone = false;
    getSb().then(sb => {
      if (gone) return;
      sb.auth.getSession().then(({ data }) => apply(data.session?.user.email ?? null));
      const { data: sub } = sb.auth.onAuthStateChange((_e, s) => { apply(s?.user.email ?? null); });
      unsub = () => sub.subscription.unsubscribe();
    });
    return () => { gone = true; unsub(); };
  }, []);
  return { email, ready, owner };
}

export function useCatalog(key: string | null) {
  const [mods, setMods] = useState<Mod[]>([]);
  const [files, setFiles] = useState<FileRow[]>([]);
  const [adds, setAdds] = useState<Addition[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    (async () => {
      // Content reads go through our own endpoint: signed session, per-IP limits.
      try {
        const r = await fetch('/api/content' + (key ? '?key=' + encodeURIComponent(key) : ''), { credentials: 'same-origin' });
        if (r.ok) {
          const j = await r.json();
          if (!live) return;
          setMods((j.modules ?? []) as Mod[]); setFiles((j.files ?? []) as FileRow[]); setAdds((j.additions ?? []) as Addition[]); setSubjects((j.subjects ?? []) as Subject[]); setLoading(false);
          return;
        }
      } catch {}
      const sb = await getSb();
      const [m, f, a, sj] = await Promise.all([
        sb.from('modules').select('*').order('year').order('position'),
        sb.from('files').select('*').eq('kind', 'note').order('created_at', { ascending: false }),
        key ? sb.from('additions').select('*').order('position').order('created_at', { ascending: false }) : Promise.resolve({ data: [] as Addition[] }),
        // before the subjects migration is applied this errors; treat that as no subjects
        sb.from('subjects').select('*').order('position').order('created_at'),
      ]);
      if (!live) return;
      setMods((m.data ?? []) as Mod[]); setFiles((f.data ?? []) as FileRow[]); setAdds((a.data ?? []) as Addition[]); setSubjects(sj.error ? [] : ((sj.data ?? []) as Subject[])); setLoading(false);
    })();
    return () => { live = false; };
  }, [key, tick]);
  const reload = useCallback(() => setTick(t => t + 1), []);
  return { mods, files, adds, subjects, loading, reload };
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
