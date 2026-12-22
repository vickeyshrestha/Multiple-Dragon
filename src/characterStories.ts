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
  stage5MiniBossDialogue: CharacterDialogueLine[];
  stage5BossDialogue: CharacterDialogueLine[];
}

/** Quesadilla's line after losing the first (mid-stage) fight, right before he gets up and runs off. */
export const QUESADILLA_MINI_DEFEAT_DIALOGUE: CharacterDialogueLine[] = [
  { speaker: 'boss', name: 'QUESADILLA', text: "Ow, ow, my dorsal plates! Okay, tactical retreat! If my giant twin brother was here, you'd be finished... I'm telling him!" },
];

/** After Quesadilla flees the first fight: the heroes salute the Nepal Police crew who fell helping them. */
export function getPoliceThanksDialogue(heroName: string): CharacterDialogueLine[] {
  return [
    { speaker: 'player', name: heroName, text: 'Officer... you charged a monster with one truck and one turret, and you never backed down. Not once.' },
    { speaker: 'player', name: heroName, text: 'Thank you, Nepal Police, for your help... and for your sacrifice. We will finish this fight for you. Salute!' },
  ];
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
    stage4ArrivalTitle: 'STAGE 4: CHITWAN',
    stage4ArrivalText:
      'Blazing Chitwan heat, wild one-horned rhinos roaming Sauraha, and the legendary Mahanayak ahead! Time for the final showdown!',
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
      { speaker: 'player', name: 'SAROJ', text: 'MAHANAYAK DAI?! Even the legend himself is blocking Sauraha?!' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'Haha! Nobody storms past the Chitwan rhinos without testing their fists against me, bhai!' },
      { speaker: 'player', name: 'SAROJ', text: 'With full respect, Dai—I need to find Unnati, my jacket, and Vickey Dai!' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'Meet my newlywed pets, Khainee and Surtee! Khainee is madly in love with him, though Surtee is still sulking a bit—and they NEVER bite their master!' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'Then show me your Dragon spirit, Saroj! Guard up!' },
    ],
    stage4BossOutroDialogue: [
      { speaker: 'boss', name: 'MAHANAYAK', text: '*Brushes dust off* Forgive me, Saroj bhai... I owe you an apology.' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'That battle was only a test of your skills! A true, far greater threat is waiting in the Himalayan town of MUSTANG!' },
      { speaker: 'player', name: 'SAROJ', text: 'A bigger threat in Mustang?! Whew—after fighting Mahanayak Dai in 40-degree sun, I am ready!' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'Then go, Dragon! Mustang awaits! Khainee, Surtee—come, my darlings. And Khainee... give Surtee a little space, okay?' },
    ],
    alienApologyDialogue: [
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'Please forgive us, brave earthling! No more clones—we are leaving Nepal for good!' },
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'Also... Unnati got married last month and is living a super happy life! Forget her, Saroj, and be happy with your olive jacket and extra-spicy momos!' },
      { speaker: 'player', name: 'SAROJ', text: 'WAIT... SHE GOT MARRIED?! Honestly... more buff momos for me and my jacket fits great! Deal!' },
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'And the lost Vickey Dai? He is safe and training hard somewhere in the world to join the Dragons’ fight soon!' },
      { speaker: 'player', name: 'SAROJ', text: 'Vickey Dai is training to join us?! Tell him we will save him a hot plate of momos!' },
    ],
    stage5MiniBossDialogue: [
      { speaker: 'player', name: 'SAROJ', text: "Wait a second... aren't you one of those Giant Monsters from Japan? You're supposed to be 300 feet tall! Why are you microwave-sized?" },
      { speaker: 'boss', name: 'QUESADILLA', text: 'Watch your mouth, mortals! I am the twin brother of the biggest of the Giant Monsters from Japan! We got separated in Kumbey ko Mela when we were kids!' },
      { speaker: 'boss', name: 'QUESADILLA', text: 'I was born with midget deficiency so my height stopped growing... okay, stopped growing a LOT! My brother got the skyscrapers, and I got stuck with barstools!' },
      { speaker: 'boss', name: 'QUESADILLA', text: "But height is just a number! Heart is what makes a true giant monster—and I'm still going to stomp you flat!" },
    ],
    stage5BossDialogue: [
      { speaker: 'boss', name: 'GIANT MONSTER FROM JAPAN (?)', text: "ROOOAAR! Greetings, tiny humans. I am a COMPLETELY DIFFERENT giant monster. Never been to Mustang. Never met you. Never got beaten up by anyone. Ever." },
      { speaker: 'player', name: 'SAROJ', text: "Bro. Same green scales, same chipped tooth, same footprint of MY shoe on your butt from twenty minutes ago." },
      { speaker: 'boss', name: 'GIANT MONSTER FROM JAPAN (?)', text: "That is... a birthmark! Shaped like a sneaker! Very common in my family. Which I am NOT a member of. Different family. Different monster." },
      { speaker: 'player', name: 'SAROJ', text: "You literally ran off screaming 'I'm telling him!' and now you're back with a cardboard head taped on. Who are you telling? YOURSELF?" },
      { speaker: 'boss', name: 'GIANT MONSTER FROM JAPAN (?)', text: "*adjusts fake second head* ...We are TWO heads, therefore TWO different monsters. Simple maths. Please stop looking at the duct tape." },
      { speaker: 'boss', name: 'TWO-HEADED QUESADILLA', text: "FINE! It's me! I took a shortcut, bought a box at the Jomsom kirana pasal and drew a face on it! Round two belongs to QUESADILLA!" },
      { speaker: 'player', name: 'SAROJ', text: "Round two, same ending. Hold my olive jacket—I'll kick the SAME butt twice!" },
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
    stage4ArrivalTitle: 'STAGE 4: CHITWAN',
    stage4ArrivalText:
      'Scorching Chitwan heat, wild rhinos on the safari road, and the legendary Mahanayak waiting at the end! Let’s finish this!',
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
      { speaker: 'player', name: 'KIRAN', text: 'Mahanayak Dai?! Legend of Nepal! Why are you standing guard in Chitwan?' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'A true Muay Thai fighter must test his eight limbs against a legend! Show me your flying knee, bhai!' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'Meet my newlywed pets, Khainee and Surtee! Khainee is madly in love with him, though Surtee is still sulking a bit—and they NEVER bite their master!' },
    ],
    stage4BossOutroDialogue: [
      { speaker: 'boss', name: 'MAHANAYAK', text: '*Brushes himself off* Forgive me, Kiran... I apologize for blocking your path.' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'That duel was only a test of your skills! A true, far greater threat awaits in the Himalayan town of MUSTANG!' },
      { speaker: 'player', name: 'KIRAN', text: 'A greater threat in Mustang?! Respect, Mahanayak—my knees and elbows are ready!' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'Then head north, champion! Khainee, Surtee—time to go home. Surtee, stop sulking and let her swim beside you!' },
    ],
    alienApologyDialogue: [
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'Forgive us, Muay Thai champion! No more clones in Kathmandu, Pokhara, or Chitwan!' },
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'As an apology, we prepaid your Ratnapark chiya stall for life—and repaired the 40 street signs you kicked!' },
      { speaker: 'player', name: 'KIRAN', text: 'FREE CHIYA FOR LIFE?! Space bros, you are officially forgiven!' },
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'And about the lost Vickey Dai—he is training hard somewhere in the world to join the Dragons’ fight soon!' },
      { speaker: 'player', name: 'KIRAN', text: 'Vickey Dai is training to join the Dragons?! We will be ready for the next chapter!' },
    ],
    stage5MiniBossDialogue: [
      { speaker: 'player', name: 'KIRAN', text: "Wait a second... aren't you one of those Giant Monsters from Japan? You're supposed to be 300 feet tall! Why are you microwave-sized?" },
      { speaker: 'boss', name: 'QUESADILLA', text: 'Watch your mouth, mortals! I am the twin brother of the biggest of the Giant Monsters from Japan! We got separated in Kumbey ko Mela when we were kids!' },
      { speaker: 'boss', name: 'QUESADILLA', text: 'I was born with midget deficiency so my height stopped growing... okay, stopped growing a LOT! My brother got the skyscrapers, and I got stuck with barstools!' },
      { speaker: 'boss', name: 'QUESADILLA', text: "But height is just a number! Heart is what makes a true giant monster—and I'm still going to stomp you flat!" },
    ],
    stage5BossDialogue: [
      { speaker: 'boss', name: 'GIANT MONSTER FROM JAPAN (?)', text: "ROOOAAR! Greetings, tiny humans. I am a COMPLETELY DIFFERENT giant monster. Never been to Mustang. Never met you. Never got beaten up by anyone. Ever." },
      { speaker: 'player', name: 'KIRAN', text: "Nice try, Quesadilla. My knee remembers your face. Your face definitely remembers my knee—it's still a bit crooked." },
      { speaker: 'boss', name: 'GIANT MONSTER FROM JAPAN (?)', text: "Crooked? This is my NATURAL face! I was born crooked! On a totally different mountain! In a totally different country!" },
      { speaker: 'player', name: 'KIRAN', text: "You hopped off crying about your dorsal plates. There's still a dent in them. I put that dent there. With love." },
      { speaker: 'boss', name: 'GIANT MONSTER FROM JAPAN (?)', text: "*the cardboard head slides sideways* ...Hello. I am the second head. I have never been kneed. I am made of premium head material." },
      { speaker: 'boss', name: 'TWO-HEADED QUESADILLA', text: "ARGH! Okay, it's me! But this time I have backup! Even if the backup is a noodle box! Mustang belongs to QUESADILLA!" },
      { speaker: 'player', name: 'KIRAN', text: "Then I'll knee both heads. One of them is recyclable!" },
    ],
  },
  striker: {
    id: 'striker',
    displayName: 'MANOJ',
    portraitPath: '/portraits/striker.jpg',
    prologueTitle: 'EPISODE III',
    prologueSubtitle: 'NO CHELSEA ALLOWED IN NEPAL',
    prologueParagraphs: [
      'A die-hard Liverpool FC fan, MANOJ hates only two things: early-morning alarms and Chelsea FC.',
      'When aliens clone his own brother Vickey Dai and make the clones wear blue Chelsea scarves, MANOJ laces up his studded boots for revenge!',
    ],
    stage1ArrivalTitle: 'KICKOFF: KATHMANDU (YNWA!)',
    stage1ArrivalText:
      'Manoj touches down in Kathmandu in full Liverpool red! Word is his brother Vickey got cloned by Chelsea-loving aliens—time to clean the streets!',
    stage2ArrivalTitle: 'AWAY LEG: POKHARA',
    stage2ArrivalText:
      'Rainy Pokhara pitch! The ball skids faster on wet asphalt—time to nutmeg Brother Vickey’s Pokhara twin!',
    stage3ArrivalTitle: 'POKHARA: CIYA CAFE',
    stage3ArrivalText:
      'Up 8 elevator floors to the rooftop! Clear the punks and curl a bicycle kick straight past Clone #3!',
    stage4ArrivalTitle: 'CUP FINAL: CHITWAN',
    stage4ArrivalText:
      'Scorching Chitwan heat, wild rhinos, and the legendary Mahanayak in the river arena! Bring the trophy home, Manoj!',
    bossIntroDialogue: [
      { speaker: 'player', name: 'MANOJ', text: 'BROTHER VICKEY?! Why are you blocking the Palace in a maroon kurta?!' },
      { speaker: 'boss', name: 'VICKEY CLONE', text: 'I am not your brother—I am Vickey Clone #1! And guess what... I support CHELSEA!' },
      { speaker: 'player', name: 'MANOJ', text: 'CHELSEA?! Worse than kidnapping! Prepare to get nutmegged into next Sunday!' },
    ],
    bossOutroDialogue: [
      { speaker: 'player', name: 'MANOJ', text: 'Full time, fake bro! Never say the C-word in front of a Kopite! Where is the real Vickey?!' },
      { speaker: 'boss', name: 'VICKEY CLONE', text: 'Your real brother is stuck in Koteshwor traffic... and my blue Chelsea heart is melting... *GLORP!*' },
    ],
    stage2BossIntroDialogue: [
      { speaker: 'player', name: 'MANOJ', text: 'Another clone of my brother?! Did Chelsea start a cloning factory in Pokhara?!' },
      { speaker: 'boss', name: 'VICKEY TWIN', text: 'I am Twin #2! And Pokhara Peace Plaza is officially a Chelsea fan zone!' },
      { speaker: 'player', name: 'MANOJ', text: 'Six Champions Leagues say otherwise! Eat this top-bin volley!' },
    ],
    stage2BossOutroDialogue: [
      { speaker: 'player', name: 'MANOJ', text: 'Clean sheet in the rain! Any more blue-loving clones hiding out there?!' },
      { speaker: 'boss', name: 'VICKEY TWIN', text: 'Ciya Cafe... rooftop... Clone #3 has a Stamford Bridge poster... *GLORP!*' },
    ],
    stage3BossIntroDialogue: [
      { speaker: 'player', name: 'MANOJ', text: 'Eight elevator floors and zero yellow cards! Still think Chelsea is better, Clone #3?!' },
      { speaker: 'boss', name: 'VICKEY CLONE #3', text: 'Your real brother Vickey owes me 500 rupees for buff momos—and Liverpool is overrated!' },
      { speaker: 'player', name: 'MANOJ', text: 'Overrated?! Here is a 500-rupee bicycle kick for your VIP lounge!' },
    ],
    stage3BossOutroDialogue: [
      { speaker: 'player', name: 'MANOJ', text: 'Hat-trick of fake brothers! Now tell me where my real brother Vickey is!' },
      { speaker: 'boss', name: 'VICKEY CLONE #3', text: 'Ask Mahanayak Dai... in CHITWAN... *GLORP!*' },
    ],
    stage4BossIntroDialogue: [
      { speaker: 'player', name: 'MANOJ', text: 'Mahanayak Dai! My brother Vickey told me you are a legend—please tell me you are not a Chelsea fan!' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'Ha! A true Mahanayak respects Liverpool red, Manoj! Now let us see if your bicycle kick beats mine!' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'Meet my newlywed pets, Khainee and Surtee! Khainee is madly in love with him, though Surtee is still sulking a bit—and they NEVER bite their master!' },
    ],
    stage4BossOutroDialogue: [
      { speaker: 'boss', name: 'MAHANAYAK', text: '*Brushes himself off* Forgive me, Manoj bhai. I owe you an apology.' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'This match was only a test of your skills! A true, far greater threat is waiting in the Himalayan town of MUSTANG!' },
      { speaker: 'player', name: 'MANOJ', text: 'An away tie in Mustang?! Bring it on! Just keep those two crocs away from my boots!' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'Haha! Khainee and Surtee only bite troublemakers! Go now, Manoj—Mustang awaits!' },
    ],
    alienApologyDialogue: [
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'Forgive us, Manoj! We cloned your brother Vickey—and accidentally programmed the clones to cheer for Chelsea!' },
      { speaker: 'player', name: 'MANOJ', text: 'YOU MADE MY BROTHER’S CLONES CHELSEA FANS?! Give me one reason not to bicycle-kick your UFO!' },
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'We deleted Chelsea’s transfer budget AND got you VIP Anfield tickets plus lifetime free buff momos!' },
      { speaker: 'player', name: 'MANOJ', text: 'Anfield tickets AND free momos?! Alright, you’ll never walk alone, space bros! Where is real Vickey?' },
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'Your brother Vickey Dai is training hard somewhere in the world—ready to join the Dragons in red soon!' },
      { speaker: 'player', name: 'MANOJ', text: 'Vickey Dai in Liverpool red?! Best comeback since Istanbul!' },
    ],
    stage5MiniBossDialogue: [
      { speaker: 'player', name: 'MANOJ', text: "Wait a second... aren't you one of those Giant Monsters from Japan? You're supposed to be 300 feet tall! Why are you microwave-sized?" },
      { speaker: 'boss', name: 'QUESADILLA', text: 'Watch your mouth, mortals! I am the twin brother of the biggest of the Giant Monsters from Japan! We got separated in Kumbey ko Mela when we were kids!' },
      { speaker: 'boss', name: 'QUESADILLA', text: 'I was born with midget deficiency so my height stopped growing... okay, stopped growing a LOT! My brother got the skyscrapers, and I got stuck with barstools!' },
      { speaker: 'boss', name: 'QUESADILLA', text: "But height is just a number! Heart is what makes a true giant monster—and I'm still going to stomp you flat!" },
    ],
    stage5BossDialogue: [
      { speaker: 'boss', name: 'GIANT MONSTER FROM JAPAN (?)', text: "ROOOAAR! Greetings, tiny humans. I am a COMPLETELY DIFFERENT giant monster. Never been to Mustang. Never met you. Never got beaten up by anyone. Ever." },
      { speaker: 'player', name: 'MANOJ', text: "Mate, I've seen better disguises on Everton fans. You're the same lad I nutmegged and volleyed into the snow!" },
      { speaker: 'boss', name: 'GIANT MONSTER FROM JAPAN (?)', text: "Never heard of a nutmeg! I eat only... spicy momos! Which the OTHER monster hated! Because we are DIFFERENT!" },
      { speaker: 'player', name: 'MANOJ', text: "You subbed yourself off at half-time and legged it. Same limp, same studs mark on your bum from my boot." },
      { speaker: 'boss', name: 'GIANT MONSTER FROM JAPAN (?)', text: "*taps the cardboard head* This head here is my new signing. Big money. Very real. Please ignore the Rs. 40 price tag." },
      { speaker: 'boss', name: 'TWO-HEADED QUESADILLA', text: "FINE! It's me! Second leg, home advantage! Mustang belongs to QUESADILLA!" },
      { speaker: 'player', name: 'MANOJ', text: "Second leg, same scoreline. You'll never walk alone—but you WILL limp home again!" },
    ],
  },
  khukuri: {
    id: 'khukuri',
    displayName: 'ABHAS DHAUBANJAR',
    portraitPath: '/portraits/khukuri.jpg',
    prologueTitle: 'EPISODE IV',
    prologueSubtitle: 'THE STOLEN BULLET 350',
    prologueParagraphs: [
      'Rocking his 1990s Miami Vice City palm-leaf beach shirt, Abhas Dhaubanjar parked his prized blue Royal Enfield Bullet 350cc outside a Thamel momo stall.',
      'Two minutes later, a gang of Vickey clones hotwired his Bullet and sped off—leaving only tire marks and a half-eaten plate of buff momos.',
      'Drawing his gleaming ancestral Nepalese Khukuri, Abhas hits the streets of Nepal to carve through every clone and bring his Bullet home!',
    ],
    stage1ArrivalTitle: 'KATHMANDU: BULLET HUNT',
    stage1ArrivalText:
      'Miami beach shirt crisp, steel Khukuri drawn! Someone in Kathmandu is riding Abhas Dhaubanjar’s stolen Royal Enfield Bullet 350cc—and they are about to regret it!',
    stage2ArrivalTitle: 'HIGHWAY TO POKHARA',
    stage2ArrivalText:
      'Tire tracks lead straight to rainy Pokhara! Vickey’s twin was spotted revving a blue Bullet near Lakeside!',
    stage3ArrivalTitle: 'POKHARA: CIYA CAFE',
    stage3ArrivalText:
      'Word on the street says Clone #3 hid the Bullet keys on Ciya Cafe’s rooftop! Slice up the 8-floor elevator!',
    stage4ArrivalTitle: 'STAGE 4: CHITWAN',
    stage4ArrivalText:
      'Chitwan Safari heat, wild rhinos, and the legendary Mahanayak guarding the river crossing! Time for Abhas to reclaim the Bullet 350cc!',
    bossIntroDialogue: [
      { speaker: 'player', name: 'ABHAS', text: 'Hold it right there, maroon-kurta thief! Where did you park my Royal Enfield Bullet 350cc?!' },
      { speaker: 'boss', name: 'VICKEY CLONE', text: 'Relax, Vice City tourist! That blue Bullet had a full tank—so I borrowed it for a Palace joyride!' },
      { speaker: 'player', name: 'ABHAS', text: 'Nobody touches Abhas Dhaubanjar’s Bullet! Say hello to curved Nepali steel!' },
    ],
    bossOutroDialogue: [
      { speaker: 'player', name: 'ABHAS', text: 'Empty pockets?! Where are my Bullet keys, clone?!' },
      { speaker: 'boss', name: 'VICKEY CLONE', text: 'My Pokhara twin took the bike down the highway... my suit is melting... *GLORP!*' },
    ],
    stage2BossIntroDialogue: [
      { speaker: 'player', name: 'ABHAS', text: 'Pokhara Peace Plaza! Give me back my Royal Enfield Bullet before my beach shirt gets any wetter!' },
      { speaker: 'boss', name: 'VICKEY TWIN', text: 'Sorry, bro! I swapped your Bullet for a tank! Wait—no, I sent it to Ciya Cafe!' },
      { speaker: 'player', name: 'ABHAS', text: 'You sent my 350cc to a cafe?! Eat cold Khukuri steel!' },
    ],
    stage2BossOutroDialogue: [
      { speaker: 'player', name: 'ABHAS', text: 'Talk! Which floor of Ciya Cafe has my Bullet keys?!' },
      { speaker: 'boss', name: 'VICKEY TWIN', text: 'Rooftop VIP... Clone #3 has them... *GLORP!*' },
    ],
    stage3BossIntroDialogue: [
      { speaker: 'player', name: 'ABHAS', text: 'Eight elevator floors in beach sneakers! Hand over the Bullet 350cc keys right now!' },
      { speaker: 'boss', name: 'VICKEY CLONE #3', text: 'Wait—we parked it in Chitwan because it sounded so good in the jungle!' },
      { speaker: 'player', name: 'ABHAS', text: 'That thump belongs to ME! Taste the Khukuri!' },
    ],
    stage3BossOutroDialogue: [
      { speaker: 'player', name: 'ABHAS', text: 'Last chance—who in Chitwan is holding my Royal Enfield?!' },
      { speaker: 'boss', name: 'VICKEY CLONE #3', text: 'Mahanayak Dai... guarding the river... *GLORP!*' },
    ],
    stage4BossIntroDialogue: [
      { speaker: 'player', name: 'ABHAS', text: 'Mahanayak Dai! Big respect—did those alien clones drop off a blue Royal Enfield Bullet 350cc here?' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'Haha! Your Bullet is parked safely behind the jungle lodge, Abhas bhai—but first test your Khukuri against the Mahanayak!' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'Meet my newlywed pets, Khainee and Surtee! Khainee is madly in love with him, though Surtee is still sulking a bit—and they NEVER bite their master!' },
    ],
    stage4BossOutroDialogue: [
      { speaker: 'boss', name: 'MAHANAYAK', text: '*Brushes himself off* Forgive me, Abhas bhai—I apologize for standing in your way.' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'That duel was only a test of your skills! A true, far greater threat is waiting in the Himalayan town of MUSTANG!' },
      { speaker: 'player', name: 'ABHAS', text: 'A bigger threat in Mustang?! My Khukuri is ready—right after I grab my Bullet from behind that lodge!' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'Ride north to Mustang, bhai! Khainee, Surtee and I have a honeymoon to supervise!' },
    ],
    alienApologyDialogue: [
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'Forgive us, Abhas Dhaubanjar! Your Royal Enfield Bullet 350cc had the smoothest engine thump in the galaxy!' },
      { speaker: 'player', name: 'ABHAS', text: 'You tried to beam up my Bullet?! One more step and I slice your saucer in half!' },
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'We polished all the chrome, filled the tank with lifetime petrol, and left free buff momos on the seat!' },
      { speaker: 'player', name: 'ABHAS', text: 'Full tank, shiny chrome, AND free momos?! Safe flight back to the Moon, space bros!' },
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'And the lost Vickey Dai—he is training somewhere in the world to join the Dragons’ fight soon!' },
      { speaker: 'player', name: 'ABHAS', text: 'Tell Vickey Dai we will save him a pillion seat on the Bullet!' },
    ],
    stage5MiniBossDialogue: [
      { speaker: 'player', name: 'ABHAS', text: "Wait a second... aren't you one of those Giant Monsters from Japan? You're supposed to be 300 feet tall! Why are you microwave-sized?" },
      { speaker: 'boss', name: 'QUESADILLA', text: 'Watch your mouth, mortals! I am the twin brother of the biggest of the Giant Monsters from Japan! We got separated in Kumbey ko Mela when we were kids!' },
      { speaker: 'boss', name: 'QUESADILLA', text: 'I was born with midget deficiency so my height stopped growing... okay, stopped growing a LOT! My brother got the skyscrapers, and I got stuck with barstools!' },
      { speaker: 'boss', name: 'QUESADILLA', text: "But height is just a number! Heart is what makes a true giant monster—and I'm still going to stomp you flat!" },
    ],
    stage5BossDialogue: [
      { speaker: 'boss', name: 'GIANT MONSTER FROM JAPAN (?)', text: "ROOOAAR! Greetings, tiny humans. I am a COMPLETELY DIFFERENT giant monster. Never been to Mustang. Never met you. Never got beaten up by anyone. Ever." },
      { speaker: 'player', name: 'ABHAS', text: "Bhai, you're the same kaiju who ran away from my Khukuri ten minutes ago. Your tail still has the nick to prove it." },
      { speaker: 'boss', name: 'GIANT MONSTER FROM JAPAN (?)', text: "Nick? This is a fashion cut! Trendy in Tokyo! Where I have always lived! Far, far away from you and your scary knife!" },
      { speaker: 'player', name: 'ABHAS', text: "You were last seen sprinting downhill shouting 'I'm telling him!'. My Bullet couldn't even keep up. Then you just... came back with a box on your head." },
      { speaker: 'boss', name: 'GIANT MONSTER FROM JAPAN (?)', text: "*the googly eyes on the cardboard head wobble* ...We are VERY different monsters. One of us has googly eyes. Checkmate." },
      { speaker: 'boss', name: 'TWO-HEADED QUESADILLA', text: "OKAY IT'S ME! But a two-headed giant monster is an UPGRADE—and Mustang belongs to QUESADILLA!" },
      { speaker: 'player', name: 'ABHAS', text: "Good. My Khukuri was getting bored. Cardboard first, dorsal plates second—same butt, second helping!" },
    ],
  },
  /** Vickey Shrestha, the Original (crossover from Sudeshans Roar): nobody knows his story, not even the game */
  original: {
    id: 'original',
    displayName: 'VICKEY SHRESTHA',
    portraitPath: '/portraits/original.jpg',
    prologueTitle: 'EPISODE ???',
    prologueSubtitle: 'THE ORIGINAL',
    prologueParagraphs: [
      '@#%$%#$%',
      '@#%$%#$% @#%$%#$% @#%$%#$%. @#%$%#$% @#%$%#$%... @#%$%#$%!',
      'They made clones of him. They should not have.',
      '@#%$%#$%.',
    ],
    stage1ArrivalTitle: 'KATHMANDU: ???',
    stage1ArrivalText: '@#%$%#$%. Somewhere in this city, a man in a maroon kurta is wearing his face.',
    stage2ArrivalTitle: 'POKHARA: ???',
    stage2ArrivalText: '@#%$%#$% @#%$%#$%. Another one. Same face, same glasses, wrong soul.',
    stage3ArrivalTitle: 'CIYA CAFE: ???',
    stage3ArrivalText: 'Eight floors. One more copy. @#%$%#$%.',
    stage4ArrivalTitle: 'CHITWAN: ???',
    stage4ArrivalText: 'The jungle goes quiet when he walks in. @#%$%#$%.',
    bossIntroDialogue: [
      { speaker: 'boss', name: 'VICKEY CLONE', text: 'Hey, nice glasses. Wait... why do you have MY face?!' },
      { speaker: 'player', name: 'VICKEY', text: '@#%$%#$%.' },
      { speaker: 'boss', name: 'VICKEY CLONE', text: "No... no no no. The aliens said the original was LOST. You're supposed to be LOST!" },
      { speaker: 'player', name: 'VICKEY', text: '@#%$%#$% @#%$%#$%!' },
    ],
    bossOutroDialogue: [
      { speaker: 'boss', name: 'VICKEY CLONE', text: 'The original... is real... my suit is melting... *GLORP!*' },
      { speaker: 'player', name: 'VICKEY', text: '...' },
    ],
    stage2BossIntroDialogue: [
      { speaker: 'boss', name: 'VICKEY TWIN', text: 'Kathmandu sent word about you. They said you never speak. They said you never miss.' },
      { speaker: 'player', name: 'VICKEY', text: '@#%$%#$%.' },
      { speaker: 'boss', name: 'VICKEY TWIN', text: 'Okay, that is DEEPLY creepy. Get him!' },
    ],
    stage2BossOutroDialogue: [
      { speaker: 'boss', name: 'VICKEY TWIN', text: 'Clone #3... on the Ciya Cafe rooftop... run, brother, the original is coming... *GLORP!*' },
    ],
    stage3BossIntroDialogue: [
      { speaker: 'boss', name: 'VICKEY CLONE #3', text: 'Eight floors and you are not even out of breath. Who ARE you?' },
      { speaker: 'player', name: 'VICKEY', text: '@#%$%#$% @#%$%#$% @#%$%#$%.' },
      { speaker: 'boss', name: 'VICKEY CLONE #3', text: 'I have no idea what that means and I hate it.' },
    ],
    stage3BossOutroDialogue: [
      { speaker: 'boss', name: 'VICKEY CLONE #3', text: 'Mahanayak Dai... in Chitwan... he will know what you are... *GLORP!*' },
    ],
    stage4BossIntroDialogue: [
      { speaker: 'boss', name: 'MAHANAYAK', text: 'So the rumours are true. The ORIGINAL walks again.' },
      { speaker: 'player', name: 'VICKEY', text: '@#%$%#$%.' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'Same silence as the stories! Khainee, Surtee: we test him properly!' },
    ],
    stage4BossOutroDialogue: [
      { speaker: 'boss', name: 'MAHANAYAK', text: '*Brushes himself off* Forgive me. I had to see it with my own eyes.' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'The ones who made your copies are waiting in the Himalayan town of MUSTANG.' },
      { speaker: 'player', name: 'VICKEY', text: '@#%$%#$%!' },
      { speaker: 'boss', name: 'MAHANAYAK', text: 'I will take that as a thank you. Go north, Original.' },
    ],
    alienApologyDialogue: [
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'Y-you... you are the ORIGINAL Vickey Dai! We only borrowed a few strands of hair for the clones!' },
      { speaker: 'player', name: 'VICKEY', text: '@#%$%#$%.' },
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'We are deleting every copy! Every single one! Please do not do the spinning kick again!' },
      { speaker: 'player', name: 'VICKEY', text: '...' },
      { speaker: 'boss', name: 'ALIEN CAPTAIN', text: 'We will tell the Dragons you are back. Safe travels, sir. VERY safe travels.' },
    ],
    stage5MiniBossDialogue: [
      { speaker: 'boss', name: 'QUESADILLA', text: 'HALT, human! I am the twin brother of the biggest of the Giant Monsters from Japan!' },
      { speaker: 'player', name: 'VICKEY', text: '@#%$%#$%.' },
      { speaker: 'boss', name: 'QUESADILLA', text: "Don't look at me like that! I was born with midget deficiency, okay?! Height is just a number!" },
      { speaker: 'boss', name: 'QUESADILLA', text: 'Heart is what makes a true giant monster, and I am still going to stomp you flat!' },
    ],
    stage5BossDialogue: [
      { speaker: 'boss', name: 'GIANT MONSTER FROM JAPAN (?)', text: 'ROOOAAR! Greetings, tiny human. I am a COMPLETELY DIFFERENT giant monster. Never met you. Ever.' },
      { speaker: 'player', name: 'VICKEY', text: '...' },
      { speaker: 'boss', name: 'GIANT MONSTER FROM JAPAN (?)', text: 'Stop staring! This head is very real! Please ignore the Rs. 40 price tag!' },
      { speaker: 'player', name: 'VICKEY', text: '@#%$%#$%.' },
      { speaker: 'boss', name: 'TWO-HEADED QUESADILLA', text: "FINE! It's me! And this time Mustang belongs to QUESADILLA!" },
    ],
  },
};

