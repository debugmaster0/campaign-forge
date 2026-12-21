export type NodeType = 'scene' | 'decision' | 'encounter' | 'ending'
export type LoreKind = 'npc' | 'location' | 'faction' | 'item'

export interface StoryNode { id: string; type: NodeType; title: string; summary: string; act: number; details: string; x: number; y: number }
export interface StoryLink { id: string; from: string; to: string; choice: string }
/** parent: id of the larger group or place this belongs to. locked: the DM set the type or parent by hand. */
export interface LoreEntry { id: string; kind: LoreKind; name: string; description: string; parent?: string; locked?: boolean }
export interface Source { name: string; text: string; image?: string }
export interface ChatMessage { role: 'user' | 'assistant'; content: string }

export interface Proposal {
  nodes: Array<{ id: string; type?: NodeType; title: string; summary: string; act?: number }>
  links: Array<{ from: string; to: string; choice: string }>
  lore: Array<{ kind?: LoreKind; name: string; description: string; parent?: string }>
}

export interface Campaign {
  id: string
  title: string
  premise: string
  step: number
  /** Checklist goals ticked by the guide or the DM. */
  done?: string[]
  sources: Source[]
  nodes: StoryNode[]
  links: StoryLink[]
  lore: LoreEntry[]
  chat: ChatMessage[]
  pending: Proposal | null
  manualLayout: boolean
  updatedAt: number
}

export interface CampaignSummary { id: string; title: string; updatedAt: number }
export interface ImportResult { sources: Source[]; errors: string[] }
export interface ChatResult { reply: string; proposal: Proposal; covered: string[]; warning?: string }

export interface Api {
  listModels(): Promise<string[]>
  listCampaigns(): Promise<CampaignSummary[]>
  loadCampaign(id: string): Promise<Campaign>
  saveCampaign(c: Campaign): Promise<void>
  deleteCampaign(id: string): Promise<boolean>
  pickFiles(): Promise<ImportResult>
  importPaths(paths: string[]): Promise<ImportResult>
  pathFor(file: File): string
  chat(model: string, campaign: Campaign, message: string): Promise<ChatResult>
  stop(): Promise<void>
  onDelta(cb: (reply: string) => void): () => void
  exportMarkdown(title: string, markdown: string): Promise<boolean>
}
