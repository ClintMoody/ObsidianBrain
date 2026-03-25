import { readdirSync, statSync } from 'fs';
import { join, extname } from 'path';

export interface DiscoveredDocument {
  path: string;
  name: string;
  format: string;
}

const SUPPORTED_FORMATS = new Set(['.md', '.txt', '.docx', '.pdf', '.html']);

/** Discover all supported document files in the source directory */
export function scanDocuments(sourcePath: string): DiscoveredDocument[] {
  const entries = readdirSync(sourcePath);
  const docs: DiscoveredDocument[] = [];

  for (const entry of entries) {
    const fullPath = join(sourcePath, entry);
    const stat = statSync(fullPath);
    if (!stat.isFile()) continue;

    const ext = extname(entry).toLowerCase();
    if (!SUPPORTED_FORMATS.has(ext)) continue;

    docs.push({
      path: fullPath,
      name: entry,
      format: ext.slice(1), // remove the dot
    });
  }

  return docs;
}