export function getQuesadillaConfessionDialogue(heroName: string): CharacterDialogueLine[] {
  return [
    { speaker: 'boss', name: 'TWO-HEADED QUESADILLA', text: "GAAAH! STOP! NOT THE CARDBOARD HEAD! That took me three hours and a whole roll of tape from the Jomsom hardware shop!" },
    { speaker: 'player', name: heroName, text: "Forget the box. Why is a microwave-sized giant monster from Japan guarding Mustang in the first place?!" },
    { speaker: 'boss', name: 'TWO-HEADED QUESADILLA', text: "Because I am NOT the real mastermind! Beneath this mountain lies a hidden, icy underground cave!" },
    { speaker: 'boss', name: 'TWO-HEADED QUESADILLA', text: 'Inside is "BROCCOLI"—the ex-Prime Minister of Nepal who fled when the citizens protested against him!' },
    { speaker: 'boss', name: 'TWO-HEADED QUESADILLA', text: "He has been harnessing an ancient Himalayan power down there to rule the world. He paid me in yak cheese. It was NOT worth it!" },
    { speaker: 'boss', name: 'TWO-HEADED QUESADILLA', text: "And if my brother ever calls... tell him I won. Both heads. TACTICAL RETREAT NUMBER TWO! I AM OUTTA HERE!" },
  ];
}

