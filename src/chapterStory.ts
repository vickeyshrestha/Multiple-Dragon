/**
 * The graphic-novel pages between the stages and at the end of the game (shown by graphicNovel.ts, like the prologues in
 * prologueStory.ts): one page before every stage, the story of the three thieves behind it all once they are beaten,
 * and an ending for each hero. Player 1's hero tells them, in his own voice, with pictures and lines of his own in between.
 * Pictures: scratch/chapter_panels.mjs, painted by scratch/paint_prologue.mjs. Voices: public/audio/prologue/<id>_<line>.m4a,
 * made by scratch/speak_prologue.mjs: run it again after changing a line.
 */
import type { NovelBed, NovelHero, NovelLine, NovelPage, NovelPanel, NovelStory } from './prologueStory';

export type ChapterStage = '1-2' | '2-1' | '2-2' | '3-1' | '3-2' | '4' | '5';
export const CHAPTER_STAGES: ChapterStage[] = ['1-2', '2-1', '2-2', '3-1', '3-2', '4', '5'];

/** `text` or [text, how the voice should read it] */
type Say = string | [string, string];
type Own = Record<NovelHero, Say>;
const line = (t: Say, at: NovelLine['at'], w: number, more: Partial<NovelLine> = {}): NovelLine =>
  typeof t === 'string' ? { text: t, at, w, ...more } : { text: t[0], say: t[1], at, w, ...more };
const pic = (img: string, ...lines: NovelLine[]): NovelPanel => ({ img, lines });

interface Chapter {
  part: string;
  title: string;
  bed: NovelBed;
  page: (hero: NovelHero, own: Say) => NovelPage;
  own: Own;
}

