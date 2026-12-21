import dagre from '@dagrejs/dagre'
import type { Campaign, Proposal, StoryNode, NodeType, LoreKind, LoreEntry } from './types.ts'

export const NODE_W = 260
export const NODE_H = 130
const TYPES: NodeType[] = ['scene', 'decision', 'encounter', 'ending']
const KINDS: LoreKind[] = ['npc', 'location', 'faction', 'item']
const uid = () => globalThis.crypto.randomUUID().slice(0, 8)
const norm = (s: string) => String(s ?? '').trim().toLowerCase()

export function newCampaign(title: string, premise: string): Campaign {
  return { id: globalThis.crypto.randomUUID(), title, premise, step: 0, sources: [], nodes: [], links: [], lore: [], chat: [], pending: null, manualLayout: false, updatedAt: Date.now() }
}

export const emptyProposal = (p: Proposal | null) => !p || !(p.nodes.length || p.links.length || p.lore.length)

/** Coerce whatever the model returned into a well-formed proposal. */
export function cleanProposal(raw: any): Proposal {
  const list = (v: unknown): any[] => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [])
  return {
    nodes: list(raw?.nodes).filter(n => n.title || n.id).map(n => ({
      id: String(n.id || n.title), type: TYPES.includes(n.type) ? n.type : undefined,
      title: String(n.title ?? ''), summary: String(n.summary ?? ''), act: Number(n.act) >= 1 ? Math.round(Number(n.act)) : undefined
    })),
    links: list(raw?.links).filter(l => l.from && l.to).map(l => ({ from: String(l.from), to: String(l.to), choice: String(l.choice ?? '') })),
    lore: list(raw?.lore).filter(e => e.name).map(e => ({ kind: KINDS.includes(e.kind) ? e.kind : undefined, name: String(e.name), description: String(e.description ?? ''), parent: String(e.parent ?? '').trim() }))
  }
}

export function autoLayout(c: Campaign): Campaign {
  const g = new dagre.graphlib.Graph()
  g.setGraph({ rankdir: 'TB', nodesep: 60, ranksep: 90 })
  g.setDefaultEdgeLabel(() => ({}))
  c.nodes.forEach(n => g.setNode(n.id, { width: NODE_W, height: NODE_H }))
  c.links.forEach(l => g.setEdge(l.from, l.to))
  dagre.layout(g)
  return { ...c, manualLayout: false, nodes: c.nodes.map(n => ({ ...n, x: g.node(n.id).x! - NODE_W / 2, y: g.node(n.id).y! - NODE_H / 2 })) }
}

const titleFromId = (id: string) => id.replace(/[_-]+/g, ' ').replace(/^./, c => c.toUpperCase())

