import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { dirname } from 'path';
import type { SyncState } from '../types.js';

const EMPTY_STATE: SyncState = {
  version: 1,
  lastFullSync: '',
  thoughts: {},
  documents: {},
};

export function readSyncState(statePath: string): SyncState {
  if (!existsSync(statePath)) return { ...EMPTY_STATE };
  const raw = readFileSync(statePath, 'utf-8');
  return JSON.parse(raw) as SyncState;
}

export function writeSyncState(statePath: string, state: SyncState): void {
  const dir = dirname(statePath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(statePath, JSON.stringify(state, null, 2), 'utf-8');
}
