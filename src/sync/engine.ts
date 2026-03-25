import { join, relative } from 'path';
import chalk from 'chalk';
import type { Config, SyncResult, SyncState, Thought, SyncMode } from '../types.js';
import { getSupabaseClient } from '../supabase/client.js';
import { fetchAllThoughts, upsertThought, deprecateThought, ingestViaEdgeFunction } from '../supabase/thoughts.js';
import { readSyncState, writeSyncState } from './state.js';
import { hashContent } from './hasher.js';
import { thoughtToMarkdown, getThoughtPath } from '../transforms/thought-to-md.js';
import { readAllThoughtFiles } from '../vault/reader.js';
import { writeVaultFile } from '../vault/writer.js';
import { mdToThoughtPayload, extractThoughtContent } from '../transforms/md-to-thought.js';
import { resolveConflict } from './conflict.js';
import type { ThoughtFrontmatter } from '../types.js';

const SYNC_STATE_FILE = '_sync/.sync-state.json';

export async function runSync(config: Config, modeOverride?: SyncMode, dryRun?: boolean): Promise<SyncResult> {
  const mode = modeOverride ?? config.sync.mode;
  const isDry = dryRun ?? config.sync.dry_run;
  const vaultPath = config.vault.path;
  const statePath = join(vaultPath, SYNC_STATE_FILE);
  const state = readSyncState(statePath);
  const result: SyncResult = { pulled: 0, pushed: 0, conflicts: 0, skipped: 0, errors: [] };

  console.log(chalk.blue(`Sync mode: ${mode}${isDry ? ' (dry run)' : ''}`));

  // ---- PULL SIDE ----
  if (mode === 'pull' || mode === 'sync' || mode === 'mirror') {
    console.log(chalk.dim('Fetching thoughts from Supabase...'));
    const client = getSupabaseClient(config);
    let thoughts: Thought[];
    try {
      thoughts = await fetchAllThoughts(client, config.sync.batch_size);
    } catch (err) {
      result.errors.push(`Pull fetch failed: ${err}`);
      console.log(chalk.red(`Pull fetch failed: ${err}`));
      return result;
    }
    console.log(chalk.dim(`Fetched ${thoughts.length} thoughts`));

    const remoteIds = new Set<string>();

    for (const thought of thoughts) {
      remoteIds.add(thought.id);
      const remoteHash = hashContent(thought.content);
      const existing = state.thoughts[thought.id];
      const targetPath = existing?.localFile ?? getThoughtPath(thought);

      if (!existing) {
        // New thought from remote
        console.log(chalk.green(`  + ${targetPath}`));
        if (!isDry) {
          writeVaultFile(vaultPath, targetPath, thoughtToMarkdown(thought));
          state.thoughts[thought.id] = {
            localFile: targetPath,
            localHash: remoteHash,
            remoteHash,
            remoteUpdatedAt: thought.updated_at,
            lastSyncedAt: new Date().toISOString(),
          };
        }
        result.pulled++;
      } else if (remoteHash !== existing.remoteHash) {
        // Remote changed — check if local also changed (conflict)
        if (mode === 'sync' || mode === 'mirror') {
          const localFiles = readAllThoughtFiles(vaultPath);
          const localFile = localFiles.find(f => {
            const fm = f.frontmatter as ThoughtFrontmatter;
            return fm.id === thought.id;
          });
          if (localFile) {
            const localBody = extractThoughtContent(localFile.body);
            const currentLocalHash = hashContent(localBody);
            if (currentLocalHash !== existing.localHash) {
              // CONFLICT: both sides changed
              const resolution = await resolveConflict(
                { thoughtId: thought.id, localContent: localBody, remoteContent: thought.content, localFile: existing.localFile },
                config.sync.conflict_strategy
              );
              if (resolution === 'use-remote') {
                console.log(chalk.yellow(`  ~ ${targetPath} (conflict → remote wins)`));
                if (!isDry) {
                  writeVaultFile(vaultPath, targetPath, thoughtToMarkdown(thought));
                  state.thoughts[thought.id].localHash = remoteHash;
                  state.thoughts[thought.id].remoteHash = remoteHash;
                  state.thoughts[thought.id].remoteUpdatedAt = thought.updated_at;
                  state.thoughts[thought.id].lastSyncedAt = new Date().toISOString();
                }
                result.pulled++;
              } else if (resolution === 'use-local') {
                // Will be handled in push side
                result.conflicts++;
              } else {
                console.log(chalk.dim(`  - ${targetPath} (conflict skipped)`));
                result.skipped++;
              }
              result.conflicts++;
              continue;
            }
          }
        }
        // No conflict, just pull
        console.log(chalk.cyan(`  ~ ${targetPath}`));
        if (!isDry) {
          writeVaultFile(vaultPath, targetPath, thoughtToMarkdown(thought));
          state.thoughts[thought.id].localHash = remoteHash;
          state.thoughts[thought.id].remoteHash = remoteHash;
          state.thoughts[thought.id].remoteUpdatedAt = thought.updated_at;
          state.thoughts[thought.id].lastSyncedAt = new Date().toISOString();
        }
        result.pulled++;
      }
      // else: no change, skip
    }

    // Handle deletions on pull (deprecated remote → archive local)
    for (const [id, entry] of Object.entries(state.thoughts)) {
      if (!remoteIds.has(id)) {
        console.log(chalk.dim(`  ? ${entry.localFile} (thought removed from remote)`));
        // Don't delete the local file, just note it
      }
    }
  }

  // ---- PUSH SIDE ----
  if (mode === 'push' || mode === 'sync' || mode === 'mirror') {
    console.log(chalk.dim('Scanning vault for local changes...'));
    const localFiles = readAllThoughtFiles(vaultPath);
    const localIds = new Set<string>();

    for (const file of localFiles) {
      const fm = file.frontmatter as ThoughtFrontmatter;
      const localBody = extractThoughtContent(file.body);
      const localHash = hashContent(localBody);
      const relPath = relative(vaultPath, file.filePath);

      if (fm.id) {
        localIds.add(fm.id);
        const existing = state.thoughts[fm.id];
        if (existing && localHash !== existing.localHash) {
          // Local content changed — push to Supabase
          console.log(chalk.magenta(`  ^ ${relPath} (pushing update)`));
          if (!isDry) {
            try {
              const payload = mdToThoughtPayload(file);
              const client = getSupabaseClient(config);
              await upsertThought(client, { id: fm.id, content: payload.content });
              const newRemoteHash = hashContent(payload.content);
              state.thoughts[fm.id].localHash = localHash;
              state.thoughts[fm.id].remoteHash = newRemoteHash;
              state.thoughts[fm.id].lastSyncedAt = new Date().toISOString();
            } catch (err) {
              result.errors.push(`Push update ${fm.id}: ${err}`);
              console.log(chalk.red(`  ! Push failed for ${fm.id}: ${err}`));
            }
          }
          result.pushed++;
        }
      } else {
        // New note (no id) — ingest via Edge Function
        console.log(chalk.green(`  ^ ${relPath} (new thought → Edge Function)`));
        if (!isDry) {
          try {
            const payload = mdToThoughtPayload(file);
            const { id: newId } = await ingestViaEdgeFunction(config, payload.content);

            // Write the ID back into the frontmatter
            const updatedContent = file.rawContent.replace(
              /^---\n/,
              `---\nid: "${newId}"\n`
            );
            writeVaultFile(vaultPath, relPath, updatedContent);

            state.thoughts[newId] = {
              localFile: relPath,
              localHash: localHash,
              remoteHash: localHash,
              remoteUpdatedAt: new Date().toISOString(),
              lastSyncedAt: new Date().toISOString(),
            };
          } catch (err) {
            result.errors.push(`Ingest new thought: ${err}`);
            console.log(chalk.red(`  ! Ingest failed: ${err}`));
          }
        }
        result.pushed++;
      }
    }

    // Handle deletions (local file removed → deprecate in Supabase)
    // ONLY in full 'sync' mode, NOT in 'mirror' mode
    if (mode === 'sync') {
      for (const [id, entry] of Object.entries(state.thoughts)) {
        if (!localIds.has(id)) {
          console.log(chalk.red(`  x ${entry.localFile} (deleted locally → deprecating)`));
          if (!isDry) {
            try {
              const client = getSupabaseClient(config);
              await deprecateThought(client, id);
              delete state.thoughts[id];
            } catch (err) {
              result.errors.push(`Deprecate ${id}: ${err}`);
            }
          }
          result.pushed++;
        }
      }
    }
    // In mirror mode: if local file is missing, do nothing (it'll be re-created on next pull)
  }

  // Save state
  if (!isDry) {
    state.lastFullSync = new Date().toISOString();
    writeSyncState(statePath, state);
  }

  // Summary
  console.log('');
  console.log(chalk.bold('Sync complete:'));
  console.log(`  Pulled: ${result.pulled}`);
  console.log(`  Pushed: ${result.pushed}`);
  console.log(`  Conflicts: ${result.conflicts}`);
  console.log(`  Skipped: ${result.skipped}`);
  if (result.errors.length > 0) {
    console.log(chalk.red(`  Errors: ${result.errors.length}`));
    for (const e of result.errors) console.log(chalk.red(`    - ${e}`));
  }

  return result;
}

export async function showStatus(config: Config): Promise<void> {
  const statePath = join(config.vault.path, SYNC_STATE_FILE);
  const state = readSyncState(statePath);
  const thoughtCount = Object.keys(state.thoughts).length;
  const docCount = Object.keys(state.documents).length;

  console.log(chalk.bold('ObsidianBrain Status'));
  console.log(`  Vault: ${config.vault.path}`);
  console.log(`  Mode: ${config.sync.mode}`);
  console.log(`  Last sync: ${state.lastFullSync || 'never'}`);
  console.log(`  Synced thoughts: ${thoughtCount}`);
  console.log(`  Synced documents: ${docCount}`);
}
