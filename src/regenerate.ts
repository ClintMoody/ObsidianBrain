#!/usr/bin/env node
import { loadConfig } from './config.js';
import { getSupabaseClient } from './supabase/client.js';
import { fetchAllThoughts } from './supabase/thoughts.js';
import { thoughtToMarkdown, getThoughtPath } from './transforms/thought-to-md.js';
import { writeVaultFile } from './vault/writer.js';
import { regenerateIndexNotes } from './vault/linker.js';
import { generateCanvases } from './vault/canvas.js';
import chalk from 'chalk';

async function main() {
  const config = loadConfig();
  const client = getSupabaseClient(config);
  const thoughts = await fetchAllThoughts(client, config.sync.batch_size);

  console.log(chalk.blue(`Regenerating ${thoughts.length} thoughts with updated templates...`));
  for (const t of thoughts) {
    writeVaultFile(config.vault.path, getThoughtPath(t), thoughtToMarkdown(t));
  }

  console.log(chalk.dim('Regenerating index notes...'));
  regenerateIndexNotes(config.vault.path);

  console.log(chalk.dim('Regenerating canvases...'));
  generateCanvases(config.vault.path);

  console.log(chalk.bold.green('Done! Restart Obsidian to see the new colors.'));
}

main().catch(err => {
  console.error(chalk.red(err));
  process.exit(1);
});
