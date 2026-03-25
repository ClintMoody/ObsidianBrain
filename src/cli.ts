#!/usr/bin/env node
import { Command } from 'commander';
import { mkdirSync, existsSync, writeFileSync, copyFileSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { join } from 'path';
import chalk from 'chalk';
import { loadConfig, loadPartialConfig } from './config.js';
import { runSync, showStatus } from './sync/engine.js';
import { regenerateIndexNotes } from './vault/linker.js';
import { generateCanvases } from './vault/canvas.js';
import { scanDocuments } from './documents/scanner.js';
import { convertToMarkdown } from './documents/converter.js';
import { getDocumentVaultPath, documentToMarkdown } from './transforms/document-to-md.js';
import { writeVaultFile } from './vault/writer.js';
import { readSyncState, writeSyncState } from './sync/state.js';
import { hashContent } from './sync/hasher.js';
import type { SyncMode } from './types.js';

const program = new Command();

program
  .name('obsidianbrain')
  .description('Bidirectional sync between Open Brain (Supabase) and Obsidian')
  .version('1.0.0')
  .option('--config <path>', 'Config file path')
  .option('--verbose', 'Verbose output');

// ---- INIT ----
program
  .command('init')
  .description('Create vault directory structure and config')
  .action(() => {
    const config = loadPartialConfig(program.opts().config);
    const vaultPath = config.vault.path;

    console.log(chalk.bold(`Initializing ObsidianBrain vault at ${vaultPath}`));

    const dirs = [
      'Thoughts/Observations',
      'Thoughts/Tasks',
      'Thoughts/Ideas',
      'Thoughts/References',
      'Thoughts/PersonNotes',
      'Topics',
      'People',
      'Documents',
      'Canvas',
      '_sync',
    ];

    for (const dir of dirs) {
      const fullPath = join(vaultPath, dir);
      if (!existsSync(fullPath)) {
        mkdirSync(fullPath, { recursive: true });
        console.log(chalk.green(`  + ${dir}/`));
      } else {
        console.log(chalk.dim(`  . ${dir}/ (exists)`));
      }
    }

    // Create minimal .obsidian config
    const obsidianDir = join(vaultPath, '.obsidian');
    if (!existsSync(obsidianDir)) {
      mkdirSync(obsidianDir, { recursive: true });
      // app.json — basic settings
      writeFileSync(join(obsidianDir, 'app.json'), JSON.stringify({
        showLineNumber: true,
        strictLineBreaks: false,
      }, null, 2));
      // Enable graph and other core plugins
      writeFileSync(join(obsidianDir, 'core-plugins.json'), JSON.stringify([
        'file-explorer', 'global-search', 'switcher', 'graph',
        'backlink', 'canvas', 'outgoing-link', 'tag-pane',
        'page-preview', 'daily-notes', 'templates', 'command-palette',
        'editor-status', 'bookmarks', 'outline', 'word-count',
        'file-recovery', 'properties',
      ], null, 2));
      console.log(chalk.green('  + .obsidian/ (configured)'));
    }

    // Exclude _sync from Obsidian indexing
    const excludePath = join(obsidianDir, 'app.json');
    writeFileSync(excludePath, JSON.stringify({
      showLineNumber: true,
      strictLineBreaks: false,
      userIgnoreFilters: ['_sync/'],
    }, null, 2));

    // Init empty sync state
    const statePath = join(vaultPath, '_sync/.sync-state.json');
    if (!existsSync(statePath)) {
      writeSyncState(statePath, {
        version: 1,
        lastFullSync: '',
        thoughts: {},
        documents: {},
      });
      console.log(chalk.green('  + _sync/.sync-state.json'));
    }

    // Install CSS color snippet
    const snippetsDir = join(obsidianDir, 'snippets');
    if (!existsSync(snippetsDir)) mkdirSync(snippetsDir, { recursive: true });
    const cssSource = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'obsidianbrain-colors.css');
    if (existsSync(cssSource)) {
      copyFileSync(cssSource, join(snippetsDir, 'obsidianbrain-colors.css'));
      console.log(chalk.green('  + .obsidian/snippets/obsidianbrain-colors.css'));
    }

    // Enable CSS snippet
    writeFileSync(join(obsidianDir, 'appearance.json'), JSON.stringify({
      enabledCssSnippets: ['obsidianbrain-colors'],
    }, null, 2));

    // Configure graph view color groups
    writeFileSync(join(obsidianDir, 'graph.json'), JSON.stringify({
      'collapse-filter': true,
      'search': '',
      'showTags': false,
      'showAttachments': false,
      'hideUnresolved': false,
      'showOrphans': true,
      'collapse-color-groups': false,
      'colorGroups': [
        { query: 'path:Thoughts/Observations', color: { a: 1, rgb: 5155038 } },
        { query: 'path:Thoughts/Tasks', color: { a: 1, rgb: 16024671 } },
        { query: 'path:Thoughts/Ideas', color: { a: 1, rgb: 5753881 } },
        { query: 'path:Thoughts/References', color: { a: 1, rgb: 10980346 } },
        { query: 'path:Thoughts/PersonNotes', color: { a: 1, rgb: 16369487 } },
        { query: 'path:Topics', color: { a: 1, rgb: 8490232 } },
        { query: 'path:People', color: { a: 1, rgb: 16487484 } },
        { query: 'path:Documents', color: { a: 1, rgb: 9740216 } },
      ],
      'collapse-display': false,
      'showArrow': true,
      'textFadeMultiplier': 0,
      'nodeSizeMultiplier': 1,
      'lineSizeMultiplier': 1,
      'collapse-forces': true,
      'centerStrength': 0.5,
      'repelStrength': 10,
      'linkStrength': 1,
      'linkDistance': 250,
      'scale': 0.2,
      'close': true,
    }, null, 2));
    console.log(chalk.green('  + .obsidian/graph.json (color groups configured)'));

    // Enable properties core plugin
    writeFileSync(join(obsidianDir, 'core-plugins.json'), JSON.stringify({
      'file-explorer': true, 'global-search': true, 'switcher': true, 'graph': true,
      'backlink': true, 'canvas': true, 'outgoing-link': true, 'tag-pane': true,
      'page-preview': true, 'daily-notes': true, 'templates': true, 'command-palette': true,
      'editor-status': true, 'bookmarks': true, 'outline': true, 'word-count': true,
      'file-recovery': true, 'properties': true,
    }, null, 2));

    console.log(chalk.bold.green('\nVault initialized! Open it in Obsidian to get started.'));
  });

