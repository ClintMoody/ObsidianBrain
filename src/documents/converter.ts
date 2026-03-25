import { readFileSync } from 'fs';
import mammoth from 'mammoth';

/** Convert a document to markdown based on its format */
export async function convertToMarkdown(filePath: string, format: string): Promise<string> {
  switch (format) {
    case 'md':
      return readFileSync(filePath, 'utf-8');
    case 'txt':
      return readFileSync(filePath, 'utf-8');
    case 'docx':
      return convertDocx(filePath);
    case 'html':
      return convertHtml(filePath);
    case 'pdf':
      // PDF text extraction is limited without heavy deps.
      // Return a placeholder with a link to the original file.
      return `> PDF file — open the original for full content.\n\nSource: \`${filePath}\``;
    default:
      return `Unsupported format: ${format}`;
  }
}

async function convertDocx(filePath: string): Promise<string> {
  const result = await mammoth.convertToMarkdown({ path: filePath });
  if (result.messages.length > 0) {
    const warnings = result.messages.map(m => `<!-- ${m.type}: ${m.message} -->`).join('\n');
    return warnings + '\n\n' + result.value;
  }
  return result.value;
}

function convertHtml(filePath: string): Promise<string> {
  const html = readFileSync(filePath, 'utf-8');
  // Simple HTML → text stripping (no heavy deps)
  const text = html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
  return Promise.resolve(text);
}