const CHAPTERS: Record<ChapterStage, Chapter> = {
  '1-2': {
    part: 'STAGE 1-2',
    title: 'PURSUIT OF ANSWER',
    bed: 'wind',
    own: {
      saroj: ['I get sick on the bus to Bhaktapur. Now I was going to chase a flying saucer.', 'I get sick on the bus to Bucktapoor. Now I was going to chase a flying saucer.'],
      kiran: 'My trainer said, always close the distance. He never said how much distance.',
      manoj: 'Somebody in that machine knew where my brother was. We were going into extra time.',
      abhas: 'It was no Bullet. No thump. No soul. But it would do two thousand kilometres an hour.',
    },
    page: (h, own) => ({
      layout: 'A',
      panels: [
        pic('c12_1', line(["He wore Vickey Dai's face. Then it melted off him, green, all over the old stones.", "He wore Vicky dye's face. Then it melted off him, green, all over the old stones."], 'tl', 46, { sfx: 'thunder', wait: 0.7 })),
        pic(`c12_2_${h}`, line(own, 'bl', 88)),
        pic('c12_3', line('An army pilot had left his keys in the cockpit. Some mistakes are invitations.', 'tl', 40, { sfx: 'engine', wait: 1.2 }), line('They had a saucer. I had one tank of fuel, and a lot of questions.', 'br', 40)),
      ],
    }),
  },
  '2-1': {
    part: 'STAGE 2-1',
    title: 'RAIN ON THE LAKE',
    bed: 'rain',
    own: {
      saroj: ['Unnati was somewhere in this town, eating momos in my jacket. I could almost smell the achar.', 'Unnati was somewhere in this town, eating momos, in my jacket. I could almost smell the achar.'],
      kiran: 'My shins ached. My chiya was cold. The whole lakeside smelled of wet dog, and trouble.',
      manoj: ['Another town, another Vickey. This one was humming the Chelsea anthem. I rolled up my sleeves.', 'Another town, another Vicky. This one was humming the Chelsea anthem. I rolled up my sleeves.'],
      abhas: 'I listened for one sound under the rain. The thump of a Bullet. All I heard was footsteps.',
    },
    page: (h, own) => ({
      layout: 'B',
      panels: [
        pic(`c21_1_${h}`, line(own, 'tl', 88)),
        pic('c21_2', line('The saucer had gone down over Pokhara. It was raining. In my line of work, it is always raining.', 'tl', 44, { sfx: 'thunder', wait: 0.7 })),
        pic('c21_3', line('Every thug I put down had the same thing in his pocket. New notes, in a government envelope.', 'tl', 46), line('Somebody important was paying for all this.', 'br', 36, { sfx: 'sting', wait: 0.5 })),
      ],
    }),
  },
  '2-2': {
    part: 'STAGE 2-2',
    title: "FISHTAIL'S BLINDSPOT",
    bed: 'rain',
    own: {
      saroj: 'I told them I had only ever fought a punching bag. They said the jungle hits softer. They lied.',
      kiran: 'Eight limbs. Now I had a ninth, and it was loaded.',
      manoj: 'A counter attack. Every man forward. The trouble was, I was every man.',
      abhas: 'Grandfather would have shaken his head at a gun. Then he would have told me to aim lower.',
    },
    page: (h, own) => ({
      layout: 'C',
      panels: [
        pic('c22_1', line('Behind Fishtail there is a valley that is not on any map. Somebody was paid to leave it off.', 'tl', 62)),
        pic('c22_2', line('Things from the sky had dug in there. A whole camp, on land that belonged to nobody. On paper.', 'tl', 44, { sfx: 'thunder', wait: 0.6 })),
        pic(`c22_3_${h}`, line('The police gave me a rifle, and two minutes to learn it.', 'tl', 28), line(own, 'br', 32, { sfx: 'sting', wait: 0.5 })),
      ],
    }),
  },
  '3-1': {
    part: 'STAGE 3-1',
    title: 'THE FIFTH FLOOR',
    bed: 'rain',
    own: {
      saroj: 'My jacket was up there, on a hook in the VIP room. So was the next man with that face.',
      kiran: 'They were washing dirty money in good chiya. I have forgiven many things. Not that.',
      manoj: 'Clone number three. A hat-trick, if you like that kind of thing. I like that kind of thing.',
      abhas: 'There was nothing of mine to park outside. That still hurt.',
    },
    page: (h, own) => ({
      layout: 'B',
      panels: [
        pic('c31_1', line(['Ciya Cafe. Five floors, one elevator, and a light at the top that never went out.', 'Cheeya Cafe. Five floors, one elevator, and a light at the top, that never went out.'], 'tl', 88)),
        pic('c31_2', line('The tea was terrible. Nobody came for the tea.', 'tl', 40), line('They went upstairs with heavy bags. They came down without them.', 'br', 44)),
        pic(`c31_3_${h}`, line(own, 'tl', 48), line('I pressed five.', 'br', 24, { sfx: 'sting', wait: 0.5 })),
      ],
    }),
  },
  '3-2': {
    part: 'STAGE 3-2',
    title: 'TERAI PURSUIT',
    bed: 'wind',
    own: {
      saroj: 'My second time in a cockpit. I still had not found the seat belt.',
      kiran: 'My trainer made us do roadwork at dawn. Nobody told him about this road.',
      manoj: 'Two up, away from home. That is when a team gets careless. I did not.',
      abhas: 'Flat land. Empty sky. Sunset. It was made for a Bullet, and I was in the wrong machine.',
    },
    page: (h, own) => ({
      layout: 'A',
      panels: [
        pic('c32_1', line('On the roof I found a ledger. Bridges. Roads. Hospitals. All of them paid for. None of them built.', 'tl', 50)),
        pic('c32_2', line('There were three signatures at the bottom. The ink said, men of the people.', 'tl', 88, { sfx: 'sting', wait: 0.5 })),
        pic(`c32_3_${h}`, line('The bagmen ran south with the rest of the money. I took the jet.', 'tl', 31, { sfx: 'engine', wait: 1.2 }), line(own, 'br', 42)),
      ],
    }),
  },
  '4': {
    part: 'STAGE 4',
    title: 'FORTY DEGREES',
    bed: 'wind',
    own: {
      saroj: 'I had come dressed for Toronto. Even my sweat was sweating.',
      kiran: 'In Bangkok they run in this heat for fun. I never met one who was having any.',
      manoj: 'No water break. No substitutes. And somewhere behind me, a rhino was warming up.',
      abhas: 'There were tyre tracks in the mud, leaning a little to the left. I would know that wobble anywhere.',
    },
    page: (h, own) => ({
      layout: 'B',
      panels: [
        pic(`c4_1_${h}`, line(own, 'tl', 88)),
        pic('c4_2', line('Chitwan. Forty degrees in the shade, and somebody had sold the shade.', 'tl', 44)),
        pic('c4_3', line('They had promised the village a bridge. The village got a river with teeth.', 'tl', 44), line('And at the end of the road stood a legend, who wanted to know if I was worth his time.', 'br', 46, { sfx: 'sting', wait: 0.5 })),
      ],
    }),
  },
  '5': {
    part: 'FINAL STAGE',
    title: 'THE END OF THE ROAD',
    bed: 'wind',
    own: {
      saroj: 'I zipped up a jacket that was not mine, and I started to climb.',
      kiran: 'My hands were too cold to wrap. I went up anyway.',
      manoj: 'Injury time. The last attack. You do not pass it back now.',
      abhas: 'The blade was cold enough to burn. Good. It was not there to be touched.',
    },
    page: (h, own) => ({
      layout: 'C',
      panels: [
        pic('c5_1', line(['Mustang. The air up here is thin. So are the excuses.', 'Moostang. The air up here is thin. So are the excuses.'], 'tl', 60)),
        pic('c5_2', line('The old man pointed at the mountain. Three rich men had gone in under it, he said. The treasury went in with them.', 'bl', 70)),
        pic(`c5_3_${h}`, line('Every envelope. Every clone. Every lie. It all ran uphill, to one cold door.', 'tl', 32), line(own, 'br', 30, { sfx: 'sting', wait: 0.5 })),
      ],
    }),
  },
};