/** Merge accepted model suggestions. Nodes match by id or title; links may use either. */
export function applyProposal(c: Campaign, p: Proposal): Campaign {
  const nodes = c.nodes.map(n => ({ ...n }))
  const links = c.links.map(l => ({ ...l }))
  const lore = c.lore.map(e => ({ ...e }))
  const alias = new Map<string, string>()
  const find = (ref: string) => alias.get(norm(ref)) ?? nodes.find(n => n.id === ref || norm(n.title) === norm(ref))?.id
  const added: StoryNode[] = []

  for (const s of p.nodes) {
    const hit = nodes.find(n => n.id === s.id || (s.title && norm(n.title) === norm(s.title)))
    if (hit) {
      Object.assign(hit, { type: s.type ?? hit.type, title: s.title || hit.title, summary: s.summary || hit.summary, act: s.act ?? hit.act })
      alias.set(norm(s.id), hit.id)
    } else {
      // Small models sometimes leave the title out; fall back to their id rather than dropping the card.
      const title = s.title || titleFromId(s.id)
      const node: StoryNode = { id: uid(), type: s.type ?? 'scene', title, summary: s.summary, act: s.act ?? 1, details: '', x: 0, y: 0 }
      nodes.push(node)
      added.push(node)
      alias.set(norm(s.id), node.id)
      alias.set(norm(title), node.id)
    }
  }
  for (const l of p.links) {
    const from = find(l.from), to = find(l.to)
    if (!from || !to || from === to) continue
    const hit = links.find(x => x.from === from && x.to === to)
    if (hit) hit.choice = l.choice || hit.choice
    else links.push({ id: uid(), from, to, choice: l.choice })
  }
  for (const e of p.lore) {
    const hit = lore.find(x => norm(x.name) === norm(e.name))
    // A type the DM corrected by hand stays corrected.
    if (hit) Object.assign(hit, { kind: hit.locked ? hit.kind : e.kind ?? hit.kind, description: e.description || hit.description })
    else lore.push({ id: uid(), kind: e.kind ?? 'npc', name: e.name, description: e.description })
  }
  // Parents are linked afterwards, because a parent may be listed after its members.
  for (const e of p.lore) {
    const child = lore.find(x => norm(x.name) === norm(e.name))
    const parent = e.parent ? lore.find(x => norm(x.name) === norm(e.parent!)) : undefined
    if (child && parent && !child.locked && canParent(lore, child, parent)) child.parent = parent.id
  }

  const next: Campaign = { ...c, nodes, links, lore, pending: null }
  if (!added.length) return next
  if (!c.manualLayout) return autoLayout(next)
  // Keep the DM's arrangement: put new cards in a row under everything else.
  const bottom = c.nodes.length ? Math.max(...c.nodes.map(n => n.y)) + NODE_H + 90 : 0
  const left = c.nodes.length ? Math.min(...c.nodes.map(n => n.x)) : 0
  added.forEach((n, i) => { n.x = left + i * (NODE_W + 60); n.y = bottom })
  return next
}

/** A parent must be the same type and must not already sit underneath the child. */
export function canParent(lore: LoreEntry[], child: LoreEntry, parent: LoreEntry): boolean {
  if (child.kind !== parent.kind) return false
  const seen = new Set<string>()
  for (let at: LoreEntry | undefined = parent; at && !seen.has(at.id); at = lore.find(x => x.id === at!.parent)) {
    if (at.id === child.id) return false
    seen.add(at.id)
  }
  return true
}

/** Entries of one type in outline order, with how deep each sits. */
export function loreTree(lore: LoreEntry[], kind: LoreKind): Array<{ entry: LoreEntry; depth: number }> {
  const same = lore.filter(e => e.kind === kind)
  const out: Array<{ entry: LoreEntry; depth: number }> = []
  const walk = (entry: LoreEntry, depth: number) => {
    out.push({ entry, depth })
    same.filter(e => e.parent === entry.id).forEach(e => walk(e, depth + 1))
  }
  same.filter(e => !same.some(p => p.id === e.parent)).forEach(e => walk(e, 0))
  return out
}

export function toMarkdown(c: Campaign): string {
  const title = (id: string) => c.nodes.find(n => n.id === id)?.title ?? '?'
  const out = [`# ${c.title}`, '', c.premise, '']
  const acts = [...new Set(c.nodes.map(n => n.act))].sort((a, b) => a - b)
  for (const act of acts) {
    out.push(`## Act ${act}`, '')
    for (const n of c.nodes.filter(n => n.act === act).sort((a, b) => a.y - b.y || a.x - b.x)) {
      out.push(`### ${n.title} (${n.type})`, '', n.summary, '')
      if (n.details) out.push(`${NOTES} ${n.details}`, '')
      const next = c.links.filter(l => l.from === n.id)
      if (next.length) out.push(...next.map(l => `- ${l.choice || 'Then'} → **${title(l.to)}**`), '')
    }
  }
  const names = { npc: 'People', location: 'Places', faction: 'Factions', item: 'Items' }
  for (const kind of KINDS) {
    const entries = loreTree(c.lore, kind)
    if (entries.length) out.push(`## ${names[kind]}`, '', ...entries.map(({ entry, depth }) => `${'  '.repeat(depth)}- **${entry.name}**: ${entry.description}`), '')
  }
  // Layout and progress, hidden when the Markdown is displayed. Everything else is read back from the text.
  const state = { step: c.step, done: c.done ?? [], manualLayout: c.manualLayout, positions: c.nodes.map(n => [n.title, Math.round(n.x), Math.round(n.y)]), locked: c.lore.filter(e => e.locked).map(e => e.name) }
  out.push(`<!-- campaign-forge ${JSON.stringify(state).replaceAll('>', '\\u003e')} -->`, '')
  return out.join('\n')
}

