import type { Campaign, LoreKind, NodeType } from './types.ts'

/** A goal without "met" cannot be read from the data: the guide (or the DM) ticks it. */
export interface Goal { id: string; label: string; ask: string; met?(c: Campaign): boolean }
export interface Step { title: string; hint: string; about: string; starter: string; goals: Goal[] }

const lore = (c: Campaign, kind: LoreKind) => c.lore.filter(e => e.kind === kind).length
const cards = (c: Campaign, type: NodeType) => c.nodes.filter(n => n.type === type).length
const forks = (c: Campaign) => c.nodes.filter(n => c.links.filter(l => l.from === n.id).length > 1).length

export const STEPS: Step[] = [
  { title: 'Foundation', hint: 'Tone, setting, party level and the central conflict', about: 'Decide what kind of game this is. A sentence for each is plenty.',
    starter: 'Look at my idea and ask me what you need to know to lay the foundation.',
    goals: [
      { id: 'tone', label: 'The mood: grim, heroic, funny, mysterious…', ask: 'What mood do you want? Type it below, for example: "grim and mysterious".' },
      { id: 'setting', label: 'Where it takes place', ask: 'Where does it happen? Name or describe the place.' },
      { id: 'conflict', label: 'The main problem the players face', ask: 'What must the players do or stop?' },
      { id: 'party', label: 'How many players and their starting level', ask: 'How many players, and what level? For example: "4 players, level 3".' }
    ] },
  { title: 'World', hint: 'Places and factions that drive the conflict', about: 'Give the players places to go and groups to deal with.',
    starter: 'Propose the key locations and factions for this campaign.',
    goals: [
      { id: 'places', label: 'At least 2 places', ask: 'Press the gold ✦ suggestion below, then add the places you like.', met: c => lore(c, 'location') >= 2 },
      { id: 'factions', label: 'At least 2 factions', ask: 'Ask for factions below, for example "Who else wants power here?"', met: c => lore(c, 'faction') >= 2 }
    ] },
  { title: 'Cast', hint: 'Villains, allies and their motives', about: 'Create the characters you will play: a villain, allies and troublemakers.',
    starter: 'Propose the main villain and a handful of memorable NPCs.',
    goals: [{ id: 'people', label: 'At least 3 people, including a villain', ask: 'Press the gold ✦ suggestion below, then add the people you like.', met: c => lore(c, 'npc') >= 3 }] },
  { title: 'Story spine', hint: 'The main beats across three acts', about: 'Sketch the beginning, middle and end. Each card is something that happens in play.',
    starter: 'Lay out the main story spine across three acts as connected scenes.',
    goals: [1, 2, 3].map(act => ({ id: `act${act}`, ask: `Ask below for the ${['beginning', 'middle', 'end'][act - 1]} of the story (act ${act}), then add the cards.`, label: `A scene in act ${act} (${['beginning', 'middle', 'end'][act - 1]})`, met: (c: Campaign) => c.nodes.some(n => n.act === act) })) },
  { title: 'Branches', hint: 'Player choices and their consequences', about: 'Add choices, so what the players decide changes the story. Click a card and use "Branch from here".',
    starter: 'Find the most interesting moment in the story and add a meaningful branch.',
    goals: [
      { id: 'forks', label: 'At least 2 moments where the story splits', ask: 'Click a card on the map, then press "Branch from here".', met: c => forks(c) >= 2 },
      { id: 'endings', label: 'At least 2 possible endings', ask: 'Ask below: "Suggest two different endings".', met: c => cards(c, 'ending') >= 2 }
    ] },
  { title: 'Encounters', hint: 'Fights, puzzles, social challenges and rewards', about: 'Add the challenges players solve: fights, puzzles and tense conversations.',
    starter: 'Suggest encounters and rewards that fit the current scenes.',
    goals: [
      { id: 'encounters', label: 'At least 3 encounter cards', ask: 'Press the gold ✦ suggestion below, then add what you like.', met: c => cards(c, 'encounter') >= 3 },
      { id: 'rewards', label: 'At least 1 item as a reward', ask: 'Ask below: "Suggest a reward for the players".', met: c => lore(c, 'item') >= 1 }
    ] },
  { title: 'Session prep', hint: 'Ready the first session for the table', about: 'Get ready to play. Then press Export to save your notes.',
    starter: 'Help me prepare the first session: opening scene, hooks and likely player choices.',
    goals: [{ id: 'notes', label: 'DM notes on your opening card (click it, then "Flesh out")', ask: 'Click your first card, press "Flesh out", and paste what you want to keep into DM notes.', met: c => c.nodes.some(n => n.act === 1 && n.details.trim() && !c.links.some(l => l.to === n.id)) }] }
]

export const goalMet = (c: Campaign, g: Goal) => (g.met ? g.met(c) : !!c.done?.includes(g.id))
