import { createClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useState } from 'react';

export const sb = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);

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
      if (e) { const { data } = await sb.from('owners').select('email').limit(1); setOwner(!!data?.length); } else setOwner(false);
      setReady(true);
    };
    sb.auth.getSession().then(({ data }) => apply(data.session?.user.email ?? null));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => { apply(s?.user.email ?? null); });
    return () => sub.subscription.unsubscribe();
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

export const publicUrl = (path: string) => sb.storage.from('notes').getPublicUrl(path).data.publicUrl;
export async function openAddition(path: string) {
  const w = window.open('', '_blank');
  const { data, error } = await sb.storage.from('additions').createSignedUrl(path, 3600);
  if (error || !data) { w?.close(); alert('Could not open this file. Please try again.'); return; }
  if (w) w.location.href = data.signedUrl; else window.location.href = data.signedUrl;
}
export const fmtSize = (n: number | null) => !n ? '' : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
export const fmtDate = (s: string) => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export async function openAttachment(path: string) {
  const w = window.open('', '_blank');
  const { data, error } = await sb.storage.from('additions').createSignedUrl(path, 3600);
  if (error || !data) { w?.close(); alert('Could not open this file. Please try again.'); return; }
  if (w) w.location.href = data.signedUrl; else window.location.href = data.signedUrl;
}
export const plain = (html: string) => (new DOMParser().parseFromString(html.replace(/<\/(p|h2|h3|li|blockquote|ul|ol)>|<br\s*\/?>|<hr\s*\/?>/gi, ' '), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim();
