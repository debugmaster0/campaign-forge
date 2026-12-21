import { useCallback, useEffect, useRef, useState } from 'react'
import { ReactFlowProvider } from '@xyflow/react'
import type { Campaign, CampaignSummary, Source } from '../../shared/types'
import { applyProposal, autoLayout, emptyProposal, newCampaign, toMarkdown } from '../../shared/campaign'
import { STEPS, goalMet } from '../../shared/steps'
import { api, errorText } from './api'
import MapView from './MapView'
import Chat from './Chat'
import NewCampaign from './NewCampaign'
import { Details, Lore } from './Panels'

export default function App() {
  const [list, setList] = useState<CampaignSummary[]>([])
  const [campaign, setCampaign] = useState<Campaign | null>(null)
  const [models, setModels] = useState<string[]>([])
  const [model, setModel] = useState(localStorage.getItem('model') ?? '')
  const [modelError, setModelError] = useState('')
  const [tab, setTab] = useState<'guide' | 'details' | 'lore'>('guide')
  const [selected, setSelected] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [streaming, setStreaming] = useState('')
  const [error, setError] = useState('')
  const [history, setHistory] = useState<Campaign[]>([])
  const [frame, setFrame] = useState(0)
  const latest = useRef<Campaign | null>(null)
  latest.current = campaign

  const refreshModels = useCallback(() => {
    api.listModels().then(m => {
      setModels(m)
      setModel(cur => (m.includes(cur) ? cur : m[0] ?? ''))
      setModelError(m.length ? '' : 'No models installed. Run: ollama pull gemma4:12b')
    }, e => setModelError(errorText(e)))
  }, [])
  const refreshList = () => api.listCampaigns().then(setList, e => setError(errorText(e)))

  useEffect(() => {
    refreshModels()
    void refreshList()
    return api.onDelta(setStreaming)
  }, [])
  useEffect(() => { if (model) localStorage.setItem('model', model) }, [model])

  // Autosave shortly after each change, and once more if the window closes.
  useEffect(() => {
    if (!campaign) return
    const t = setTimeout(() => api.saveCampaign(campaign).then(refreshList, e => setError(errorText(e))), 500)
    return () => clearTimeout(t)
  }, [campaign])
  useEffect(() => {
    const flush = () => { if (latest.current) void api.saveCampaign(latest.current) }
    window.addEventListener('beforeunload', flush)
    return () => window.removeEventListener('beforeunload', flush)
  }, [])

  const update = useCallback((fn: (c: Campaign) => Campaign, undoable = false) => {
    const cur = latest.current
    if (!cur) return
    if (undoable) setHistory(h => [...h.slice(-19), cur])
    const next = { ...fn(cur), updatedAt: Date.now() }
    latest.current = next
    setCampaign(next)
  }, [])

  const show = (c: Campaign | null) => {
    latest.current = c
    setCampaign(c)
    setSelected(null); setHistory([]); setError(''); setTab('guide')
  }
  const open = async (id: string | null) => {
    try {
      if (latest.current) await api.saveCampaign(latest.current)
      show(id ? await api.loadCampaign(id) : null)
    } catch (e) { setError(errorText(e)) }
  }

  const send = async (message: string) => {
    const snapshot = latest.current
    if (!snapshot || busy || !model) return
    setTab('guide'); setBusy(true); setStreaming(''); setError('')
    update(c => ({ ...c, chat: [...c.chat, { role: 'user', content: message }] }))
    try {
      const r = await api.chat(model, snapshot, message)
      update(c => ({
        ...c,
        chat: [...c.chat, { role: 'assistant', content: r.reply }],
        pending: emptyProposal(r.proposal) ? c.pending : r.proposal,
        done: [...new Set([...(c.done ?? []), ...r.covered])]
      }))
      setError(r.warning ?? '')
    } catch (e) {
      const text = errorText(e)
      setError(/abort/i.test(text) ? 'Stopped.' : text)
    } finally {
      setBusy(false)
    }
  }

  const create = (title: string, premise: string, sources: Source[]) => {
    show({ ...newCampaign(title, premise), sources })
    void send(sources.length
      ? 'Read my idea and uploads. Put any storyline they already contain onto the map as connected cards, then ask what you need for the foundation.'
      : STEPS[0].starter)
  }

  const addSources = async () => {
    const r = await api.pickFiles()
    update(c => ({ ...c, sources: [...c.sources, ...r.sources] }))
    setError(r.errors.join('\n'))
  }

  const addCard = () => {
    const id = crypto.randomUUID().slice(0, 8)
    update(c => {
      const y = c.nodes.length ? Math.max(...c.nodes.map(n => n.y)) + 220 : 0
      return { ...c, nodes: [...c.nodes, { id, type: 'scene', title: 'New scene', summary: '', details: '', act: 1, x: 0, y }] }
    }, true)
    setSelected(id); setTab('details')
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">⚒ Campaign Forge</div>
        <button className="primary" disabled={busy} onClick={() => void open(null)}>＋ New campaign</button>
        <div className="campaigns">
          {list.map(c => (
            <div key={c.id} className={`item ${campaign?.id === c.id ? 'on' : ''}`}>
              <button disabled={busy} onClick={() => void open(c.id)}>{c.title}</button>
              <button className="icon" disabled={busy} title="Delete campaign"
                onClick={() => void api.deleteCampaign(c.id).then(done => { if (done) { if (campaign?.id === c.id) show(null); void refreshList() } })}>✕</button>
            </div>
          ))}
        </div>

        {campaign && <>
          <h5>Steps</h5>
          <ol className="steps">
            {STEPS.map((s, i) => (
              <li key={s.title} className={i === campaign.step ? 'on' : s.goals.every(g => goalMet(campaign, g)) ? 'done' : ''}>
                <button title={s.hint} onClick={() => { update(c => ({ ...c, step: i })); setTab('guide') }}><span>{i !== campaign.step && s.goals.every(g => goalMet(campaign, g)) ? '✓' : i + 1}</span>{s.title}</button>
              </li>
            ))}
          </ol>
          <h5>Uploads <button className="icon" title="Add files" onClick={() => void addSources()}>＋</button></h5>
          {campaign.sources.map((s, i) => (
            <div className="source" key={i}><span title={s.name}>{s.name}</span>
              <button className="icon" onClick={() => update(c => ({ ...c, sources: c.sources.filter((_, j) => j !== i) }), true)}>✕</button>
            </div>
          ))}
        </>}

        <div className="model">
          <h5>Model <button className="icon" title="Refresh" onClick={refreshModels}>↻</button></h5>
          <select value={model} onChange={e => setModel(e.target.value)} disabled={busy}>{models.map(m => <option key={m}>{m}</option>)}</select>
          {modelError && <div className="error">{modelError}</div>}
        </div>
      </aside>

      {!campaign ? <NewCampaign onCreate={create} onRestore={show} ready={!!model} /> : <>
        <main className="map">
          <header>
            <input className="title" value={campaign.title} onChange={e => update(c => ({ ...c, title: e.target.value }))} />
            <div className="row">
              <button onClick={addCard} disabled={!!campaign.pending}>＋ Card</button>
              <button title="Re-arrange cards you have moved, and zoom out to show the whole story"
                onClick={() => { update(autoLayout, true); setFrame(f => f + 1) }} disabled={!campaign.nodes.length || !!campaign.pending}>Tidy layout</button>
              <button disabled={!history.length} onClick={() => { const prev = history.at(-1)!; setHistory(history.slice(0, -1)); update(c => ({ ...prev, chat: c.chat, step: c.step })) }}>Undo</button>
              <button onClick={() => {
                if (!emptyProposal(campaign.pending) && !window.confirm('Suggestions you have not added yet will be left out of the export. Export anyway?')) return
                void api.exportMarkdown(campaign.title, toMarkdown(campaign)).catch(e => setError(errorText(e)))
              }}>Export</button>
            </div>
          </header>
          <div className="canvas">
            <ReactFlowProvider>
              <MapView campaign={campaign} selected={selected} frame={frame}
                onSelect={id => { setSelected(id); if (id) setTab('details') }}
                onMove={(id, x, y) => update(c => ({ ...c, manualLayout: true, nodes: c.nodes.map(n => (n.id === id ? { ...n, x, y } : n)) }))}
                onConnect={(from, to) => update(c => (from === to || c.links.some(l => l.from === from && l.to === to) ? c
                  : { ...c, links: [...c.links, { id: crypto.randomUUID().slice(0, 8), from, to, choice: '' }] }), true)} />
            </ReactFlowProvider>
            {!campaign.nodes.length && !campaign.pending && <div className="map-empty">Story cards appear here: each one is a scene, decision, encounter or ending.</div>}
          </div>
        </main>
        <aside className="panel">
          <nav>
            {(['guide', 'details', 'lore'] as const).map(t => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'guide' ? 'Guide' : t === 'details' ? 'Card' : 'Lore'}</button>)}
          </nav>
          {tab === 'guide' && <Chat campaign={campaign} busy={busy} streaming={streaming} error={error}
            onSend={t => void send(t)} onStop={() => void api.stop()}
            onAccept={() => update(c => (c.pending ? applyProposal(c, c.pending) : c), true)}
            onDiscard={() => update(c => ({ ...c, pending: null }))}
            onToggle={id => update(c => ({ ...c, done: c.done?.includes(id) ? c.done.filter(x => x !== id) : [...(c.done ?? []), id] }))}
            onNext={() => { const step = campaign.step + 1; update(c => ({ ...c, step })); void send(STEPS[step].starter) }} />}
          {tab === 'details' && <Details campaign={campaign} id={selected} update={update} busy={busy} onAsk={t => void send(t)} />}
          {tab === 'lore' && <Lore campaign={campaign} update={update} />}
        </aside>
      </>}
    </div>
  )
}
