import { useState } from 'react'
import type { Campaign, LoreEntry, LoreKind, NodeType, StoryNode } from '../../shared/types'
import { canParent, loreTree } from '../../shared/campaign'
import { TYPE_META } from './MapView'

type Update = (fn: (c: Campaign) => Campaign, undoable?: boolean) => void

export function Details({ campaign, id, update, onAsk, busy }: { campaign: Campaign; id: string | null; update: Update; onAsk(t: string): void; busy: boolean }) {
  const node = campaign.nodes.find(n => n.id === id)
  if (!node) return <div className="empty">Select a card on the map to edit it, or branch the story from it.</div>
  const set = (patch: Partial<StoryNode>) => update(c => ({ ...c, nodes: c.nodes.map(n => (n.id === node.id ? { ...n, ...patch } : n)) }))
  const outgoing = campaign.links.filter(l => l.from === node.id)

  return (
    <div className="form">
      <label>Title<input value={node.title} onChange={e => set({ title: e.target.value })} /></label>
      <div className="row">
        <label>Type
          <select value={node.type} onChange={e => set({ type: e.target.value as NodeType })}>
            {Object.entries(TYPE_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </label>
        <label>Act<input type="number" min={1} value={node.act} onChange={e => set({ act: Math.max(1, Number(e.target.value) || 1) })} /></label>
      </div>
      <label>Summary<textarea rows={4} value={node.summary} onChange={e => set({ summary: e.target.value })} /></label>
      <label>DM notes<textarea rows={6} value={node.details} placeholder="Read-aloud text, secrets, DCs…" onChange={e => set({ details: e.target.value })} /></label>

      <div className="row">
        <button className="primary" disabled={busy} onClick={() => onAsk(`Create two or three meaningfully different branches leading from card [${node.id}] "${node.title}". Link each from it with the players' choice.`)}>⑂ Branch from here</button>
        <button disabled={busy} onClick={() => onAsk(`Flesh out card [${node.id}] "${node.title}". Reuse its id, give it a richer summary and tell me in your reply how to run it.`)}>Flesh out</button>
      </div>

      {outgoing.length > 0 && <h4>Paths from here</h4>}
      {outgoing.map(l => (
        <div className="path" key={l.id}>
          <input value={l.choice} placeholder="What the players do" onChange={e => update(c => ({ ...c, links: c.links.map(x => (x.id === l.id ? { ...x, choice: e.target.value } : x)) }))} />
          <span>→ {campaign.nodes.find(n => n.id === l.to)?.title}</span>
          <button className="icon" title="Remove path" onClick={() => update(c => ({ ...c, links: c.links.filter(x => x.id !== l.id) }), true)}>✕</button>
        </div>
      ))}
      <button className="danger" onClick={() => update(c => ({ ...c, nodes: c.nodes.filter(n => n.id !== node.id), links: c.links.filter(l => l.from !== node.id && l.to !== node.id) }), true)}>Delete card</button>
    </div>
  )
}

const KIND_ONE: Record<LoreKind, string> = { npc: 'Person', location: 'Place', faction: 'Faction', item: 'Item' }
const KIND_LABEL: Record<LoreKind, string> = { npc: 'People', location: 'Places', faction: 'Factions', item: 'Items' }

export function Lore({ campaign, update }: { campaign: Campaign; update: Update }) {
  const [closed, setClosed] = useState<LoreKind[]>(() => JSON.parse(localStorage.getItem('closedLore') ?? '[]'))
  const toggle = (kind: LoreKind, close = !closed.includes(kind)) => {
    const next = close ? [...new Set([...closed, kind])] : closed.filter(k => k !== kind)
    setClosed(next)
    localStorage.setItem('closedLore', JSON.stringify(next))
  }
  const set = (id: string, patch: Partial<LoreEntry>) => update(c => ({ ...c, lore: c.lore.map(e => (e.id === id ? { ...e, ...patch } : e)) }))
  return (
    <div className="form">
      {(Object.keys(KIND_LABEL) as LoreKind[]).map(kind => (
        <section key={kind}>
          <h4>
            <button className="fold" aria-expanded={!closed.includes(kind)} onClick={() => toggle(kind)}>
              <span>{closed.includes(kind) ? '▸' : '▾'}</span>{KIND_LABEL[kind]}<em>{campaign.lore.filter(e => e.kind === kind).length}</em>
            </button>
            <button className="icon" title="Add" onClick={() => { toggle(kind, false); update(c => ({ ...c, lore: [...c.lore, { id: crypto.randomUUID().slice(0, 8), kind, name: '', description: '' }] })) }}>＋</button>
          </h4>
          {!closed.includes(kind) && loreTree(campaign.lore, kind).map(({ entry: e, depth }) => {
            const parents = campaign.lore.filter(x => x.id !== e.id && canParent(campaign.lore, e, x))
            return (
              <div className={`lore ${depth ? 'child' : ''}`} style={{ marginLeft: Math.min(depth, 3) * 16 }} key={e.id}>
                <div className="row">
                  <input value={e.name} placeholder="Name" onChange={ev => set(e.id, { name: ev.target.value })} />
                  <button className="icon" title="Delete" onClick={() => update(c => ({ ...c, lore: c.lore.filter(x => x.id !== e.id).map(x => (x.parent === e.id ? { ...x, parent: e.parent } : x)) }), true)}>✕</button>
                </div>
                <div className="row">
                  <label>Type
                    <select value={e.kind} onChange={ev => update(c => ({ ...c, lore: c.lore.map(x => (x.id === e.id ? { ...x, kind: ev.target.value as LoreKind, parent: undefined, locked: true }
                      : x.parent === e.id ? { ...x, parent: undefined } : x)) }), true)}>
                      {(Object.keys(KIND_ONE) as LoreKind[]).map(k => <option key={k} value={k}>{KIND_ONE[k]}</option>)}
                    </select>
                  </label>
                  {(e.kind === 'faction' || e.kind === 'location') && (
                    <label>Part of
                      <select value={e.parent ?? ''} onChange={ev => set(e.id, { parent: ev.target.value || undefined, locked: true })}>
                        <option value="">Nothing</option>
                        {parents.map(x => <option key={x.id} value={x.id}>{x.name || 'Unnamed'}</option>)}
                      </select>
                    </label>
                  )}
                </div>
                <textarea rows={3} value={e.description} onChange={ev => set(e.id, { description: ev.target.value })} />
              </div>
            )
          })}
        </section>
      ))}
    </div>
  )
}
