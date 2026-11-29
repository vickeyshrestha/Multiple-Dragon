export interface CharacterDialogueLine {
  speaker: 'player' | 'boss';
  name: string;
  text: string;
}

export interface CharacterStory {
  id: string;
  displayName: string;
  portraitPath: string;
  prologueTitle: string;
  prologueSubtitle: string;
  prologueParagraphs: string[];
  bossIntroDialogue: CharacterDialogueLine[];
  bossOutroDialogue: CharacterDialogueLine[];
  stage2BossIntroDialogue: CharacterDialogueLine[];
  stage2BossOutroDialogue: CharacterDialogueLine[];
}

export const CHARACTER_STORIES: Record<string, CharacterStory> = {
  saroj: {
    id: 'saroj',
    displayName: 'SAROJ',
    portraitPath: '/portraits/saroj.jpg',
    prologueTitle: 'EPISODE I',
    prologueSubtitle: 'THE MOMO MENACE',
    prologueParagraphs: [
      'It is a chaotic time for Kathmandu.',
      'Peacefully sipping a Tim Hortons double-double in Canada, brave street brawler SAROJ hears shocking news: his ex UNNATI has allegedly been kidnapped!',
      'Even worse—she still has his favorite olive bomber jacket AND never paid him back for two plates of buff momos.',
      'Booking the cheapest economy flight with three suspicious layovers, SAROJ flies back to Nepal to clean up the streets and get answers...',
    ],
    bossIntroDialogue: [
      { speaker: 'player', name: 'SAROJ', text: "Vickey Dai??? It's you???!!!" },
      { speaker: 'boss', name: 'VICKEY CLONE', text: 'Wish I was your Vickey Dai... I am his clone!' },
      { speaker: 'player', name: 'SAROJ', text: 'Wait what?! Forget that — where is Unnati?!' },
      { speaker: 'boss', name: 'VICKEY CLONE', text: "Who even is Unnati?! I've never met her and I honestly don't care!" },
      { speaker: 'player', name: 'SAROJ', text: 'She took my momos AND my jacket! Tell me where she is!' },
      { speaker: 'boss', name: 'VICKEY CLONE', text: "Take it up with the momo shop, bhai! Time to catch these hands!" },
    ],
    bossOutroDialogue: [
      { speaker: 'player', name: 'SAROJ', text: 'Alright, clone! Talk! Where is the real Vickey Dai?! And where is Unnati?!' },
      { speaker: 'boss', name: 'VICKEY CLONE', text: 'Real Vickey Dai is fine... he is just stuck in Kathmandu traffic at Koteshwor!' },
      { speaker: 'player', name: 'SAROJ', text: 'And Unnati?! Why did your gang kidnap her?!' },
      { speaker: 'boss', name: 'VICKEY CLONE', text: 'Kidnap?! Bro, nobody kidnapped her—she got tired of your bad jokes and went to Pokhara for momos!' },
      { speaker: 'boss', name: 'VICKEY CLONE', text: 'Wait... my disguise... the human suit is melting... *GLORP!*' },
    ],
    stage2BossIntroDialogue: [
      { speaker: 'player', name: 'SAROJ', text: 'Vickey Dai AGAIN?! How did you beat me to Pokhara?!' },
      { speaker: 'boss', name: 'VICKEY TWIN', text: "Not the Kathmandu clone—I'm his TWIN! Same face, double the rent!" },
      { speaker: 'player', name: 'SAROJ', text: 'Wait... so did YOU see Unnati?! Everyone says she is here!' },
      { speaker: 'boss', name: 'VICKEY TWIN', text: 'Bro, I just got off a tourist bus from Lakeside! Why is everyone asking me about Unnati?!' },
      { speaker: 'player', name: 'SAROJ', text: 'Because my olive jacket is still missing! Square up, twin!' },
    ],
    stage2BossOutroDialogue: [
      { speaker: 'player', name: 'SAROJ', text: 'Okay twin clone, spill it! Where is Unnati AND my momos?!' },
      { speaker: 'boss', name: 'VICKEY TWIN', text: 'Relax, man! She is literally at Lakeside Cafe ordering extra-spicy jhol momos... and wearing YOUR jacket!' },
      { speaker: 'player', name: 'SAROJ', text: "SHE'S WEARING MY JACKET?! Wait... why are you turning green too?!" },
      { speaker: 'boss', name: 'VICKEY TWIN', text: 'Uh oh... twin warranty just expired... *GLORP!*' },
    ],
  },
};
