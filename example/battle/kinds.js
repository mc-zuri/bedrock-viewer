// The kinds of fighters: their size (half width, height), walk (blocks a second), blows (damage, reach, seconds
// between), health, weight (how little a blow throws them), and what is their own (arrows shot: range; climbing walls;
// flying). names: the entity's, the first a version has.
const HUMAN = { half: 0.3, height: 1.8, speed: 4.3, hp: 20, damage: 5, reach: 1.7, every: 0.9, weight: 1 }
const DEAD = { ...HUMAN, height: 1.9, speed: 3.1, hp: 16, damage: 3, every: 1.2 }
const HORSE = { half: 0.65, height: 1.6, speed: 9, hp: 60, damage: 0, reach: 0, every: 1, weight: 3, step: 1.05, tramples: 7 }

const KINDS = {
  soldier: { ...HUMAN, names: ['player'] },
  archer: { ...HUMAN, names: ['player'], range: 46, shot: 'arrow', every: 1.7, damage: 6 },
  hero: { ...HUMAN, names: ['player'], hp: 60, damage: 9, every: 0.65, speed: 5 },
  villager: { ...HUMAN, names: ['villager_v2', 'villager'], speed: 3.4, damage: 0 },
  child: { ...HUMAN, names: ['villager_v2', 'villager'], half: 0.25, height: 0.95, speed: 3.6, damage: 0 },
  golem: { ...HUMAN, names: ['iron_golem'], half: 0.7, height: 2.9, speed: 3.4, hp: 200, damage: 18, reach: 2.4, every: 1, weight: 6, step: 1.05, lift: 0.55, sweep: 2.6 },
  snowman: { ...HUMAN, names: ['snow_golem'], half: 0.35, range: 20, shot: 'snowball', every: 1.1, damage: 1 },
  wolf: { ...HUMAN, names: ['wolf'], height: 0.85, speed: 8, hp: 20, damage: 5, reach: 1.3, every: 0.7, step: 1.05 },
  horse: { ...HORSE, names: ['horse'] },
  deadhorse: { ...HORSE, names: ['skeleton_horse', 'horse'] },
  ghast: { ...HUMAN, names: ['happy_ghast', 'ghast'], half: 2, height: 4, speed: 7, hp: 200, damage: 0, reach: 0, weight: 20, fly: true },
  allay: { ...HUMAN, names: ['allay', 'parrot'], half: 0.2, height: 0.6, damage: 0, reach: 0, fly: true },
  zombie: { ...DEAD, names: ['zombie'] },
  husk: { ...DEAD, names: ['husk', 'zombie'], hp: 20 },
  drowned: { ...DEAD, names: ['drowned', 'zombie'] },
  skeleton: { ...DEAD, names: ['skeleton'], range: 26, shot: 'arrow', every: 2.2, damage: 3 },
  stray: { ...DEAD, names: ['bogged', 'stray', 'skeleton'], range: 26, shot: 'arrow', every: 2.2, damage: 3 },
  witherling: { ...DEAD, names: ['wither_skeleton', 'skeleton'], height: 2.4, speed: 3.6, hp: 34, damage: 6, reach: 2 },
  spider: { ...DEAD, names: ['spider'], half: 0.65, height: 0.9, speed: 4.6, reach: 1.6, climbs: true, step: 1.05 },
  creeper: { ...DEAD, names: ['creeper'], height: 1.7, speed: 3.8, damage: 0, reach: 0 },
  pillager: { ...HUMAN, names: ['pillager', 'vindicator'], hp: 22, range: 22, shot: 'arrow', every: 2, damage: 4 },
  vindicator: { ...HUMAN, names: ['vindicator', 'zombie'], hp: 26, damage: 7 },
  ravager: { ...HUMAN, names: ['ravager', 'hoglin'], half: 0.95, height: 2.2, speed: 5, hp: 110, damage: 9, reach: 2.4, every: 1.4, weight: 5, step: 1.05, sweep: 2.4, tramples: 4 },
  evoker: { ...HUMAN, names: ['evocation_illager', 'evoker', 'vindicator'], hp: 60, damage: 0, reach: 0 },
  vex: { ...HUMAN, names: ['vex'], half: 0.2, height: 0.8, speed: 9, hp: 10, damage: 2, reach: 1.4, fly: true },
  warden: { ...HUMAN, names: ['warden', 'ravager'], half: 0.45, height: 2.9, speed: 5.4, hp: 1000, damage: 40, reach: 3, every: 0.8, weight: 12, step: 1.05, lift: 0.7, sweep: 3 },
  wither: { ...HUMAN, names: ['wither'], half: 0.5, height: 3.5, speed: 10, hp: 1000, damage: 0, reach: 0, weight: 30, fly: true }
}

module.exports = { KINDS }
