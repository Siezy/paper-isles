// Quests: a five-step chain that sends the player across every biome, on foot and by both
// vehicles, ending with a full island crossing. Quests are handed out by NPCs (press E),
// tracked in the HUD and finished at landmarks or by collecting shards.
//
// States: 'hidden' (not yet offered) -> 'offered' (dialog seen, objective live) -> 'done'.
// The route is drawn on the map between the quest's target and the player.

import { LANDMARK_RANGE } from './config.js';

export const QUESTS = [
  {
    id: 'q1', npc: 'elder', title: 'Creases of the Foldspire',
    objective: 'Visit the Foldspire Tower',
    hint: 'The tower rises over Foldspire Village — walk to it and press E.',
    target: { x: 1450, y: 1750 }, landmark: 'tower',
    reward: 'Course charted: the Elder marks your map.',
  },
  {
    id: 'q2', npc: 'elder', title: 'Shards in the Deep',
    objective: 'Gather 3 star shards from the Sunken Ruins',
    hint: 'North-west, across the lake. The shards glimmer among the ruins.',
    target: { x: 800, y: 700 }, landmark: 'ruins', need: 3,
    reward: 'The Elder folds you a paper star (+200 crests).',
  },
  {
    id: 'q3', npc: 'monk', title: 'The Peak Shrine',
    objective: 'Carry a shard to the Peak Shrine',
    hint: 'Climb the mountain ridge — slow going, walk the gentle slopes.',
    target: { x: 1150, y: 550 }, landmark: 'shrine',
    reward: 'Brother Valley blesses your boots (+150 crests).',
  },
  {
    id: 'q4', npc: 'sailor', title: 'Light the Gullwing',
    objective: 'Take Captain Crease\'s boat to Gullwing Light and light it',
    hint: 'Board the boat (E) on the southern shore, sail the strait, press E at the lighthouse.',
    target: { x: 3550, y: 2450 }, landmark: 'lighthouse',
    reward: 'The paper sea is lit (+250 crests).',
  },
  {
    id: 'q5', npc: 'kid', title: 'Cross the Isles',
    objective: 'Drive the paper car to the Crane Monument, then visit the Ribbon Bridge',
    hint: 'Find the car east in the sands, drive north-east to the monument, then to the bridge.',
    target: { x: 2250, y: 900 }, landmark: 'bridge', via: { landmark: 'monument', x: 3000, y: 1650 },
    reward: 'WORLD CROSSED — the whole of Paper Isles is yours (+300 crests).',
  },
];

export class QuestLog {
  constructor() {
    this.quests = QUESTS.map((q) => ({ ...q, state: 'hidden', count: 0, progressNote: '' }));
    this.crests = 0;
    this.completed = 0;
    this.visited = new Set();   // landmark ids the player has stood beside
    this.shards = 0;
    this.message = '';
    this.messageTimer = 0;
    this.allDone = false;
  }

  quest(id) { return this.quests.find((q) => q.id === id); }

  /** The live quest (first not done) — drives the HUD tracker and map route. */
  current() { return this.quests.find((q) => q.state === 'offered') || null; }

  /** NPCs hand out quests when talked to; q2 follows q1 from the same NPC. */
  talkTo(npcId) {
    for (const q of this.quests) {
      if (q.npc === npcId && q.state === 'hidden') {
        q.state = 'offered';
        this.say(`${npcId === 'elder' ? 'Elder Origami' : npcName(npcId)}: ${q.title} — ${q.hint}`);
        return q;
      }
    }
    return null;
  }

  say(text) { this.message = text; this.messageTimer = 6; }

  noteVisit(landmarkId, world, player, dt) {
    const q = this.current();
    if (!q) return;
    if (q.state !== 'offered') return;
    if (q.landmark === landmarkId && !this.visited.has(landmarkId)) {
      this.visited.add(landmarkId);
      this._advance(q, world, player);
    } else if (q.via && q.via.landmark === landmarkId && !this.visited.has(landmarkId)) {
      this.visited.add(landmarkId);
      this.say(`Visited ${landmarkName(landmarkId)}. Now on to the ${landmarkName(q.landmark)}!`);
    }
  }

  /** Shards are picked up by pressing E at the ruins while q2 is live. */
  collectShard() {
    const q = this.current();
    if (!q || q.id !== 'q2' || this.shards >= q.need) return false;
    this.shards += 1;
    q.count = this.shards;
    q.progressNote = `shard ${this.shards}/${q.need}`;
    this.say(`Star shard ${this.shards}/${q.need} folded!`);
    if (this.shards >= q.need) this._advance(q, null, null);
    return true;
  }

  _advance(q, world, player) {
    q.state = 'done';
    this.completed += 1;
    const amount = parseInt((q.reward.match(/\+(\d+)/) || [0, 0])[1], 10) || 0;
    this.crests += amount;
    this.say(q.reward);
    if (this.completed >= this.quests.length) this.allDone = true;
  }

  update(dt) { if (this.messageTimer > 0) this.messageTimer -= dt; }
}

export function npcName(id) {
  return { elder: 'Elder Origami', monk: 'Brother Valley', sailor: 'Captain Crease', kid: 'Pip the Folder', farmer: 'Fielda', child: 'Small Square' }[id] || id;
}

export function landmarkName(id) {
  return { tower: 'Foldspire Tower', monument: 'Crane Monument', ruins: 'Sunken Ruins', lighthouse: 'Gullwing Light', shrine: 'Peak Shrine', bridge: 'Ribbon Bridge' }[id] || id;
}