/** The page before a stage, told by this hero. (Stage 1-1 opens with his prologue instead.) */
export function stageChapter(stage: ChapterStage, hero: NovelHero): NovelStory {
  const c = CHAPTERS[stage];
  return { id: `c${stage.replace('-', '')}_${hero}`, hero, part: c.part, title: c.title, bed: c.bed, pages: [c.page(hero, c.own[hero])] };
}

// ------------------------------------------------------------------------------------------------- the end of the game

/** The three cave bosses, once the saucer has them. All three are invented, and so is everything they stole. */
const THIEVES: NovelPage[] = [
  {
    layout: 'B',
    panels: [
      pic('end_1', line('Broccoli. He had been Prime Minister. He ran the country like a corner shop, and he never took his hand out of the till.', 'tl', 88)),
      pic('end_2', line('A road cost one envelope. A hospital cost two. The truth was not for sale. He had it shredded.', 'tl', 46)),
      pic('end_3', line('Then the students came out into the street, with schoolbags, and hand painted signs.', 'tl', 44, { sfx: 'crowd', wait: 1 }), line('He left by the back door. He took the door.', 'br', 34)),
    ],
  },
  {
    layout: 'A',
    panels: [
      pic('end_4', line('Wakanda. He swore he would burn every big chair in the country. Then he sat down in one. It was comfortable.', 'tl', 50)),
      pic('end_5', line('He took one handful from every sack of rice. By winter he had a mountain, and he charged the hungry to look at it.', 'tl', 88)),
      pic('end_6', line("He did build one bridge. It began nowhere, and it ended in his brother-in-law's garden.", 'br', 46)),
    ],
  },
  {
    layout: 'C',
    panels: [
      pic('end_7', line(['Bear Bahadur Bazooka. Every time they threw him out, he came back. Every time, he was hungrier.', 'Bear Bahadoor Bazooka. Every time they threw him out, he came back. Every time, he was hungrier.'], 'tl', 66)),
      pic('end_8', line('He sold the same airport three times. The planes are still looking for it.', 'tl', 62, { sfx: 'engine', wait: 1.2 })),
      pic('end_9', line('By day the three of them hated each other. It was in all the papers.', 'tl', 28), line('By night they shared one table. The table was Nepal.', 'br', 28, { sfx: 'sting', wait: 0.5 })),
    ],
  },
  {
    layout: 'D',
    panels: [
      pic('end_10', line('The clones were their idea. Why win an election, when you can print a crowd?', 'tl', 82)),
      pic('end_11', line('The aliens did the printing. They only wanted a quiet place to park. Then they saw the bribes they were expected to pay.', 'tl', 52)),
      pic('end_12', line('So they did what no court had ever managed. They collected.', 'tl', 44, { sfx: 'thunder', wait: 0.7 })),
      pic('end_13', line('No trial. No speeches. Three heavy shadows, going up in a blue light. I did not wave.', 'bl', 84)),
    ],
  },
];

