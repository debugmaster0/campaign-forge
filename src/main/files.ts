import { readFile, stat } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import mammoth from 'mammoth'
import type { ImportResult, Source } from '../shared/types.ts'

export const EXTENSIONS = ['txt', 'md', 'markdown', 'docx', 'pdf', 'png', 'jpg', 'jpeg', 'webp']
const MAX_BYTES = 25 * 1024 * 1024

async function read(path: string): Promise<Source> {
  const name = basename(path)
  const ext = extname(path).slice(1).toLowerCase()
  if (!EXTENSIONS.includes(ext)) throw new Error('unsupported file type')
  if ((await stat(path)).size > MAX_BYTES) throw new Error('larger than 25 MB')
  const data = await readFile(path)
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return { name, text: '', image: data.toString('base64') }
  let text: string
  if (ext === 'docx') text = (await mammoth.extractRawText({ buffer: data })).value
  else if (ext === 'pdf') {
    const { extractText } = await import('unpdf')
    text = (await extractText(new Uint8Array(data), { mergePages: true })).text
  } else text = data.toString('utf8')
  text = text.trim()
  if (!text) throw new Error('no readable text found (a scanned page? upload it as an image)')
  return { name, text }
}

export async function importPaths(paths: string[]): Promise<ImportResult> {
  const result: ImportResult = { sources: [], errors: [] }
  for (const path of paths) {
    try {
      result.sources.push(await read(path))
    } catch (e) {
      result.errors.push(`${basename(path)}: ${(e as Error).message}`)
    }
  }
  return result
}
