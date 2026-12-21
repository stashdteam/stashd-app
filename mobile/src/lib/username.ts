import { useEffect, useRef, useState } from 'react';

import { supabase } from './supabase';
import { cleanUsername, usernameFormat } from './validate';

/** Checks a username as you type (format first, then "is it free?" after a short pause). */
export function useUsernameCheck(value: string, current?: string | null) {
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const seq = useRef(0);
  useEffect(() => {
    const u = cleanUsername(value);
    const my = ++seq.current;
    setOk(''); setErr('');
    if (!u || u === current) return;
    const f = usernameFormat(u);
    if (f) return setErr(f);
    const tm = setTimeout(async () => {
      const r = await supabase.rpc('username_available', { u });
      if (my !== seq.current || r.error) return;
      if (r.data) setOk('@' + u + ' is free');
      else setErr('@' + u + (RESERVED.includes(u) ? ' is reserved. Try another.' : ' is taken. Try another.'));
    }, 400);
    return () => clearTimeout(tm);
  }, [value, current]);
  return { err, ok, setErr };
}

/** Username rule: one change every 30 days. Returns the date it can change again, or null. */
export function nextUsernameChange(changedAt?: string | null) {
  if (!changedAt) return null;
  const next = new Date(new Date(changedAt).getTime() + 30 * 864e5);
  return next > new Date() ? next : null;
}

export const fmtDate = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Names nobody can pick (same list as is_reserved_username() in supabase/002_social.sql). */
export const RESERVED = ['admin','administrator','stashd','support','help','root','api','www','settings','login','signin','signup','privacy','terms','about','team','official','null','undefined'];
