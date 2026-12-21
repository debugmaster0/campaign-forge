import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app } from 'electron'
import type { Campaign, CampaignSummary } from '../shared/types.ts'

const dir = () => join(app.getPath('userData'), 'campaigns')
const file = (id: string) => {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('Bad campaign id')
  return join(dir(), `${id}.json`)
}

export async function list(): Promise<CampaignSummary[]> {
  await mkdir(dir(), { recursive: true })
  const out: CampaignSummary[] = []
  for (const f of await readdir(dir())) {
    if (!f.endsWith('.json')) continue
    try {
      const c = JSON.parse(await readFile(join(dir(), f), 'utf8')) as Campaign
      out.push({ id: c.id, title: c.title, updatedAt: c.updatedAt })
    } catch (e) {
      console.error('Skipping unreadable campaign', f, e)
    }
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt)
}

export const load = async (id: string): Promise<Campaign> => JSON.parse(await readFile(file(id), 'utf8'))

let queue: Promise<unknown> = Promise.resolve()
export function save(c: Campaign): Promise<void> {
  const task = queue.then(async () => {
    await mkdir(dir(), { recursive: true })
    await writeFile(`${file(c.id)}.tmp`, JSON.stringify(c))
    await rename(`${file(c.id)}.tmp`, file(c.id))
  })
  queue = task.catch(() => {})
  return task
}

export const remove = (id: string) => queue.then(() => rm(file(id), { force: true }))