// ---- PULL ----
program
  .command('pull')
  .description('Pull from Supabase into vault')
  .option('--dry-run', 'Show what would change without writing')
  .action(async (opts) => {
    const config = loadConfig(program.opts().config);
    await runSync(config, 'pull', opts.dryRun);
    // Regenerate index notes after pull
    if (!opts.dryRun) {
      console.log(chalk.dim('\nRegenerating index notes...'));
      regenerateIndexNotes(config.vault.path);
    }
  });

// ---- PUSH ----
program
  .command('push')
  .description('Push vault changes to Supabase via Edge Function')
  .option('--dry-run', 'Show what would change without writing')
  .action(async (opts) => {
    const config = loadConfig(program.opts().config);

    // First-push safety check
    const statePath = join(config.vault.path, '_sync/.sync-state.json');
    const state = readSyncState(statePath);
    if (!state.lastFullSync) {
      console.log(chalk.yellow.bold('\n⚠ This is your first push.'));
      console.log(chalk.yellow('Run `obsidianbrain pull --dry-run` first to verify state.'));
      console.log(chalk.yellow('Press Ctrl+C to cancel, or wait 5 seconds to continue...'));
      await new Promise(r => setTimeout(r, 5000));
    }

    await runSync(config, 'push', opts.dryRun);
  });

