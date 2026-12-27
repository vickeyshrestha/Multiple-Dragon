/**
 * The heroes' opening stories as noir graphic novels (shown by graphicNovel.ts).
 * Pictures: public/prologue/<panel>.webp, painted from the game's own art by scratch/paint_prologue.mjs (what is on
 * each is described in scratch/prologue_panels.mjs). Voices: public/audio/prologue/<id>_<line>.m4a, one per line in
 * order, made by scratch/speak_prologue.mjs: run it again after changing a line.
 */
export type NovelHero = 'saroj' | 'kiran' | 'manoj' | 'abhas';
export type NovelSfx = 'phone' | 'thunder' | 'hit' | 'engine' | 'sting' | 'blade' | 'crowd';
export type NovelBed = 'wind' | 'rain';

export interface NovelLine {
  text: string;
  /** 'think' = the narrator's caption box, 'shout' = a speech balloon */
  kind?: 'think' | 'shout';
  /** corner of the panel the box sits in: t(op) / b(ottom) + l(eft) / r(ight) */
  at: 'tl' | 'tr' | 'bl' | 'br';
  /** width of the box in % of the panel */
  w: number;
  /** how the voice should read it, where the spelling would mislead it */
  say?: string;
  sfx?: NovelSfx;
  /** seconds between the sound effect and the voice */
  wait?: number;
}
export interface NovelPanel {
  img: string;
  lines: NovelLine[];
}
export interface NovelPage {
  layout: keyof typeof NOVEL_LAYOUTS;
  panels: NovelPanel[];
}
export interface NovelStory {
  /** the first part of its voice files' names */
  id: string;
  hero: NovelHero;
  part: string;
  title: string;
  bed: NovelBed;
  pages: NovelPage[];
  /** on the button of the last picture (normally BEGIN) */
  last?: string;
}

/** where the panels sit on a 1600 x 900 page: x, y, width, height */
export const NOVEL_LAYOUTS = {
  A: [[40, 36, 980, 450], [1050, 36, 510, 828], [40, 516, 980, 348]],
  B: [[40, 36, 520, 828], [590, 36, 970, 400], [590, 466, 970, 398]],
  C: [[40, 36, 740, 420], [810, 36, 750, 420], [40, 486, 1520, 378]],
  D: [[40, 36, 600, 420], [670, 36, 890, 420], [40, 486, 890, 378], [960, 486, 600, 378]],
} as const;

