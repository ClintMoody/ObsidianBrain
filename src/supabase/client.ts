import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Config } from '../types.js';

let client: SupabaseClient | null = null;

export function getSupabaseClient(config: Config): SupabaseClient {
  if (!client) {
    client = createClient(config.supabase.url, config.supabase.service_key);
  }
  return client;
}
