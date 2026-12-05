 'use client';

import { useEffect, useState } from 'react';
import { getSupabase } from './supabase';

export function useSession() {
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    const client = getSupabase();
    let active = true;
    client.auth.getSession().then(({ data, error }) => {
      if (active) setSession(error ? null : data.session);
    });
    const { data } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (active) setSession(nextSession);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return session;
}
