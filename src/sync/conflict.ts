import { createInterface } from 'readline';
import type { ConflictStrategy } from '../types.js';
import chalk from 'chalk';

export interface ConflictInfo {
  thoughtId: string;
  localContent: string;
  remoteContent: string;
  localFile: string;
}

export type ConflictResolution = 'use-local' | 'use-remote' | 'skip';

/** Resolve a conflict based on the chosen strategy */
export async function resolveConflict(
  conflict: ConflictInfo,
  strategy: ConflictStrategy
): Promise<ConflictResolution> {
  switch (strategy) {
    case 'prefer-local':
      return 'use-local';
    case 'prefer-remote':
      return 'use-remote';
    case 'skip':
      return 'skip';
    case 'ask':
      return askUser(conflict);
  }
}

async function askUser(conflict: ConflictInfo): Promise<ConflictResolution> {
  console.log(chalk.yellow('\n=== CONFLICT DETECTED ==='));
  console.log(chalk.dim(`Thought ID: ${conflict.thoughtId}`));
  console.log(chalk.dim(`File: ${conflict.localFile}`));
  console.log('');
  console.log(chalk.cyan('--- LOCAL VERSION ---'));
  console.log(conflict.localContent.slice(0, 200) + (conflict.localContent.length > 200 ? '...' : ''));
  console.log('');
  console.log(chalk.green('--- REMOTE VERSION ---'));
  console.log(conflict.remoteContent.slice(0, 200) + (conflict.remoteContent.length > 200 ? '...' : ''));
  console.log('');

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(
      chalk.white('Choose: (l)ocal / (r)emote / (s)kip: '),
      (answer) => {
        rl.close();
        const a = answer.trim().toLowerCase();
        if (a === 'l' || a === 'local') resolve('use-local');
        else if (a === 'r' || a === 'remote') resolve('use-remote');
        else resolve('skip');
      }
    );
  });
}
