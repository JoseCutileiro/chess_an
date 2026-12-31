export const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** Reads UTF-8, falling back to the Latin encoding many old PGN files use. */
export async function readTextFile(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new Error('This file is larger than 20 MB. Split it into smaller files first.');
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
