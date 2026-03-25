import { createHash } from 'crypto';

/** Normalize content for consistent hashing: trim, normalize line endings, strip trailing whitespace per line */
export function normalizeContent(content: string): string {
  return content
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(line => line.trimEnd())
    .join('\n')
    .trim();
}

/** MD5 hash of normalized content */
export function hashContent(content: string): string {
  const normalized = normalizeContent(content);
  return createHash('md5').update(normalized, 'utf-8').digest('hex');
}