// ---- SYNC ----
program
  .command('sync')
  .description('Full bidirectional sync (deletions propagate)')
  .option('--dry-run', 'Show what would change without writing')
  .option('--conflict <strategy>', 'Conflict strategy: ask, prefer-local, prefer-remote, skip')
  .action(async (opts) => {
    const config = loadConfig(program.opts().config);
    if (opts.conflict) {
      config.sync.conflict_strategy = opts.conflict;
    }
    await runSync(config, 'sync', opts.dryRun);
    if (!opts.dryRun) {
      console.log(chalk.dim('\nRegenerating index notes...'));
      regenerateIndexNotes(config.vault.path);
    }
  });

// ---- MIRROR ----
program
  .command('mirror')
  .description('Visual-only bidirectional sync (deletions ignored)')
  .option('--dry-run', 'Show what would change without writing')
  .action(async (opts) => {
    const config = loadConfig(program.opts().config);
    await runSync(config, 'mirror', opts.dryRun);
    if (!opts.dryRun) {
      console.log(chalk.dim('\nRegenerating index notes...'));
      regenerateIndexNotes(config.vault.path);
    }
  });

// ---- DOCUMENTS ----
program
  .command('documents')
  .description('Sync AI/DOCUMENTS folder into vault (pull-only)')
  .option('--dry-run', 'Show what would change without writing')
  .action(async (opts) => {
    const config = loadPartialConfig(program.opts().config);
    const vaultPath = config.vault.path;
    const statePath = join(vaultPath, '_sync/.sync-state.json');
    const state = readSyncState(statePath);

    console.log(chalk.blue(`Scanning documents from ${config.documents.source_path}`));
    const docs = scanDocuments(config.documents.source_path);
    console.log(chalk.dim(`Found ${docs.length} documents`));

    let synced = 0;
    let skipped = 0;

    for (const doc of docs) {
      const vaultRelPath = getDocumentVaultPath(doc);
      const existing = state.documents[doc.path];

      // For change detection, hash the source file
      const sourceContent = await convertToMarkdown(doc.path, doc.format);
      const sourceHash = hashContent(sourceContent);

      if (existing && existing.sourceHash === sourceHash) {
        skipped++;
        continue;
      }

      const md = documentToMarkdown(doc, sourceContent);
      console.log(chalk.green(`  + ${vaultRelPath} (${doc.format})`));

      if (!opts.dryRun) {
        writeVaultFile(vaultPath, vaultRelPath, md);
        state.documents[doc.path] = {
          localFile: vaultRelPath,
          sourceHash,
          lastSyncedAt: new Date().toISOString(),
        };
      }
      synced++;
    }

    if (!opts.dryRun) {
      writeSyncState(statePath, state);
    }

    console.log(`\nDocuments: ${synced} synced, ${skipped} unchanged`);
  });

// ---- STATUS ----
program
  .command('status')
  .description('Show sync state summary')
  .action(async () => {
    const config = loadPartialConfig(program.opts().config);
    await showStatus(config);
  });

// ---- RELINK ----
program
  .command('relink')
  .description('Regenerate all wikilinks and index notes')
  .action(() => {
    const config = loadPartialConfig(program.opts().config);
    console.log(chalk.blue('Regenerating index notes and canvases...'));
    const { topics, people } = regenerateIndexNotes(config.vault.path);
    generateCanvases(config.vault.path);
    console.log(chalk.bold.green(`Done: ${topics} topics, ${people} people`));
  });

// ---- STATS ----
program
  .command('stats')
  .description('Show Open Brain thought stats')
  .action(async () => {
    const config = loadConfig(program.opts().config);
    const { getSupabaseClient } = await import('./supabase/client.js');
    const client = getSupabaseClient(config);

    const { count: totalCount } = await client.from('thoughts').select('*', { count: 'exact', head: true });
    const { count: activeCount } = await client.from('thoughts').select('*', { count: 'exact', head: true }).eq('status', 'active');
    const { count: deprecatedCount } = await client.from('thoughts').select('*', { count: 'exact', head: true }).eq('status', 'deprecated');

    console.log(chalk.bold('Open Brain Stats'));
    console.log(`  Total thoughts: ${totalCount}`);
    console.log(`  Active: ${activeCount}`);
    console.log(`  Deprecated: ${deprecatedCount}`);
  });

program.parse();
