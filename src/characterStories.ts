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
  stage1ArrivalTitle: string;
  stage1ArrivalText: string;
  stage2ArrivalTitle: string;
  stage2ArrivalText: string;
  stage3ArrivalTitle: string;
  stage3ArrivalText: string;
  stage4ArrivalTitle: string;
  stage4ArrivalText: string;
  bossIntroDialogue: CharacterDialogueLine[];
  bossOutroDialogue: CharacterDialogueLine[];
  stage2BossIntroDialogue: CharacterDialogueLine[];
  stage2BossOutroDialogue: CharacterDialogueLine[];
  stage3BossIntroDialogue: CharacterDialogueLine[];
  stage3BossOutroDialogue: CharacterDialogueLine[];
  stage4BossIntroDialogue: CharacterDialogueLine[];
  stage4BossOutroDialogue: CharacterDialogueLine[];
  alienApologyDialogue: CharacterDialogueLine[];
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
    stage1ArrivalTitle: 'TOUCHDOWN: KATHMANDU (FROM CANADA)',
    stage1ArrivalText:
      'Three economy layovers and zero sleep later, Saroj lands at Tribhuvan Airport! Time to clean up Kathmandu and get his olive jacket back!',
    stage2ArrivalTitle: 'FLIGHT TO POKHARA',
    stage2ArrivalText:
      'Boarding the Buddha Air flight to Pokhara! Lakeside Cafe, extra-spicy jhol momos, and Vickey’s twin are waiting!',
    stage3ArrivalTitle: 'POKHARA: CIYA CAFE',
    stage3ArrivalText:
      'A tip points to Ciya Cafe’s rooftop lounge! Clear the street, ride the 5-floor elevator up, and settle the score with Clone #3!',
    stage4ArrivalTitle: 'FINAL STAGE: CHITWAN',
    stage4ArrivalText:
      'Blazing Chitwan heat, wild one-horned rhinos roaming Sauraha, and the legendary Rajesh Hamal ahead! Time for the final showdown!',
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
    stage3BossIntroDialogue: [
      { speaker: 'player', name: 'SAROJ', text: 'Wait... ANOTHER clone?! How many of you are there?!' },
      { speaker: 'boss', name: 'VICKEY CLONE #3', text: 'I am Clone #3 — Ciya Cafe Rooftop Boss! And your olive jacket is hanging in VIP!' },
      { speaker: 'player', name: 'SAROJ', text: 'NOBODY touches my bomber jacket AND my momo money! Square up!' },
    ],
    stage3BossOutroDialogue: [
      { speaker: 'player', name: 'SAROJ', text: 'Three clones down! Now tell me—where is Unnati AND the real Vickey Dai?!' },
      { speaker: 'boss', name: 'VICKEY CLONE #3', text: 'The final trail leads straight down to CHITWAN! Wait... my human suit... *GLORP!*' },
    ],
    stage4BossIntroDialogue: [
      { speaker: 'player', name: 'SAROJ', text: 'RAJESH DAI?! Even the Maha Nayak is blocking Sauraha?!' },
      { speaker: 'boss', name: 'RAJESH HAMAL', text: 'Haha! Nobody storms past the Chitwan rhinos without testing their fists against me, bhai!' },
      { speaker: 'player', name: 'SAROJ', text: 'With full respect, Dai—I need to find Unnati, my jacket, and Vickey Dai!' },
      { speaker: 'boss', name: 'RAJESH HAMAL', text: 'Then show me your Dragon spirit, Saroj! Guard up!' },
    ],
    stage4BossOutroDialogue: [
      { speaker: 'player', name: 'SAROJ', text: 'Whew! Fighting Rajesh Dai in 40-degree Chitwan sun is no joke!' },
      { speaker: 'boss', name: 'RAJESH HAMAL', text: 'Well fought, bhai! Look up in the sky—those visitors owe you the real truth!' },
    ],
    alienApologyDialogue: [
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'Please forgive us, brave earthling! No more clones—we are leaving Nepal for good!' },
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'Also... Unnati got married last month and is living a super happy life! Forget her, Saroj, and be happy with your olive jacket and extra-spicy momos!' },
      { speaker: 'player', name: 'SAROJ', text: 'WAIT... SHE GOT MARRIED?! Honestly... more buff momos for me and my jacket fits great! Deal!' },
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'And the lost Vickey Dai? He is safe and training hard somewhere in the world to join the Dragons’ fight soon!' },
      { speaker: 'player', name: 'SAROJ', text: 'Vickey Dai is training to join us?! Tell him we will save him a hot plate of momos!' },
    ],
  },
  kiran: {
    id: 'kiran',
    displayName: 'KIRAN',
    portraitPath: '/portraits/kiran.jpg',
    prologueTitle: 'EPISODE II',
    prologueSubtitle: 'THE MUAY THAI MENACE',
    prologueParagraphs: [
      'After six intense weeks of Muay Thai training in Bangkok (and eating way too much mango sticky rice), KIRAN returns to Nepal.',
      'Stepping off the bus at Ratnapark, he discovers Kathmandu and Pokhara overrun by suspiciously identical guys wearing maroon kurtas.',
      'Nobody messes with his city, his gym membership, or his evening chiya spot—so KIRAN wraps his knuckles and throws flying kicks into action...',
    ],
    stage1ArrivalTitle: 'ARRIVAL: KATHMANDU',
    stage1ArrivalText:
      'Fresh off his flight from Bangkok Muay Thai camp, Kiran touches down in Kathmandu ready to test his eight limbs on the streets!',
    stage2ArrivalTitle: 'FLIGHT TO POKHARA',
    stage2ArrivalText:
      'Hopping on the Pokhara flight! Kiran’s flying knees are coming straight to Lakeside for Vickey’s Pokhara twin!',
    stage3ArrivalTitle: 'POKHARA: CIYA CAFE',
    stage3ArrivalText:
      'All leads point to Ciya Cafe! Fight through the street, battle up the 5-floor elevator, and face Clone #3 on the rooftop!',
    stage4ArrivalTitle: 'FINAL STAGE: CHITWAN',
    stage4ArrivalText:
      'Scorching Chitwan heat, wild rhinos on the safari road, and the legendary Rajesh Hamal waiting at the end! Let’s finish this!',
    bossIntroDialogue: [
      { speaker: 'player', name: 'KIRAN', text: 'Hold on—you look just like that guy on every Kathmandu billboard!' },
      { speaker: 'boss', name: 'VICKEY CLONE', text: 'I am Vickey Clone! And this Palace gate is closed for Muay Thai tourists!' },
      { speaker: 'player', name: 'KIRAN', text: 'Tourist?! Bro, I grew up two blocks from here! Ready for a flying knee?' },
      { speaker: 'boss', name: 'VICKEY CLONE', text: 'Talk is cheap, tank-top bhai! Show me what Bangkok taught you!' },
    ],
    bossOutroDialogue: [
      { speaker: 'player', name: 'KIRAN', text: 'Eight limbs of Muay Thai > one maroon kurta! Who sent you?!' },
      { speaker: 'boss', name: 'VICKEY CLONE', text: 'Okay, okay! My twin brother is in Pokhara... and my human suit is melting... *GLORP!*' },
    ],
    stage2BossIntroDialogue: [
      { speaker: 'player', name: 'KIRAN', text: 'Wait a minute... you are the Pokhara twin?!' },
      { speaker: 'boss', name: 'VICKEY TWIN', text: 'Guilty! And unlike my Kathmandu brother, I did extra cardio!' },
      { speaker: 'player', name: 'KIRAN', text: 'Good! That means my flying kick will have a softer landing!' },
    ],
    stage2BossOutroDialogue: [
      { speaker: 'player', name: 'KIRAN', text: 'Lakeside is safe! Any other clones hiding in Nepal?!' },
      { speaker: 'boss', name: 'VICKEY TWIN', text: 'No more clones... just a massive Pokhara traffic bill... *GLORP!*' },
    ],
    stage3BossIntroDialogue: [
      { speaker: 'player', name: 'KIRAN', text: 'Let me guess—Vickey Clone #3, rooftop edition?' },
      { speaker: 'boss', name: 'VICKEY CLONE #3', text: 'Welcome to Ciya Cafe Rooftop! No Muay Thai shorts allowed in VIP!' },
      { speaker: 'player', name: 'KIRAN', text: 'Good thing my flying knees do not need a dress code!' },
    ],
    stage3BossOutroDialogue: [
      { speaker: 'player', name: 'KIRAN', text: 'Three for three! Where is the last boss hiding?!' },
      { speaker: 'boss', name: 'VICKEY CLONE #3', text: 'Chitwan... the final showdown awaits in CHITWAN... *GLORP!*' },
    ],
    stage4BossIntroDialogue: [
      { speaker: 'player', name: 'KIRAN', text: 'Rajesh Dai?! Legend of Nepal! Why are you standing guard in Chitwan?' },
      { speaker: 'boss', name: 'RAJESH HAMAL', text: 'A true Muay Thai fighter must test his eight limbs against a legend! Show me your flying knee, bhai!' },
    ],
    stage4BossOutroDialogue: [
      { speaker: 'player', name: 'KIRAN', text: 'What a battle! Respect to the Maha Nayak of Nepal!' },
      { speaker: 'boss', name: 'RAJESH HAMAL', text: 'Respect, Kiran! Look up—those space travelers have a message for you!' },
    ],
    alienApologyDialogue: [
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'Forgive us, Muay Thai champion! No more clones in Kathmandu, Pokhara, or Chitwan!' },
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'As an apology, we prepaid your Ratnapark chiya stall for life—and repaired the 40 street signs you kicked!' },
      { speaker: 'player', name: 'KIRAN', text: 'FREE CHIYA FOR LIFE?! Space bros, you are officially forgiven!' },
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'And about the lost Vickey Dai—he is training hard somewhere in the world to join the Dragons’ fight soon!' },
      { speaker: 'player', name: 'KIRAN', text: 'Vickey Dai is training to join the Dragons?! We will be ready for the next chapter!' },
    ],
  },
  striker: {
    id: 'striker',
    displayName: 'STRIKER',
    portraitPath: '/portraits/striker.jpg',
    prologueTitle: 'EPISODE III',
    prologueSubtitle: 'YOU WILL NEVER WALK ALONE',
    prologueParagraphs: [
      'Wearing his beloved Liverpool FC red kit, Nepali street-footballer STRIKER touches down in Kathmandu after a Sunday League final got out of hand.',
      'Instead of shin guards and corner flags, he finds the streets overrun by Vickey clones, biker punks, and alien thugs.',
      'Never letting go of his match ball—even in the middle of a fistfight—STRIKER laces up his studded boots to curl top-bin shots and bicycle kicks through every wave...',
    ],
    stage1ArrivalTitle: 'KICKOFF: KATHMANDU',
    stage1ArrivalText:
      'Match ball at his feet and Liverpool crest on his chest! Striker steps onto Kathmandu’s streets ready for a 90-minute street brawl!',
    stage2ArrivalTitle: 'AWAY MATCH: POKHARA',
    stage2ArrivalText:
      'Touching down in rainy Pokhara! Wet turf makes the ball skip even faster—watch out for the Vickey Twin at Lakeside!',
    stage3ArrivalTitle: 'POKHARA: CIYA CAFE',
    stage3ArrivalText:
      'Up the Ciya Cafe elevator to the rooftop pitch! Clear every floor and curl a bicycle kick straight through Clone #3!',
    stage4ArrivalTitle: 'CUP FINAL: CHITWAN',
    stage4ArrivalText:
      'Scorching Chitwan heat, wild rhinos, and the Maha Nayak Rajesh Hamal in the river arena! Time to bring home the trophy!',
    bossIntroDialogue: [
      { speaker: 'player', name: 'STRIKER', text: 'Red card offense, Vickey Clone! Nobody blocks the street on matchday!' },
      { speaker: 'boss', name: 'VICKEY CLONE', text: 'Wait—why did you bring a soccer ball to a Narayanhiti street fight?!' },
      { speaker: 'player', name: 'STRIKER', text: 'Because my boots do the talking! Keeper, get ready for top bins!' },
    ],
    bossOutroDialogue: [
      { speaker: 'player', name: 'STRIKER', text: 'Full time! Three points in Kathmandu! Who is managing this team?!' },
      { speaker: 'boss', name: 'VICKEY CLONE', text: 'Ask my twin in Pokhara... my human suit is deflating... *GLORP!*' },
    ],
    stage2BossIntroDialogue: [
      { speaker: 'player', name: 'STRIKER', text: 'Away leg at Lakeside! Ready for another nutmeg, Vickey Twin?' },
      { speaker: 'boss', name: 'VICKEY TWIN', text: 'Rainy pitch or not, you are not scoring at Pokhara Peace Plaza!' },
      { speaker: 'player', name: 'STRIKER', text: 'Liverpool red thrives in the rain! Kickoff!' },
    ],
    stage2BossOutroDialogue: [
      { speaker: 'player', name: 'STRIKER', text: 'Clean sheet in Pokhara! Where is the next match?!' },
      { speaker: 'boss', name: 'VICKEY TWIN', text: 'Ciya Cafe... rooftop... *GLORP!*' },
    ],
    stage3BossIntroDialogue: [
      { speaker: 'player', name: 'STRIKER', text: 'Five floors and zero yellow cards! Your turn, Clone #3!' },
      { speaker: 'boss', name: 'VICKEY CLONE #3', text: 'No footballs allowed in the VIP rooftop lounge!' },
      { speaker: 'player', name: 'STRIKER', text: 'Tell that to my bicycle kick!' },
    ],
    stage3BossOutroDialogue: [
      { speaker: 'player', name: 'STRIKER', text: 'Hat trick of Vickey clones! Who is waiting in the final?!' },
      { speaker: 'boss', name: 'VICKEY CLONE #3', text: 'The Maha Nayak... awaits in CHITWAN... *GLORP!*' },
    ],
    stage4BossIntroDialogue: [
      { speaker: 'player', name: 'STRIKER', text: 'Rajesh Dai! Facing the legend of Nepal in my Liverpool kit is an honor!' },
      { speaker: 'boss', name: 'RAJESH HAMAL', text: 'Show me your footwork, striker! Let us see if your ball hits harder than my punch!' },
    ],
    stage4BossOutroDialogue: [
      { speaker: 'player', name: 'STRIKER', text: 'What a final! Champions of Nepal! Wait—what is that UFO doing?!' },
      { speaker: 'boss', name: 'RAJESH HAMAL', text: 'Look up, striker! Even the aliens want your autograph!' },
    ],
    alienApologyDialogue: [
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'Forgive us, Liverpool Striker! Your bicycle kicks dented three of our scout saucers!' },
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'We are leaving Earth forever—and yes, you won the golden boot AND free momos!' },
      { speaker: 'player', name: 'STRIKER', text: 'Golden boot AND free momos?! You’ll never walk alone, space bros!' },
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'And the lost Vickey Dai—he is training somewhere in the world to join the Dragons’ fight soon!' },
      { speaker: 'player', name: 'STRIKER', text: 'Tell Vickey Dai there is always a spot in our starting XI!' },
    ],
  },
};
