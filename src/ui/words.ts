// Sentences and names used in more than one place. No browser code.
import { WEAPON_INFO, ITEM_NAME, isWeapon, type ItemId, type WeaponClass } from '../shared/items.ts';
import type { Difficulty, Pawn, SimEvent } from '../shared/types.ts';
import type { Settings } from '../shared/view.ts';
export const CLASS_NAME: Record<WeaponClass, string> = { pistol: 'Pistol', smg: 'Submachine gun', shotgun: 'Shotgun', rifle: 'Assault rifle', marksman: 'Marksman rifle', sniper: 'Sniper rifle' };
type How = Extract<SimEvent, { k: 'out' }>['how'];
/** Between two names, or after one. */
export function outText(how: How, by: boolean): string { switch (how) { case 'zone': return by ? 'left outside' : 'was caught outside the circle'; case 'fall': return by ? 'knocked off' : 'fell'; case 'drown': return by ? 'drowned' : 'ran out of breath'; case 'vehicle': return by ? 'ran over' : 'crashed'; case 'melee': return by ? 'knocked out' : 'went out'; case 'explosion': return by ? 'blew up' : 'was in the wrong place'; default: return by ? 'took out' : 'went out'; } }
/** The whole story, for the player who has just gone out. */
export function outStory(e: Extract<SimEvent, { k: 'out' }>, by: string | null): string {
  if (!by) return { zone: 'The circle caught you', fall: 'You fell too far', drown: 'You ran out of breath', vehicle: 'You crashed', explosion: 'You stood too close to a blast', frag: 'Your own grenade got you' }[e.how as 'zone'] ?? 'You are out';
  if (e.how === 'melee') return `${by} knocked you out by hand`;
  const what = (e.how as string) in ITEM_NAME ? isWeapon(e.how as ItemId) ? ` with a ${WEAPON_INFO[e.how as 'falcon'].name}` : e.how === 'frag' ? ' with a grenade' : '' : ''; return `${by} got you${what}${e.head ? ', in the head' : ''}${e.distance > 8 ? `, from ${Math.round(e.distance)} m` : ''}`;
}
export function heldName(p: Pawn): string { const w = p.held >= 0 && p.held < 3 ? p.inv.weapons[p.held as 0] : null; return w ? WEAPON_INFO[w.id].name : p.held === 3 ? 'Frag grenade' : p.held === 4 ? 'Smoke grenade' : 'Empty hands'; }
export const LEVEL: Record<Difficulty, [string, string]> = {
  recruit: ['Recruit', 'They notice you late, aim loosely and give you time to answer.'],
  regular: ['Regular', 'A fair fight. They loot, move and shoot back, and they do make mistakes.'],
  veteran: ['Veteran', 'They hit what they aim at, use cover and smoke, and come after you.'],
  elite: ['Elite', 'Fast, accurate and patient. One mistake is usually enough.'],
};
export const TIME_NAME: Record<Settings['time'], [string, string]> = { random: ['Surprise me', 'Starts at any hour, and the day moves on'], cycle: ['Day and night', 'The day moves on while you play'], morning: ['Morning', 'Long shadows, clear air'], day: ['Midday', 'Bright, with nowhere to hide'], golden: ['Golden hour', 'Low warm sun in the west'], dusk: ['Dusk', 'The light is going'], night: ['Night', 'Moonlight and torches'] };
