import type { SupabaseClient } from '@supabase/supabase-js';
import type { Thought, Config } from '../types.js';

/** Map a raw Supabase row (metadata is a JSON column) into our Thought shape */
function rowToThought(row: any): Thought {
  const meta = row.metadata ?? {};
  return {
    id: row.id,
    content: row.content,
    type: meta.type ?? 'observation',
    status: row.status ?? 'active',
    topics: meta.topics ?? [],
    people: meta.people ?? [],
    action_items: meta.action_items ?? [],
    version: row.version ?? 1,
    created_at: row.created_at,
    updated_at: row.updated_at,
    validated_at: row.last_validated ?? null,
  };
}

export async function fetchAllThoughts(
  client: SupabaseClient,
  batchSize: number = 50
): Promise<Thought[]> {
  const all: Thought[] = [];
  let offset = 0;
  let hasMore = true;

  while (hasMore) {
    const { data, error } = await client
      .from('thoughts')
      .select('id, content, metadata, status, version, created_at, updated_at, last_validated')
      .range(offset, offset + batchSize - 1)
      .order('created_at', { ascending: true });

    if (error) throw new Error(`Supabase fetch error: ${error.message}`);
    if (!data || data.length === 0) {
      hasMore = false;
    } else {
      all.push(...data.map(rowToThought));
      offset += batchSize;
      if (data.length < batchSize) hasMore = false;
    }
  }
  return all;
}

export async function fetchThoughtById(
  client: SupabaseClient,
  id: string
): Promise<Thought | null> {
  const { data, error } = await client
    .from('thoughts')
    .select('id, content, metadata, status, version, created_at, updated_at, last_validated')
    .eq('id', id)
    .single();

  if (error) return null;
  return rowToThought(data);
}

export async function upsertThought(
  client: SupabaseClient,
  thought: Partial<Thought> & { id: string }
): Promise<Thought> {
  // Pack type/topics/people/action_items into metadata for Supabase
  const { type, topics, people, action_items, validated_at, ...rest } = thought as any;
  const row: any = { ...rest };
  if (type || topics || people || action_items) {
    row.metadata = {
      ...(type && { type }),
      ...(topics && { topics }),
      ...(people && { people }),
      ...(action_items && { action_items }),
    };
  }
  if (validated_at !== undefined) {
    row.last_validated = validated_at;
  }

  const { data, error } = await client
    .from('thoughts')
    .upsert(row, { onConflict: 'id' })
    .select('id, content, metadata, status, version, created_at, updated_at, last_validated')
    .single();

  if (error) throw new Error(`Supabase upsert error: ${error.message}`);
  return rowToThought(data);
}

export async function deprecateThought(
  client: SupabaseClient,
  id: string
): Promise<void> {
  const { error } = await client
    .from('thoughts')
    .update({ status: 'deprecated' })
    .eq('id', id);

  if (error) throw new Error(`Supabase deprecate error: ${error.message}`);
}

/** Ingest a new thought via the Edge Function (gets embedding + metadata) */
export async function ingestViaEdgeFunction(
  config: Config,
  content: string
): Promise<{ id: string }> {
  const response = await fetch(config.edge_functions.ingest_url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${config.supabase.service_key}`,
    },
    body: JSON.stringify({ content }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Edge Function ingest error (${response.status}): ${text}`);
  }

  const result = await response.json();
  return { id: result.id ?? result.thought_id ?? result.data?.id };
}
