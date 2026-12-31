/**
 * Gibberish "voices" for talking characters (Star Fox-style squad chatter): each hero always has the same voice, in
 * the radio box and in the cutscene conversations; Boss Vickey, Mahanayak and the giant monster have their own.
 */
const R = '/audio/radio/';
/** hero voices by fighter id */
export const HERO_VOICE: Record<string, string> = {
  saroj: `${R}gibberish3.mp3`,
  striker: `${R}gibberish1.mp3`, // Manoj: chipmunk telephone
  kiran: `${R}gibberish4.mp3`,
  khukuri: `${R}gibberish2.mp3`, // Abhas: chipmunk telephone 2
};
const NAME_VOICE: Array<[RegExp, string | null]> = [
  [/^SAROJ\b/, HERO_VOICE.saroj],
  [/^MANOJ\b/, HERO_VOICE.striker],
  [/^KIRAN\b/, HERO_VOICE.kiran],
  [/^ABHAS\b/, HERO_VOICE.khukuri],
  [/VICKEY/, `${R}vickey.mp3`], // Boss Vickey (clone / twin): angry gibberish in the conversations (no voice lines in the fights)
  [/MAHANAYAK|RAJESH/, `${R}mahanayak.mp3`],
  [/GIANT MONSTER/, `${R}monster.mp3`],
];
const PORTRAIT_VOICE: Record<string, string> = { ...HERO_VOICE, mahanayak: `${R}mahanayak.mp3` };

/** the voice for a speaker, by the name on the line (then the portrait file); null = no voice */
export function speakerVoice(name: string | null | undefined, portrait?: string | null): string | null {
  const n = (name ?? '').toUpperCase().trim();
  for (const [re, v] of NAME_VOICE) if (re.test(n)) return v;
  const m = /portraits\/(\w+)\./.exec(portrait ?? '');
  return (m && PORTRAIT_VOICE[m[1]]) || null;
}
