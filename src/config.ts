import { readFileSync } from 'fs';
import { resolve } from 'path';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import dotenv from 'dotenv';
import type { Config } from './types.js';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const ConfigSchema = z.object({
  supabase: z.object({
    url: z.string().url(),
    service_key: z.string().min(1),
  }),
  edge_functions: z.object({
    ingest_url: z.string().url(),
  }),
  vault: z.object({
    path: z.string().min(1),
  }),
  documents: z.object({
    source_path: z.string().min(1),
  }),
  sync: z.object({
    mode: z.enum(['pull', 'push', 'sync', 'mirror']),
    conflict_strategy: z.enum(['ask', 'prefer-local', 'prefer-remote', 'skip']),
    batch_size: z.number().int().min(1).max(500).default(50),
    dry_run: z.boolean().default(false),
  }),
});

function resolveEnvVars(value: string): string {
  return value.replace(/\$\{(\w+)\}/g, (_, key) => process.env[key] ?? '');
}

function resolveEnvVarsDeep(obj: unknown): unknown {
  if (typeof obj === 'string') return resolveEnvVars(obj);
  if (Array.isArray(obj)) return obj.map(resolveEnvVarsDeep);
  if (obj && typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      result[k] = resolveEnvVarsDeep(v);
    }
    return result;
  }
  return obj;
}

/** Load config with full validation (requires Supabase creds) */
export function loadConfig(configPath?: string): Config {
  const path = configPath ?? resolve(process.cwd(), '.obsidianbrain.yaml');
  const raw = readFileSync(path, 'utf-8');
  const parsed = parseYaml(raw);
  const resolved = resolveEnvVarsDeep(parsed);
  return ConfigSchema.parse(resolved);
}

/** Load config with relaxed validation (for init, status — doesn't need Supabase) */
const PartialConfigSchema = z.object({
  supabase: z.object({
    url: z.string().default(''),
    service_key: z.string().default(''),
  }).default({}),
  edge_functions: z.object({
    ingest_url: z.string().default(''),
  }).default({}),
  vault: z.object({
    path: z.string().min(1),
  }),
  documents: z.object({
    source_path: z.string().default(''),
  }).default({}),
  sync: z.object({
    mode: z.enum(['pull', 'push', 'sync', 'mirror']).default('mirror'),
    conflict_strategy: z.enum(['ask', 'prefer-local', 'prefer-remote', 'skip']).default('ask'),
    batch_size: z.number().int().min(1).max(500).default(50),
    dry_run: z.boolean().default(false),
  }).default({}),
});

export function loadPartialConfig(configPath?: string): Config {
  const path = configPath ?? resolve(process.cwd(), '.obsidianbrain.yaml');
  const raw = readFileSync(path, 'utf-8');
  const parsed = parseYaml(raw);
  const resolved = resolveEnvVarsDeep(parsed);
  return PartialConfigSchema.parse(resolved) as Config;
}