export const NOVELS: Record<NovelHero, NovelStory> = {
  saroj: {
    id: 'saroj',
    hero: 'saroj',
    part: 'PART ONE',
    title: 'THE MOMO MENACE',
    bed: 'wind',
    pages: [
      {
        layout: 'A',
        panels: [
          { img: 'saroj_1', lines: [{ at: 'tl', w: 54, text: 'Toronto. Three in the morning. The snow came down like the sky was trying to bury the evidence.' }] },
          { img: 'saroj_2', lines: [{ at: 'bl', w: 88, sfx: 'hit', wait: 0.35, text: 'I hit the bag because the bag never asked questions. My double-double had gone cold. So had everything else.' }] },
          { img: 'saroj_3', lines: [{ at: 'br', w: 48, sfx: 'phone', wait: 2.1, text: 'Then the phone rang. Nobody calls at that hour with good news.' }] },
        ],
      },
      {
        layout: 'B',
        panels: [
          { img: 'saroj_4', lines: [{ at: 'tl', w: 88, sfx: 'thunder', wait: 0.7, text: 'Unnati. My ex. Taken off a street in Kathmandu, by men who all wore the same face.', say: 'Unnati. My ex. Taken off a street, in Kathmandu, by men who all wore the same face.' }] },
          { img: 'saroj_5', lines: [
            { at: 'tl', w: 40, text: 'She still had my good olive jacket. The one on my back was a cheap copy.' },
            { at: 'bl', w: 34, text: 'And she still owed me for two plates of buff momos.' },
          ] },
          { img: 'saroj_6', lines: [{ kind: 'shout', at: 'tl', w: 30, sfx: 'hit', wait: 0.3, text: 'Two plates! With EXTRA achar!', say: 'Two plates! With extra achar!' }] },
        ],
      },
      {
        layout: 'C',
        panels: [
          { img: 'saroj_7', lines: [{ at: 'bl', w: 62, text: 'I bought the cheapest ticket money could buy. One way. Middle seat.' }] },
          { img: 'saroj_8', lines: [{ at: 'bl', w: 66, text: 'Kathmandu was waiting for me. The sky was the colour of an old bruise.' }] },
          { img: 'saroj_9', lines: [
            { at: 'tl', w: 28, text: 'They had the girl. They had the jacket. They had an army.' },
            { at: 'br', w: 34, sfx: 'sting', wait: 0.5, text: 'All I had was two fists, and no return ticket.' },
          ] },
        ],
      },
    ],
  },
  kiran: {
    id: 'kiran',
    hero: 'kiran',
    part: 'PART TWO',
    title: 'THE MUAY THAI MENACE',
    bed: 'rain',
    pages: [
      {
        layout: 'A',
        panels: [
          { img: 'kiran_1', lines: [{ at: 'tl', w: 50, text: "Bangkok. It had rained for six weeks. I did not mind. Rain doesn't hit back." }] },
          { img: 'kiran_2', lines: [{ at: 'bl', w: 88, sfx: 'hit', wait: 0.35, text: 'I came to learn Muay Thai. Eight limbs. Eight ways to end a conversation.', say: 'I came to learn moy tie. Eight limbs. Eight ways, to end a conversation.' }] },
          { img: 'kiran_3', lines: [{ at: 'br', w: 44, text: 'I left with iron shins, and a mango sticky rice habit I could not shake.' }] },
        ],
      },
      {
        layout: 'B',
        panels: [
          { img: 'kiran_4', lines: [{ at: 'tl', w: 88, sfx: 'thunder', wait: 0.7, text: 'I stepped off the bus at Ratnapark. Same clock tower. Same mud. Something was wrong with the people.', say: 'I stepped off the bus at Rutna Park. Same clock tower. Same mud. Something was wrong, with the people.' }] },
          { img: 'kiran_5', lines: [{ at: 'tl', w: 40, text: 'Twenty men. Twenty maroon kurtas. One face.' }] },
          { img: 'kiran_6', lines: [{ kind: 'shout', at: 'tl', w: 44, text: 'Either I took too many kicks to the head... or that is the SAME GUY.', say: 'Either I took too many kicks to the head... or, that is the same guy.' }] },
        ],
      },
      {
        layout: 'C',
        panels: [
          { img: 'kiran_7', lines: [{ at: 'tl', w: 66, text: 'They had shut my gym. A man can forgive that. Then I found my evening chiya, dead in the gutter. Still warm.' }] },
          { img: 'kiran_8', lines: [{ at: 'tl', w: 50, text: 'I wrapped my hands slowly. There is a peace in it. Like prayer.' }] },
          { img: 'kiran_9', lines: [
            { at: 'tl', w: 26, text: 'Twenty faces. Eight limbs.' },
            { at: 'br', w: 30, sfx: 'sting', wait: 0.5, text: 'I was never good at maths. I was good at this.' },
          ] },
        ],
      },
    ],
  },
  manoj: {
    id: 'manoj',
    hero: 'manoj',
    part: 'PART THREE',
    title: 'NO CHELSEA ALLOWED',
    bed: 'wind',
    pages: [
      {
        layout: 'A',
        panels: [
          { img: 'manoj_1', lines: [{ at: 'tl', w: 56, text: "Los Angeles. The sun doesn't set here. It just gives up, like a goalkeeper in extra time." }] },
          { img: 'manoj_2', lines: [{ at: 'tl', w: 88, sfx: 'crowd', wait: 1, text: 'Sunday. Liverpool four, nil. For ninety minutes, the world made sense.' }] },
          { img: 'manoj_3', lines: [{ at: 'bl', w: 46, text: 'Then I came home. It was hanging on my wall.' }] },
        ],
      },
      {
        layout: 'D',
        panels: [
          { img: 'manoj_4', lines: [{ at: 'br', w: 58, sfx: 'sting', wait: 0.8, text: 'Blue. The colour of nightmares.' }] },
          { img: 'manoj_5', lines: [{ kind: 'shout', at: 'tl', w: 46, text: 'CHELSEA?! In MY house?!', say: 'Chelsea? In my house?!' }] },
          { img: 'manoj_6', lines: [{ at: 'bl', w: 48, sfx: 'thunder', wait: 0.7, text: 'It had come out of the sky over Kathmandu. It took my brother, Vickey Dai. It gave back copies.', say: 'It had come out of the sky, over Kathmandu. It took my brother, Vicky dye. It gave back copies.' }] },
          { img: 'manoj_7', lines: [{ at: 'bl', w: 78, text: 'And it taught every last one of them to sing for Chelsea.' }] },
        ],
      },
      {
        layout: 'C',
        panels: [
          { img: 'manoj_8', lines: [{ at: 'bl', w: 56, text: 'I walked out in my red shirt. I had not washed it since we last won the league.' }] },
          { img: 'manoj_9', lines: [{ at: 'bl', w: 66, text: 'It was a long flight. The passengers beside me fainted. I told them it was grief.' }] },
          { img: 'manoj_10', lines: [
            { at: 'tl', w: 30, text: 'Somewhere out there was my brother, two hundred times over.' },
            { at: 'br', w: 30, sfx: 'sting', wait: 0.5, text: 'And I had a red card for every one of them.' },
          ] },
        ],
      },
    ],
  },
  abhas: {
    id: 'abhas',
    hero: 'abhas',
    part: 'PART FOUR',
    title: 'THE STOLEN BULLET 350',
    bed: 'rain',
    pages: [
      {
        layout: 'A',
        panels: [
          { img: 'abhas_1', lines: [{ at: 'bl', w: 54, text: 'Thamel, after the rain. The neon bled into the puddles like cheap ink.', say: 'Tummel, after the rain. The neon bled into the puddles, like cheap ink.' }] },
          { img: 'abhas_2', lines: [{ at: 'tl', w: 88, text: 'She was a Bullet 350. Blue. Older than my troubles, and louder.', say: 'She was a Bullet, three fifty. Blue. Older than my troubles, and louder.' }] },
          { img: 'abhas_3', lines: [{ at: 'tr', w: 50, text: 'I had palm leaves on my shirt and not a worry in the world. That was my first mistake.' }] },
        ],
      },
      {
        layout: 'B',
        panels: [
          { img: 'abhas_4', lines: [{ at: 'bl', w: 88, text: 'Two minutes. That is how long it takes to eat half a plate of buff momos.' }] },
          { img: 'abhas_5', lines: [{ at: 'tr', w: 36, sfx: 'engine', wait: 1.5, text: "It is also how long it takes two men with one face to steal another man's heart." }] },
          { img: 'abhas_6', lines: [{ kind: 'shout', at: 'bl', w: 30, sfx: 'thunder', wait: 0.4, text: 'MY BULLET!', say: 'My Bullet!' }] },
        ],
      },
      {
        layout: 'C',
        panels: [
          { img: 'abhas_7', lines: [{ at: 'tl', w: 52, text: 'They left me tyre marks. And the bill.' }] },
          { img: 'abhas_8', lines: [{ at: 'br', w: 62, sfx: 'blade', wait: 0.6, text: 'My grandfather said, never draw the khukuri in anger. My grandfather never owned a Bullet.', say: 'My grandfather said, never draw this blade in anger. My grandfather, never owned a Bullet.' }] },
          { img: 'abhas_9', lines: [
            { at: 'tr', w: 34, text: 'From Kathmandu to Chitwan, I would ask every one of them the same question.' },
            { at: 'br', w: 24, sfx: 'sting', wait: 0.5, text: 'Where. Is. My. Bike.', say: 'Where. Is. My. Bike?' },
          ] },
        ],
      },
    ],
  },
};

/** The game's id for each hero -> their story. */
export const NOVEL_BY_FIGHTER: Record<string, NovelHero> = { saroj: 'saroj', kiran: 'kiran', striker: 'manoj', khukuri: 'abhas' };

export const novelImage = (p: NovelPanel): string => `/prologue/${p.img}.webp`;
export const novelVoice = (id: string, n: number): string => `/audio/prologue/${id}_${String(n + 1).padStart(2, '0')}.m4a`;
export const novelLines = (s: NovelStory): NovelLine[] => s.pages.flatMap((p) => p.panels.flatMap((q) => q.lines));
