// The words for sounds (Options, Sound, Show Subtitles).

import type { MobVoice, SfxName } from '../engine/Audio';
import { mobLabel } from '../engine/Blocks';
import { m, type Msg } from '../i18n';

/** Subtitle captions per sound effect (UI clicks are deliberately silent). */
export const SFX_CAPTIONS: Partial<Record<SfxName, Msg>> = {
  pop: m('Item picked up'), hurt: m('Player hurts'), hit: m('Something hit'), eat: m('Eating'), burp: m('Burp'),
  doorOpen: m('Door creaks'), doorClose: m('Door closes'), plateOn: m('Pressure plate clicks'), plateOff: m('Pressure plate clicks'),
  explode: m('Explosion'), bow: m('Bow fires'), snap: m('Item breaks'), fuse: m('Fuse hisses'), arrowHit: m('Arrow hits'),
  whoosh: m('Whoosh'), lowdur: m('Tool is wearing out'), thunder: m('Thunder roars'), splash: m('Splash'), hoof: m('Hooves clop'),
  mount: m('Saddle equips'), submerge: m('Splash'), emerge: m('Splash'), chestOpen: m('Chest opens'), chestClose: m('Chest closes'),
  advancement: m('Advancement made'), equip: m('Gear equips'), lavaPop: m('Lava pops'), bubble: m('Bubbles'),
};
/** what a creature's idle sound is called */
export const MOB_VERBS: Record<string, Msg> = {
  zombie: m('{mob} groans'), skeleton: m('{mob} rattles'), spider: m('{mob} hisses'), creeper: m('{mob} crackles'), cow: m('{mob} moos'), pig: m('{mob} oinks'),
  sheep: m('{mob} baas'), chicken: m('{mob} clucks'), wolf: m('{mob} pants'), cat: m('{mob} meows'), horse: m('{mob} neighs'), villager: m('{mob} mumbles'),
  bat: m('{mob} squeaks'), phantom: m('{mob} screeches'), blaze: m('{mob} crackles'), blaze_shoot: m('{mob} spits fire'), emberghast: m('{mob} wails'), cinderling: m('{mob} crackles'), ashstalker: m('{mob} growls'),
  piglin: m('{mob} snorts'), piglin_admire: m('{mob} admires gold'), zombified_piglin: m('{mob} grunts'), hoglin: m('{mob} growls'), strider: m('{mob} warbles'), wither_skeleton: m('{mob} rattles'), magma_cube: m('{mob} squelches'),
  dolphin: m('{mob} clicks'), turtle: m('{mob} chirps'), fox: m('{mob} yips'), deer: m('{mob} grunts'), panda: m('{mob} huffs'), goat: m('{mob} bleats'), polar_bear: m('{mob} growls'), penguin: m('{mob} honks'), duck: m('{mob} quacks'), frog: m('{mob} croaks'),
  hedgehog: m('{mob} snuffles'), red_panda: m('{mob} twitters'), parrot: m('{mob} squawks'), bee: m('{mob} buzzes'), capybara: m('{mob} chirrups'), camel: m('{mob} grumbles'), shroomling: m('{mob} squeaks'), squid: m('{mob} swishes'), glow_squid: m('{mob} swishes'),
  drowned: m('{mob} gurgles'), husk: m('{mob} rasps'), stray: m('{mob} rattles'), slime: m('{mob} squishes'), cave_spider: m('{mob} hisses'), gloomlure: m('{mob} whispers'), stone_guardian: m('{mob} grinds'),
  eaves_ray: m('{mob} swishes'), ink_carp: m('{mob} swishes'), cog_owl: m('{mob} hoots'), cog_owl_call: m('{mob} hoots'), fluffling: m('{mob} squeaks'), fluffcat: m('{mob} meows'), clockwork_cat: m('{mob} meows'), blocklet: m('{mob} clacks'), ash_fox: m('{mob} yips'), whale_calf: m('{mob} wails'),
};

export function mobCaption(kind: string, voice: MobVoice): Msg {
  const verb = voice === 'hurt' ? m('{mob} hurts') : voice === 'death' ? m('{mob} dies') : MOB_VERBS[kind] ?? m('{mob} makes a noise');
  const who = mobLabel(kind.replace(/_(admire|shoot|call|ore)$/, '').replace(/^fluffcat$|^clockwork_cat$/, 'fluffling'));
  return m(verb.t, { mob: m(who.charAt(0).toUpperCase() + who.slice(1)) });
}
