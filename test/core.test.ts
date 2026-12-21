import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyProposal, cleanProposal, fromMarkdown, newCampaign, toMarkdown } from '../src/shared/campaign.ts'
import { partialReply, systemPrompt, SOURCE_BUDGET } from '../src/main/prompt.ts'

const first = cleanProposal({
  nodes: [{ id: 'new1', type: 'scene', title: 'The Harbor', summary: 'Fog.', act: 1 }, { id: 'new2', type: 'bogus', title: 'The Vault', summary: 'Dark.', act: 2 }],
  links: [{ from: 'new1', to: 'new2', choice: 'Sneak in' }, { from: 'new1', to: 'ghost', choice: 'x' }],
  lore: [{ kind: 'npc', name: 'Vex', description: 'A fence.' }]
})

test('suggestions become linked, laid-out cards', () => {
  const c = applyProposal(newCampaign('T', 'P'), first)
  assert.equal(c.nodes.length, 2)
  assert.equal(c.nodes[1].type, 'scene')
  assert.equal(c.links.length, 1)
  assert.ok(c.nodes[1].y > c.nodes[0].y)
  assert.match(toMarkdown(c), /Sneak in → \*\*The Vault\*\*/)
})

test('updates reuse cards and keep a hand-made layout', () => {
  let c = applyProposal(newCampaign('T', 'P'), first)
  c = { ...c, manualLayout: true, nodes: c.nodes.map(n => ({ ...n, x: 500 })) }
  const next = applyProposal(c, cleanProposal({
    nodes: [{ id: c.nodes[0].id, title: 'The Harbor', summary: 'Burning.' }, { id: 'new1', title: 'Escape', act: 2 }],
    links: [{ from: 'the harbor', to: 'new1', choice: 'Flee' }],
    lore: [{ name: 'vex', description: 'Betrayer.' }]
  }))
  assert.equal(next.nodes.length, 3)
  assert.equal(next.nodes[0].summary, 'Burning.')
  assert.equal(next.nodes[0].x, 500)
  assert.equal(next.links.length, 2)
  assert.equal(next.lore.length, 1)
})

test('reply text is readable while JSON is still streaming', () => {
  assert.equal(partialReply('{"rep'), '')
  assert.equal(partialReply('{"reply": "Hi\\nthe \\"Crown\\" \\u00'), 'Hi\nthe "Crown" ')
  assert.equal(partialReply('{"reply":"Done","nodes":[]}'), 'Done')
})

test('long uploads are trimmed and flagged', () => {
  const c = { ...newCampaign('T', 'P'), sources: [{ name: 'a.txt', text: 'x'.repeat(SOURCE_BUDGET + 10) }] }
  assert.equal(systemPrompt(c).truncated, true)
})

test('a card without a title or type is kept, and updates do not reset fields', () => {
  const c = applyProposal(newCampaign('T', 'P'), cleanProposal({ nodes: [{ id: 'ysolde_path', act: 2 }] }))
  assert.equal(c.nodes[0].title, 'Ysolde path')
  const next = applyProposal({ ...c, nodes: [{ ...c.nodes[0], type: 'ending' }] }, cleanProposal({ nodes: [{ id: c.nodes[0].id, summary: 'S' }] }))
  assert.deepEqual([next.nodes[0].type, next.nodes[0].act], ['ending', 2])
})

test('sub-factions nest, and a type set by the DM is not overwritten', () => {
  let c = applyProposal(newCampaign('T', 'P'), cleanProposal({ lore: [
    { kind: 'faction', name: 'The Inquisition', parent: 'The Church' },
    { kind: 'faction', name: 'The Church', parent: 'The Inquisition' }
  ] }))
  const [inquisition, church] = c.lore
  assert.equal(inquisition.parent, church.id)
  assert.equal(church.parent, undefined)
  assert.match(toMarkdown(c), /- \*\*The Church\*\*: \n  - \*\*The Inquisition\*\*/)
  c = { ...c, lore: c.lore.map(e => ({ ...e, locked: true })) }
  const next = applyProposal(c, cleanProposal({ lore: [{ kind: 'location', name: 'The Inquisition' }] }))
  assert.equal(next.lore[0].kind, 'faction')
})

test('an export restores the same campaign, and other documents are left alone', () => {
  let c = applyProposal(newCampaign('Round Trip', 'A premise.\n\nIn two parts.'), cleanProposal({
    nodes: [{ id: 'a', type: 'decision', title: 'The Gate (north)', summary: 'Choose.', act: 1 }, { id: 'b', type: 'ending', title: 'Home', summary: '', act: 3 }],
    links: [{ from: 'a', to: 'b', choice: '' }],
    lore: [{ kind: 'faction', name: 'Church', description: 'Old.' }, { kind: 'faction', name: 'Inquisition', description: 'Two\nlines.', parent: 'Church' }]
  }))
  c = { ...c, step: 4, manualLayout: true, nodes: c.nodes.map((n, i) => ({ ...n, x: 111 * i, y: -40, details: i ? 'Only notes --> here.' : 'DC 15.\n\nSecret.' })) }
  const back = fromMarkdown(toMarkdown(c))!
  assert.equal(toMarkdown(back), toMarkdown(c))
  assert.deepEqual(back.nodes.map(n => [n.summary, n.details, n.x, n.y]), c.nodes.map(n => [n.summary, n.details, n.x, n.y]))
  assert.equal(fromMarkdown('# Notes\n\n## Act 1\n\nJust my own outline.'), null)
})
