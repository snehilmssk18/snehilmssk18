'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { useDossier } from '@/lib/archiveState';

/* ============================================================================
   DOSSIER HOST

   Keeps the dossier out of the page's first load. Nothing of it downloads
   until a visitor points at (or focuses) a project, which starts the import,
   so by the click it is already there. Once opened it stays mounted: it
   renders nothing while closed and plays its own exit.
   ========================================================================= */

const load = () => import('./Dossier');

export function preloadDossier() {
  void load();
}

const Dossier = dynamic(() => load().then((m) => m.Dossier), { ssr: false });

export function DossierHost() {
  const openId = useDossier();
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (openId) setArmed(true);
  }, [openId]);

  return armed ? <Dossier /> : null;
}