const EPILOGUES: Record<NovelHero, Omit<NovelStory, 'id' | 'hero'>> = {
  // sad: he finds her, happy without him
  saroj: {
    part: 'EPILOGUE',
    title: 'TABLE FOR ONE',
    bed: 'rain',
    pages: [
      {
        layout: 'A',
        panels: [
          pic('fin_saroj_1', line('I found her in Pokhara. It was not hard. She was the only one on the lakeside who was laughing.', 'tl', 48)),
          pic('fin_saroj_2', line('Unnati. Married, one month. A red sari, and gold at the throat. Nobody had ever kidnapped her. She had only left.', 'bl', 88)),
          pic('fin_saroj_3', line('I stood across the road, in the rain, wearing the bruises of five cities. I had a speech ready.', 'tl', 40), line('I gave it to a stray dog. He was kind about it.', 'tr', 32)),
        ],
      },
      {
        layout: 'C',
        panels: [
          pic('fin_saroj_4', line('She had left something for me at the counter. My olive jacket. Washed. Folded.', 'tl', 62)),
          pic('fin_saroj_5', line('In the pocket was the money for two plates of buff momos. We were even. That was the worst part.', 'tl', 66)),
          pic('fin_saroj_6', line('I ordered both plates.', 'tl', 22), line('I ate one. I let the other one go cold.', 'br', 24)),
        ],
      },
      {
        layout: 'B',
        panels: [
          pic('fin_saroj_7', line('Toronto still had my job, my couch, and my snow. None of them had ever asked me to stay.', 'tl', 88)),
          pic('fin_saroj_8', line('So I went home. Not the cold one. The one with the bad traffic.', 'tl', 44)),
          pic('fin_saroj_9', line('The jacket still fits. Some nights, that is enough.', 'br', 42, { sfx: 'thunder', wait: 0.7 })),
        ],
      },
    ],
  },
  // good: the gym is open again
  kiran: {
    part: 'EPILOGUE',
    title: 'FORTY PAIRS OF SHOES',
    bed: 'wind',
    pages: [
      {
        layout: 'A',
        panels: [
          pic('fin_kiran_1', line(['Ratnapark. The clock tower was still four minutes late. For once, nobody was running from anything.', 'Rutna Park. The clock tower was still four minutes late. For once, nobody was running from anything.'], 'tl', 48)),
          pic('fin_kiran_2', line('The chiya man would not take my money. He said a man from space had paid. For life.', 'tl', 88)),
          pic('fin_kiran_3', line('I asked for extra ginger. You should not waste a thing like that.', 'tl', 44)),
        ],
      },
      {
        layout: 'C',
        panels: [
          pic('fin_kiran_4', line('The lock on my gym was gone. So was the roof. I swept for nine days.', 'tl', 60)),
          pic('fin_kiran_5', line('On the tenth day, there were two children at the door. On the eleventh, there were forty.', 'tl', 64)),
          pic('fin_kiran_6', line('They did not want to learn how to hurt anyone. They wanted to learn how not to be afraid.', 'tl', 30), line('That, I can teach.', 'br', 18)),
        ],
      },
      {
        layout: 'B',
        panels: [
          pic('fin_kiran_7', line('The smallest one kicks like a mule. She says that one day, she will be Prime Minister.', 'tl', 88)),
          pic('fin_kiran_8', line('I told her, keep your guard up. And keep your hands clean.', 'tl', 42)),
          pic('fin_kiran_9', line('The chiya was hot. I drank it sitting down. I had forgotten you could do that.', 'tl', 46)),
        ],
      },
    ],
  },
  // sad, with a light left on: his brother is still out there
  manoj: {
    part: 'EPILOGUE',
    title: 'SEAT FORTY-SEVEN',
    bed: 'wind',
    pages: [
      {
        layout: 'A',
        panels: [
          pic('fin_manoj_1', line('The spacemen kept their word. Anfield, under the lights. Two tickets. Seats forty-six, and forty-seven.', 'tl', 48, { sfx: 'crowd', wait: 1 })),
          pic('fin_manoj_2', line('Fifty thousand people were singing that you never walk alone. I was sitting next to an empty chair.', 'tl', 88)),
          pic('fin_manoj_3', line('I hung his scarf on it, so that nobody would ask.', 'tl', 40)),
        ],
      },
      {
        layout: 'C',
        panels: [
          pic('fin_manoj_4', line('When we were boys he always went in goal, so that I could be the striker. I never said thank you.', 'tl', 66)),
          pic('fin_manoj_5', line('They say he is alive. Training, somewhere in the world. They would not say where.', 'tl', 64)),
          pic('fin_manoj_6', line('We won, three, nil. I could not tell you who scored.', 'tl', 26), line('I was watching the stairs.', 'br', 22, { sfx: 'thunder', wait: 0.6 })),
        ],
      },
      {
        layout: 'B',
        panels: [
          pic('fin_manoj_7', line('I check every airport. Every crowd. Two hundred men had his face, and not one of them was him.', 'tl', 88)),
          pic('fin_manoj_8', line('I keep the second ticket in my wallet. It has no date on it.', 'tl', 42)),
          pic('fin_manoj_9', line(['Take your time, Dai. I will keep the goal for you.', 'Take your time, dye. I will keep the goal for you.'], 'tl', 40)),
        ],
      },
    ],
  },
  // good: the Bullet is back
  abhas: {
    part: 'EPILOGUE',
    title: 'FIRST KICK',
    bed: 'wind',
    pages: [
      {
        layout: 'A',
        panels: [
          pic('fin_abhas_1', line('She was behind a lodge in Chitwan, with the sun going down on her, as if she had only stopped to look.', 'tl', 48)),
          pic('fin_abhas_2', line('Somebody had polished the chrome. The tank was full. On the seat was a plate of buff momos. Still warm.', 'tl', 88)),
          pic('fin_abhas_3', line('Men from space had touched my Bullet. I went over every inch of her. She was perfect. I was furious.', 'tl', 48)),
        ],
      },
      {
        layout: 'C',
        panels: [
          pic('fin_abhas_4', line('She started on the first kick. It went through my ribs like a temple bell.', 'tl', 60, { sfx: 'engine', wait: 1.4 })),
          pic('fin_abhas_5', line('I rode north. Past the rice fields. Past a bridge that somebody had finally begun to build.', 'tl', 64)),
          pic('fin_abhas_6', line('For two hundred kilometres I did not think about one single enemy.', 'tl', 28), line('I thought about clutch cables.', 'br', 22)),
        ],
      },
      {
        layout: 'B',
        panels: [
          pic('fin_abhas_7', line("I hung grandfather's blade back on its nail. It had a new scratch. So did I.", 'tl', 88, { sfx: 'blade', wait: 0.6 })),
          pic('fin_abhas_8', line(['Then I went back to that place in Thamel, and I paid my bill. Half a plate of momos.', 'Then I went back to that place in Tummel, and I paid my bill. Half a plate of momos.'], 'tl', 46)),
          pic('fin_abhas_9', line('The other half was on the house. I ate it outside, where I could see her.', 'tl', 44)),
        ],
      },
    ],
  },
};

/** What is shown between the last boss and the farewell video: the thieves' story, then the hero's own ending. */
export function endingStories(hero: NovelHero): [NovelStory, NovelStory] {
  return [
    { id: `end_${hero}`, hero, part: 'THE LAST CHAPTER', title: 'THE THREE THIEVES', bed: 'wind', pages: THIEVES, last: 'NEXT ▶' },
    { id: `fin_${hero}`, hero, ...EPILOGUES[hero], last: 'THE END ▶' },
  ];
}
