// ============================================================
// ObsidianBrain — Shared Types
// ============================================================

/** Open Brain thought as stored in Supabase */
export interface Thought {
  id: string;
  content: string;
  type: ThoughtType;
  status: ThoughtStatus;
  topics: string[];
  people: string[];
  action_items: string[];
  version: number;
  created_at: string;
  updated_at: string;
  validated_at: string | null;
}

export type ThoughtType = 'observation' | 'task' | 'idea' | 'reference' | 'person_note';
export type ThoughtStatus = 'active' | 'deprecated' | 'superseded';

/** Frontmatter for a thought markdown file in the vault */
export interface ThoughtFrontmatter {
  id: string;
  type: ThoughtType;
  status: ThoughtStatus;
  topics: string[];
  people: string[];
  action_items: string[];
  version: number;
  created: string;
  updated: string;
  validated: string | null;
  tags: string[];
}

/** Frontmatter for a document note in the vault */
export interface DocumentFrontmatter {
  source: 'document';
  source_path: string;
  source_format: string;
  ob_synced: string;
  tags: string[];
}

/** A parsed vault file (thought or document) */
export interface VaultFile {
  filePath: string;
  frontmatter: ThoughtFrontmatter | DocumentFrontmatter;
  body: string;
  rawContent: string;
}

/** Sync state entry for a single thought */
export interface SyncStateEntry {
  localFile: string;
  localHash: string;
  remoteHash: string;
  remoteUpdatedAt: string;
  lastSyncedAt: string;
}

/** Sync state entry for a document */
export interface DocumentSyncEntry {
  localFile: string;
  sourceHash: string;
  lastSyncedAt: string;
}

/** Complete sync state file */
export interface SyncState {
  version: number;
  lastFullSync: string;
  thoughts: Record<string, SyncStateEntry>;
  documents: Record<string, DocumentSyncEntry>;
}

/** Sync mode */
export type SyncMode = 'pull' | 'push' | 'sync' | 'mirror';

/** Conflict resolution strategy */
export type ConflictStrategy = 'ask' | 'prefer-local' | 'prefer-remote' | 'skip';

/** Application config */
export interface Config {
  supabase: {
    url: string;
    service_key: string;
  };
  edge_functions: {
    ingest_url: string;
  };
  vault: {
    path: string;
  };
  documents: {
    source_path: string;
  };
  sync: {
    mode: SyncMode;
    conflict_strategy: ConflictStrategy;
    batch_size: number;
    dry_run: boolean;
  };
}

/** Change detected during sync */
export interface SyncChange {
  thoughtId: string;
  type: 'new' | 'updated' | 'deleted' | 'conflict';
  direction: 'local' | 'remote' | 'both';
  localFile?: string;
  thought?: Thought;
}

/** Result of a sync operation */
export interface SyncResult {
  pulled: number;
  pushed: number;
  conflicts: number;
  skipped: number;
  errors: string[];
}
