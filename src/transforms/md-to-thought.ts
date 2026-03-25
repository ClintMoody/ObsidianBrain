import type { VaultFile, ThoughtFrontmatter } from '../types.js';

/** Extract the body content without the Links footer section */
function stripLinksFooter(body: string): string {
  const footerIndex = body.lastIndexOf('\n---\n## Links');
  if (footerIndex === -1) return body;
  return body.slice(0, footerIndex).trim();
}

/** Convert a parsed vault file to a Supabase-compatible thought payload */
export function mdToThoughtPayload(file: VaultFile): {
  id?: string;
  content: string;
  type?: string;
  status?: string;
  topics?: string[];
  people?: string[];
  action_items?: string[];
} {
  const fm = file.frontmatter as ThoughtFrontmatter;
  const content = stripLinksFooter(file.body);

  return {
    ...(fm.id ? { id: fm.id } : {}),
    content,
    type: fm.type,
    status: fm.status,
    topics: fm.topics ?? [],
    people: fm.people ?? [],
    action_items: fm.action_items ?? [],
  };
}

/** Extract just the thought content (no frontmatter, no links footer) for hashing */
export function extractThoughtContent(body: string): string {
  return stripLinksFooter(body);
}
