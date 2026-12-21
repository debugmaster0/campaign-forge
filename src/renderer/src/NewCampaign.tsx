import { useState } from 'react'
import type { Campaign, ImportResult, Source } from '../../shared/types'
import { fromMarkdown } from '../../shared/campaign'
import { api } from './api'

interface Props {
  ready: boolean
  onCreate(title: string, premise: string, sources: Source[]): void
  onRestore(campaign: Campaign): void
}

export default function NewCampaign({ onCreate, onRestore, ready }: Props) {
  const [title, setTitle] = useState('')
  const [premise, setPremise] = useState('')
  const [sources, setSources] = useState<Source[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const add = (r: ImportResult) => { setSources(s => [...s, ...r.sources]); setErrors(r.errors) }

  const exported = sources.map(s => (s.image ? null : fromMarkdown(s.text))).find(Boolean)
  const exportedIndex = sources.findIndex(s => !s.image && fromMarkdown(s.text))
  const begin = () => {
    if (!exported) return onCreate(title.trim() || 'Untitled campaign', premise.trim(), sources)
    onRestore({
      ...exported,
      title: title.trim() || exported.title,
      premise: [exported.premise, premise.trim()].filter(Boolean).join('\n\n'),
      sources: sources.filter((_, i) => i !== exportedIndex)
    })
  }

  return (
    <div className="welcome"
      onDragOver={e => e.preventDefault()}
      onDrop={e => { e.preventDefault(); void api.importPaths([...e.dataTransfer.files].map(api.pathFor)).then(add) }}>
      <div className="welcome-box">
        <h1>Forge a new campaign</h1>
        <p className="muted">Start with a rough idea. You'll shape it step by step and watch the story branch out on the map.</p>
        <label>Name<input value={title} onChange={e => setTitle(e.target.value)} placeholder="The Drowned Crown" /></label>
        <label>Your idea
          <textarea rows={6} value={premise} onChange={e => setPremise(e.target.value)} placeholder="A sunken kingdom is rising again, and someone in the port city wants its crown…" />
        </label>
        <button className="drop" onClick={() => void api.pickFiles().then(add)}>
          Drop notes or an existing storyline here, or click to choose<small>Text, Markdown, Word, PDF or images</small>
        </button>
        {sources.map((s, i) => <span className="chip" key={i}>{s.name}<button onClick={() => setSources(sources.filter((_, j) => j !== i))}>✕</button></span>)}
        {errors.map(e => <div className="error" key={e}>{e}</div>)}
        {exported && <div className="notice">Campaign Forge export found: “{exported.title}” will be restored with {exported.nodes.length} cards and {exported.lore.length} lore entries, exactly as written.</div>}
        <button className="primary big" disabled={!exported && (!ready || (!premise.trim() && !sources.length))} onClick={begin}>
          {exported ? 'Restore campaign' : 'Begin'}
        </button>
      </div>
    </div>
  )
}
