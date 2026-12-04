import React, { useEffect, useState } from 'react';
export { Link, Route, Routes } from 'react-router-dom';
export function FileCard({ children }: { children?: React.ReactNode }) { return <>{children}</>; }
export function useLocalState<T>(key: string, def: T): [T, (v: T) => void, { ready: boolean }] {
  const [v, setV] = useState<T>(() => { try { const s = localStorage.getItem(key); return s ? (JSON.parse(s) as T) : def; } catch { return def; } });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} }, [key, v]);
  return [v, setV, { ready: true }];
}
