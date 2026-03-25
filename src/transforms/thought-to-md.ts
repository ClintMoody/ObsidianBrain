import type { Thought, ThoughtFrontmatter } from '../types.js';

const TYPE_FOLDERS: Record<string, string> = {
  observation: 'Observations',
  task: 'Tasks',
  idea: 'Ideas',
  reference: 'References',
  person_note: 'PersonNotes',
};

const TYPE_LABELS: Record<string, string> = {
  observation: 'Observation',
  task: 'Task',
  idea: 'Idea',
  reference: 'Reference',
  person_note: 'Person Note',
};

const TYPE_CALLOUTS: Record<string, string> = {
  observation: 'observation',
  task: 'task',
  idea: 'idea',
  reference: 'reference',
  person_note: 'person-note',
};

/** Generate a filename slug from thought content */
export function generateSlug(content: string, id: string): string {
  const base = content
    .slice(0, 60)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const shortId = id.slice(0, 8);
  return `${base}-${shortId}`;
}

/** Get the vault-relative path for a thought */
export function getThoughtPath(thought: Thought): string {
  const folder = TYPE_FOLDERS[thought.type] ?? 'Observations';
  const slug = generateSlug(thought.content, thought.id);
  return `Thoughts/${folder}/${slug}.md`;
}

/** Build frontmatter object from a thought */
export function buildFrontmatter(thought: Thought): ThoughtFrontmatter {
  return {
    id: thought.id,
    type: thought.type,
    status: thought.status,
    topics: thought.topics ?? [],
    people: thought.people ?? [],
    action_items: thought.action_items ?? [],
    version: thought.version,
    created: thought.created_at,
    updated: thought.updated_at,
    validated: thought.validated_at,
    tags: ['thought', thought.type],
  };
}

/** Convert a thought to full markdown with frontmatter and links footer */
export function thoughtToMarkdown(thought: Thought): string {
  const fm = buildFrontmatter(thought);
  const lines: string[] = [];

  // Frontmatter
  lines.push('---');
  lines.push(`id: "${fm.id}"`);
  lines.push(`type: ${fm.type}`);
  lines.push(`status: ${fm.status}`);
  lines.push(`topics:`);
  for (const t of fm.topics) lines.push(`  - "${t}"`);
  lines.push(`people:`);
  for (const p of fm.people) lines.push(`  - "${p}"`);
  if (fm.action_items.length > 0) {
    lines.push(`action_items:`);
    for (const a of fm.action_items) lines.push(`  - "${a}"`);
  } else {
    lines.push(`action_items: []`);
  }
  lines.push(`version: ${fm.version}`);
  lines.push(`created: ${fm.created}`);
  lines.push(`updated: ${fm.updated}`);
  if (fm.validated) {
    lines.push(`validated: ${fm.validated}`);
  }
  lines.push(`tags:`);
  for (const t of fm.tags) lines.push(`  - ${t}`);
  lines.push('---');
  lines.push('');

  // Type callout banner
  const calloutType = TYPE_CALLOUTS[thought.type] ?? 'observation';
  const calloutLabel = TYPE_LABELS[thought.type] ?? 'Observation';
  lines.push(`> [!${calloutType}] ${calloutLabel}`);
  lines.push('');

  // Status banner for deprecated/superseded
  if (thought.status === 'deprecated') {
    lines.push('> [!deprecated] Deprecated');
    lines.push('');
  } else if (thought.status === 'superseded') {
    lines.push('> [!superseded] Superseded');
    lines.push('');
  }

  // Body
  lines.push(thought.content);
  lines.push('');

  // Links footer
  if (fm.topics.length > 0 || fm.people.length > 0) {
    lines.push('---');
    lines.push('## Links');
    if (fm.topics.length > 0) {
      const topicLinks = fm.topics.map(t => `[[${t}]]`).join(', ');
      lines.push(`- Topics: ${topicLinks}`);
    }
    if (fm.people.length > 0) {
      const peopleLinks = fm.people.map(p => `[[${p}]]`).join(', ');
      lines.push(`- People: ${peopleLinks}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}
