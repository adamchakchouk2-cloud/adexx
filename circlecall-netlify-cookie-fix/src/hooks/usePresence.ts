'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export function usePresence(meId: string, busy: boolean) {
  const sb = useMemo(() => createClient(), []);
  const [state, setState] = useState<Record<string, { busy: boolean }>>({});
  const chRef = useRef<any>(null);
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    const ch = sb.channel('circle-presence', { config: { private: true, presence: { key: meId } } });
    chRef.current = ch;
    ch.on('presence', { event: 'sync' }, () => {
      const s = ch.presenceState() as Record<string, any[]>;
      const next: Record<string, { busy: boolean }> = {};
      for (const [k, metas] of Object.entries(s)) next[k] = { busy: metas.some((m) => m.busy) };
      setState(next);
    }).subscribe(async (st) => {
      if (st === 'SUBSCRIBED') await ch.track({ busy: busyRef.current });
    });
    return () => { chRef.current = null; sb.removeChannel(ch); };
  }, [sb, meId]);

  useEffect(() => { chRef.current?.track({ busy }); }, [busy]);
  return state;
}