const NOTES = '**DM notes:**'
const LORE_HEADINGS: Record<string, LoreKind> = { People: 'npc', Places: 'location', Factions: 'faction', Items: 'item' }

/** Rebuild a campaign from a Campaign Forge export, without the model. Returns null for any other document. */
export function fromMarkdown(markdown: string): Campaign | null {
  let text = markdown.replace(/\r\n?/g, '\n')
  let state: any = null
  text = text.replace(/<!-- campaign-forge (.*) -->/, (_, json) => {
    try { state = JSON.parse(json) } catch { /* a damaged footer only loses the layout */ }
    return ''
  })
  const title = /^# (.+)\n/.exec(text)?.[1].trim()
  const isExport = state || (/^## Act \d+$/m.test(text) && /^### .+ \((scene|decision|encounter|ending)\)$/m.test(text))
  if (!title || !isExport) return null

  const c = newCampaign(title, '')
  const premise: string[] = []
  const cards: Array<{ node: StoryNode; body: string[] }> = []
  const paths: Array<{ from: string; to: string; choice: string }> = []
  const open: string[] = [] // lore ids by depth
  let act = 0
  let kind: LoreKind | null = null
  let entry: LoreEntry | null = null

  for (const line of text.split('\n').slice(1)) {
    let m: RegExpExecArray | null
    if ((m = /^## Act (\d+)$/.exec(line))) { act = Number(m[1]); kind = null }
    else if ((m = /^## (People|Places|Factions|Items)$/.exec(line))) { kind = LORE_HEADINGS[m[1]]; entry = null; open.length = 0 }
    else if (kind) {
      if ((m = /^( *)- \*\*(.+?)\*\*: ?(.*)$/.exec(line))) {
        const depth = m[1].length / 2
        entry = { id: uid(), kind, name: m[2], description: m[3], parent: depth ? open[depth - 1] : undefined }
        open[depth] = entry.id
        c.lore.push(entry)
      } else if (entry && line) entry.description += `\n${line}`
    } else if (act && (m = /^### (.+) \((scene|decision|encounter|ending)\)$/.exec(line))) {
      cards.push({ node: { id: uid(), type: m[2] as NodeType, title: m[1], summary: '', details: '', act, x: 0, y: 0 }, body: [] })
    } else if (act && cards.length) {
      const card = cards[cards.length - 1]
      if ((m = /^- (.*) → \*\*(.+)\*\*$/.exec(line))) paths.push({ from: card.node.id, to: m[2], choice: m[1] === 'Then' ? '' : m[1] })
      else card.body.push(line)
    } else if (!act) premise.push(line)
  }

  c.premise = premise.join('\n').trim()
  c.nodes = cards.map(({ node, body }) => {
    const rest = body.join('\n').trim()
    const marked = rest.indexOf(NOTES)
    // Older exports did not label DM notes: the first paragraph is the summary.
    const blank = rest.indexOf('\n\n')
    const [summary, details] = marked >= 0 ? [rest.slice(0, marked), rest.slice(marked + NOTES.length)]
      : blank >= 0 ? [rest.slice(0, blank), rest.slice(blank)] : [rest, '']
    return { ...node, summary: summary.trim(), details: details.trim() }
  })
  for (const p of paths) {
    const to = c.nodes.find(n => n.title === p.to)
    if (to) c.links.push({ id: uid(), from: p.from, to: to.id, choice: p.choice })
  }
  for (const e of c.lore) if (state?.locked?.includes(e.name)) e.locked = true
  if (Array.isArray(state?.done)) c.done = state.done
  c.step = Math.min(6, Math.max(0, Number(state?.step) || 0))

  const spots = [...(state?.positions ?? [])]
  let placed = 0
  c.nodes.forEach(n => {
    const i = spots.findIndex(s => s[0] === n.title)
    if (i < 0) return
    ;[, n.x, n.y] = spots.splice(i, 1)[0]
    placed++
  })
  return placed === c.nodes.length && placed ? { ...c, manualLayout: !!state.manualLayout } : autoLayout(c)
}
