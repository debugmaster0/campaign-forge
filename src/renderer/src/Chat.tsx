import { useEffect, useRef, useState } from 'react'
import type { Campaign } from '../../shared/types'
import { STEPS, goalMet } from '../../shared/steps'
import { emptyProposal } from '../../shared/campaign'

// Models like to bold names; show that instead of raw asterisks.
const rich = (text: string) => text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))

const hintFor = (left: number) => (left ? 'You can move on now and come back later' : '')

interface Props {
  campaign: Campaign
  busy: boolean
  streaming: string
  error: string
  onSend(text: string): void
  onStop(): void
  onAccept(): void
  onDiscard(): void
  onNext(): void
  onToggle(goal: string): void
}

export default function Chat({ campaign, busy, streaming, error, onSend, onStop, onAccept, onDiscard, onNext, onToggle }: Props) {
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)
  // Braces matter: newer Chromium returns a promise here, which React would treat as a cleanup function.
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [campaign.chat.length, streaming, campaign.pending, error])

  const step = STEPS[campaign.step]
  const p = campaign.pending
  const send = (value: string) => {
    if (!value.trim() || busy) return
    onSend(value.trim())
    setText('')
  }

  const todo = step.goals.find(g => !goalMet(campaign, g))
  const left = step.goals.filter(g => !goalMet(campaign, g)).length
  const next = STEPS[campaign.step + 1]

  return (
    <div className="chat">
      <div className={`guide ${left ? '' : 'ready'}`}>
        <div className="row end"><strong>Step {campaign.step + 1} of {STEPS.length}: {step.title}</strong><span className="muted">{left ? `${left} to go` : 'Ready ✓'}</span></div>
        <div className="muted">{step.about}</div>
        <ul>
          {step.goals.map(g => {
            const met = goalMet(campaign, g)
            return (
              <li key={g.id} className={met ? 'met' : ''}>
                <button disabled={!!g.met} title={g.met ? 'Ticks itself as you add to the campaign' : 'Click to tick or untick'} onClick={() => onToggle(g.id)}>{met ? '✓' : ''}</button>
                {g.label}
              </li>
            )
          })}
        </ul>
        <div className="now">
          {!emptyProposal(p) ? 'Add or discard the suggested changes to continue.'
            : todo ? <><b>Now:</b> {todo.ask}</>
            : next ? 'This step is done. Press the button to continue.' : 'Your campaign is ready. Press Export to save it.'}
        </div>
        {next && (
          <button className={left ? 'next' : 'primary'} disabled={busy || !emptyProposal(p)} title={emptyProposal(p) ? hintFor(left) : 'Add or discard the suggestions first'} onClick={onNext}>
            {left ? 'Skip to ' : 'Next step: '}{next.title} →
          </button>
        )}
      </div>
      <div className="messages">
        {campaign.chat.map((m, i) => <div key={i} className={`msg ${m.role}`}>{rich(m.content)}</div>)}
        {busy && <div className="msg assistant">{streaming ? rich(streaming) : <span className="dots"><i /><i /><i /></span>}</div>}
        {!busy && !emptyProposal(p) && (
          <div className="proposal">
            <strong>Suggested changes</strong>
            <ul>
              {p!.nodes.filter(n => !campaign.nodes.some(x => (x.id === n.id || x.title === n.title) && x.title === (n.title || x.title) && x.summary === (n.summary || x.summary))).map((n, i) => <li key={`n${i}`}><b>Card</b> {n.title || campaign.nodes.find(x => x.id === n.id)?.title || n.id}</li>)}
              {p!.links.length > 0 && <li><b>Paths</b> {p!.links.length} connection{p!.links.length > 1 ? 's' : ''}</li>}
              {p!.lore.map((e, i) => <li key={`l${i}`} title={e.description}><b>{e.kind}</b> {e.name}{e.parent ? <span className="muted"> in {e.parent}</span> : null}</li>)}
            </ul>
            <div className="row">
              <button className="primary" onClick={onAccept}>Add to campaign</button>
              <button onClick={onDiscard}>Discard</button>
            </div>
          </div>
        )}
        {error && <div className="error">{error}</div>}
        <div ref={end} />
      </div>
      <div className="composer">
        {!busy && left > 0 && <button className="starter" onClick={() => send(step.starter)}>✦ {step.starter}</button>}
        {!busy && left > 0 && <button className="next" onClick={() => send("I'm not sure. Suggest a few options for what is still needed and recommend one.")}>I'm not sure, suggest options</button>}
        <textarea
          value={text} placeholder={`Talk through the ${step.title.toLowerCase()} step…`} rows={3}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text) } }}
        />
        <div className="row end">
          <span className="muted">Shift+Enter for a new line</span>
          {busy ? <button onClick={onStop}>Stop</button> : <button className="primary" onClick={() => send(text)} disabled={!text.trim()}>Send</button>}
        </div>
      </div>
    </div>
  )
}
