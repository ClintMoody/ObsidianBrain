import type { DiscoveredDocument } from '../documents/scanner.js';

/** Generate a vault-relative path for a document */
export function getDocumentVaultPath(doc: DiscoveredDocument): string {
  const baseName = doc.name
    .replace(/\.[^.]+$/, '')  // remove extension
    .replace(/[^a-zA-Z0-9_\- ]/g, '-')
    .trim();
  return `Documents/${baseName}.md`;
}

/** Wrap converted content with document frontmatter */
export function documentToMarkdown(doc: DiscoveredDocument, content: string): string {
  const lines: string[] = [];
  lines.push('---');
  lines.push(`source: document`);
  lines.push(`source_path: "${doc.path}"`);
  lines.push(`source_format: ${doc.format}`);
  lines.push(`ob_synced: ${new Date().toISOString()}`);
  lines.push(`tags:`);
  lines.push(`  - document`);
  lines.push(`  - ${doc.format}`);
  lines.push('---');
  lines.push('');
  lines.push(`# ${doc.name}`);
  lines.push('');
  lines.push(content);
  lines.push('');
  return lines.join('\n');
}
