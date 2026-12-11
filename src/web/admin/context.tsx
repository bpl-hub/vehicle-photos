import { createContext, useContext } from 'react';
import type { Role } from '../../shared/types';
import type { ExportStatus } from '../../shared/exports';

export interface Me {
  user: { id: string; username: string; displayName: string; role: Role; mustChangePassword: boolean };
  permissions: string[];
  manageableRoles: Role[];
  demo: boolean;
  settings: { defaultLanguage: string; unknownPlateLabel: string };
  /** What this member may export today (null = no export right). */
  export: ExportStatus | null;
  today: string;
  /** Quota / Drive / OCR warnings (admins with storage.view). */
  alerts?: import('./Alerts').ActiveAlert[];
  /** UI hint only. Every action is authorised again on the server. */
  can: (perm: string) => boolean;
}

export const MeContext = createContext<Me | null>(null);

export function useMe(): Me {
  const me = useContext(MeContext);
  if (!me) throw new Error('MeContext missing');
  return me;
}

/** Today's team numbers for the history banner + the sidebar's OCR dot (theme H). Fetched at most once a minute. */
export interface TodayState {
  summary: import('../../shared/types').TodaySummary | null;
  /** force = a press of "อัปเดต" (skips the 60-second cache). */
  refresh: (force?: boolean) => Promise<void>;
}
export const TodayContext = createContext<TodayState>({ summary: null, refresh: async () => undefined });
export function useToday(): TodayState {
  return useContext(TodayContext);
}
