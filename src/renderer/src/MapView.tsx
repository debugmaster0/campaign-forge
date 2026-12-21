import { useEffect, useMemo } from 'react'
import { ReactFlow, Background, BackgroundVariant, Controls, MiniMap, Handle, Position, MarkerType, useNodesState, useReactFlow, type Node, type NodeProps, type Edge } from '@xyflow/react'
import type { Campaign, NodeType, StoryNode } from '../../shared/types'
import { applyProposal, NODE_H, NODE_W } from '../../shared/campaign'

export const TYPE_META: Record<NodeType, { label: string; icon: string; color: string }> = {
  scene: { label: 'Scene', icon: '✦', color: '#7aa2f7' },
  decision: { label: 'Decision', icon: '⑂', color: '#e0af68' },
  encounter: { label: 'Encounter', icon: '⚔', color: '#f7768e' },
  ending: { label: 'Ending', icon: '◆', color: '#bb9af7' }
}

type Card = Node<{ node: StoryNode; mark?: 'new' | 'changed' }, 'card'>

function StoryCard({ data, selected }: NodeProps<Card>) {
  const { node, mark } = data
  const meta = TYPE_META[node.type]
  return (
    <div className={`card ${selected ? 'selected' : ''} ${mark ?? ''}`} style={{ '--accent': meta.color, width: NODE_W } as React.CSSProperties}>
      <Handle type="target" position={Position.Top} />
      <div className="card-top">
        <span className="kind">{meta.icon} {meta.label}</span>
        <span>{mark ? <em>{mark === 'new' ? 'Suggested' : 'Edit'}</em> : null} Act {node.act}</span>
      </div>
      <div className="card-title">{node.title || 'Untitled'}</div>
      <div className="card-summary">{node.summary}</div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  )
}
const nodeTypes = { card: StoryCard }

interface Props {
  campaign: Campaign
  selected: string | null
  frame: number
  onSelect(id: string | null): void
  onMove(id: string, x: number, y: number): void
  onConnect(from: string, to: string): void
}

export default function MapView({ campaign, selected, frame, onSelect, onMove, onConnect }: Props) {
  const flow = useReactFlow()
  const preview = useMemo(() => (campaign.pending ? applyProposal(campaign, campaign.pending) : campaign),
    [campaign.nodes, campaign.links, campaign.pending])

  const [nodes, setNodes, onNodesChange] = useNodesState<Card>([])
  useEffect(() => {
    setNodes(prev => preview.nodes.map(n => {
      const old = campaign.nodes.find(o => o.id === n.id) ?? campaign.nodes.find(o => o.title === n.title)
      const mark = !campaign.pending ? undefined : !old ? 'new' as const
        : old.title !== n.title || old.summary !== n.summary || old.type !== n.type || old.act !== n.act ? 'changed' as const : undefined
      // Preview ids are regenerated each time, so key suggested cards by title.
      const id = old ? old.id : `new:${n.title}`
      const before = prev.find(p => p.id === id)
      return { id, type: 'card' as const, measured: before?.measured, position: { x: n.x, y: n.y }, selected: id === selected, draggable: !campaign.pending, data: { node: n, mark } }
    }))
  }, [preview, selected])

  const edges: Edge[] = useMemo(() => {
    const idOf = (id: string) => {
      if (campaign.nodes.some(n => n.id === id)) return id
      return `new:${preview.nodes.find(n => n.id === id)?.title}`
    }
    return preview.links.map(l => {
      const source = idOf(l.from), target = idOf(l.to)
      const isNew = !campaign.links.some(o => o.from === l.from && o.to === l.to)
      const active = selected === source || selected === target
      const color = isNew ? '#73daca' : active ? '#e0af68' : '#4a5170'
      return {
        id: `${source}>${target}`, source, target, label: l.choice || undefined, animated: isNew,
        style: { stroke: color, strokeWidth: active ? 2.5 : 1.8 },
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 18, height: 18 },
        labelBgPadding: [8, 4] as [number, number], labelBgBorderRadius: 10
      }
    })
  }, [preview, selected])

  // Re-frame when the set of cards changes or a different campaign opens.
  const shape = `${campaign.id}:${preview.nodes.map(n => n.title).join('|')}`
  // Frame from the card positions themselves, so cards not yet drawn on screen are included.
  useEffect(() => {
    if (!preview.nodes.length) return
    const xs = preview.nodes.map(n => n.x), ys = preview.nodes.map(n => n.y)
    const w = Math.max(...xs) + NODE_W - Math.min(...xs), h = Math.max(...ys) + NODE_H - Math.min(...ys)
    // A minimum frame stops one or two cards from filling the whole window.
    const width = Math.max(w, 900), height = Math.max(h, 700)
    const t = setTimeout(() => void flow.fitBounds({ x: Math.min(...xs) - (width - w) / 2 - 50, y: Math.min(...ys) - (height - h) / 2 - 50, width: width + 100, height: height + 100 }, { duration: 400 }), 80)
    return () => clearTimeout(t)
  }, [shape, frame])

  return (
    <ReactFlow
      nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange}
      onNodeClick={(_, n) => !n.id.startsWith('new:') && onSelect(n.id)}
      onEdgeClick={(_, e) => !e.source.startsWith('new:') && onSelect(e.source)}
      onPaneClick={() => onSelect(null)}
      onNodeDragStop={(_, n) => onMove(n.id, n.position.x, n.position.y)}
      onConnect={c => !campaign.pending && onConnect(c.source, c.target)}
      deleteKeyCode={null} minZoom={0.15} proOptions={{ hideAttribution: false }}
    >
      <Background variant={BackgroundVariant.Dots} gap={22} size={1.4} color="#2a2f45" />
      <Controls showInteractive={false} />
      <MiniMap pannable zoomable style={{ width: 140, height: 100 }} nodeColor={n => TYPE_META[(n as Card).data.node.type].color} maskColor="rgba(10,12,18,.75)" />
    </ReactFlow>
  )
}