export function getBroccoliIntroDialogue(heroName: string): CharacterDialogueLine[] {
  return [
    { speaker: 'player', name: heroName, text: 'Wait a minute... YOU are "Broccoli"?! The fugitive ex-Prime Minister?!' },
    { speaker: 'boss', name: 'BROCCOLI', text: 'HMPH! Those noisy street protests could never touch me up here in the Himalayas!' },
    { speaker: 'boss', name: 'BROCCOLI', text: 'With this ANCIENT HIMALAYAN POWER pulsing in my veins, I will return and RULE THE ENTIRE WORLD!' },
    { speaker: 'player', name: heroName, text: 'Not on our watch! Time to answer for everything, Broccoli!' },
  ];
}

export function getBroccoliOutroDialogue(heroName: string): CharacterDialogueLine[] {
  return [
    { speaker: 'boss', name: 'BROCCOLI', text: 'NOOO... MY ANCIENT POWER... MY GLASSES... HOW COULD I LOSE DOWN HERE?!' },
    { speaker: 'player', name: heroName, text: 'Game over, Broccoli. Wait—why is the cave ceiling shaking?!' },
  ];
}

/** Crystalwing, the kaiju dragon circling the Two-Headed Quesadilla fight: random taunts (no repeats until all are used). */
export const CRYSTALWING_TAUNTS: string[] = [
  "A HUMAN?! Beating a KAIJU?! I'm watching it happen and I still don't believe it!",
  "Quesadilla, you have TWO heads and you're STILL losing to a guy in sneakers!",
  'This is a disgrace to the entire Kaiju race. Our ancestors stomped whole cities!',
  "He's getting his scaly butt kicked by a human. I'm recording this for the Kaiju group chat.",
  'Use your tail! Your TAIL! ...Nope. Punched in the face again.',
  'Kaiju Rule Number One: never lose to a human. Quesadilla clearly skipped that class.',
  "Is the cardboard head helping? Because from up here it is NOT helping!",
  'Two heads, zero brain cells. The Kaiju Council is going to hear about this!',
  'I flew all the way across the Himalayas for THIS? The tiny human is winning!',
  'Every time that human lands a kick, a Kaiju somewhere loses its roar.',
  "Get up! You're a giant monster, not a giant doormat!",
  "Shame! SHAME! Kaiju are supposed to be the ones doing the butt-kicking!",
];

/** Crystalwing's parting line once the Two-Headed Quesadilla is down, before it flies off. */
export const CRYSTALWING_FAREWELL_LINE = "I am sure his brother in Japan won't be happy about this!";
