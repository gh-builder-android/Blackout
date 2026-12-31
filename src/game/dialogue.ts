export type SpeakerId = 'brother' | 'sister' | 'shopkeeper';

export interface DialogueLine {
  id: string;
  speaker: SpeakerId;
  speakerLabel: string;
  text: string;
  voice: 'Puck' | 'Charon' | 'Zephyr' | 'Kore';
  style: string;
}

export const SPEAKER_LABELS: Record<SpeakerId, string> = {
  brother: 'ভাই',
  sister: 'ছোট বোন',
  shopkeeper: 'চা-দোকানদার',
};

export const DIALOGUE_LINES: Record<string, DialogueLine> = {
  // Opening Story
  story_opening: {
    id: 'story_opening',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'হঠাৎ পুরো পাড়ায় লোডশেডিং হয়ে গেল... বাইরে এসে দেখি মিম কোথাও নেই! ফোনের চার্জও কমে এসেছে। যেভাবেই হোক ওকে খুঁজে বের করতে হবে।',
    voice: 'Puck',
    style: 'Warm, anxious, emotional young Bangladeshi older brother narrating a quiet nighttime search with worried shallow breath',
  },

  // Per-level Task & Riddle Introductions (Levels 1-10)
  lvl_1_intro: {
    id: 'lvl_1_intro',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'লেভেল এক। চায়ের দোকানের কাকাকে বলি—হয়তো ওনার কাছেই মিমের খোঁজ পাব।',
    voice: 'Puck',
    style: 'Worried, determined young Bangladeshi older brother speaking softly in a dark alley',
  },
  lvl_2_intro: {
    id: 'lvl_2_intro',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'আবার অন্ধকার নেমে এসেছে... এবার গলিটা আরও চেনা মনে হচ্ছে না। কাকার হারিকেনের চাবিটা খুঁজে দিতে হবে।',
    voice: 'Puck',
    style: 'Anxious, hushed young Bangladeshi man trying to stay calm while searching at night',
  },
  lvl_3_intro: {
    id: 'lvl_3_intro',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'গলিতে মনে হচ্ছে মিমের লাল ফিতাটা পড়ে আছে। আগে ওটা খুঁজে দেখি।',
    voice: 'Puck',
    style: 'Tender, worried young Bangladeshi older brother noticing a clue about his lost little sister',
  },
  lvl_4_intro: {
    id: 'lvl_4_intro',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'এবার সময়ও কম! কেরোসিনের বোতলটা খুঁজে কাকার হারিকেনটা জ্বালাই।',
    voice: 'Puck',
    style: 'Urgent, slightly breathless young Bangladeshi older brother hurrying through dark alleys',
  },
  lvl_5_intro: {
    id: 'lvl_5_intro',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'পাড়াটা আরও বড় হয়ে গেছে! চায়ের কৌটাটা পেলেই কাকার কাছ থেকে সঠিক দিক জানতে পারব।',
    voice: 'Puck',
    style: 'Stressed yet caring young Bangladeshi older brother focused on finding his sister',
  },
  lvl_6_intro: {
    id: 'lvl_6_intro',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'ওর হাতের কাচের চুড়ি পড়ে আছে নাকি এই অন্ধকারে... সাবধানে টর্চ জ্বালিয়ে খুঁজি।',
    voice: 'Puck',
    style: 'Deeply worried, tender, hushed young Bangladeshi older brother fearing his little sister is scared',
  },
  lvl_7_intro: {
    id: 'lvl_7_intro',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'দেয়ালের গায়ে ভেজা গন্ধ... মিমের ছোট ছাতাটা কোথাও পড়ে আছে, ওটা খুঁজে বের করি।',
    voice: 'Puck',
    style: 'Anxious, quiet, breathless young Bangladeshi older brother searching damp dark lanes',
  },
  lvl_8_intro: {
    id: 'lvl_8_intro',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'চার্জ খুব দ্রুত শেষ হচ্ছে! পাড়ার ভেতর একটা খুদে ব্যাটারি পড়ে আছে, আগে ওটা জোগাড় করি।',
    voice: 'Puck',
    style: 'Urgent, tense young Bangladeshi older brother feeling pressure in the dark',
  },
  lvl_9_intro: {
    id: 'lvl_9_intro',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'কাকার কাছে আজ চার্জ নেই... রিকশার বেলটা পেলেই বাজিয়ে মিমের সাড়া শুনতে পাব।',
    voice: 'Puck',
    style: 'Desperate yet hopeful young Bangladeshi older brother whispering in deep darkness',
  },
  lvl_10_intro: {
    id: 'lvl_10_intro',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'এটাই শেষ রাতের খোঁজ... মিমের লাল ফিতা আর মায়ের ছোট চিঠি—দুটোই খুঁজে ওকে ফিরিয়ে আনতে হবে!',
    voice: 'Puck',
    style: 'Deeply emotional, urgent, determined young Bangladeshi older brother bracing himself in pitch darkness',
  },

  // Task pickup & completion
  bro_item_found: {
    id: 'bro_item_found',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'এই তো পেয়ে গেছি! তাড়াতাড়ি চায়ের দোকানে কাকাকে দিয়ে আসি।',
    voice: 'Puck',
    style: 'Relieved, hopeful, slightly breathless young Bangladeshi man finding an important clue item',
  },
  bro_battery_item_found: {
    id: 'bro_battery_item_found',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'বাহ! ব্যাটারিটা পাওয়া গেছে, একটু চার্জও বাড়ল। এবার কাকার কাছে যাই।',
    voice: 'Puck',
    style: 'Grateful, energized, hopeful young Bangladeshi man catching his breath',
  },

  // Low battery warnings & Game Over / Defeat
  bro_low_battery_warn: {
    id: 'bro_low_battery_warn',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'ইশ, চার্জ সাত পার্সেন্টের নিচে নেমে গেছে... এখন টর্চটা বুঝে ব্যবহার করতে হবে।',
    voice: 'Puck',
    style: 'Nervous, cautious young Bangladeshi older brother reacting to falling battery',
  },
  bro_low_battery: {
    id: 'bro_low_battery',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'হায় রে! ফোনের চার্জ প্রায় শেষ... আলো নিভে যাচ্ছে, তাড়াতাড়ি করতে হবে!',
    voice: 'Puck',
    style: 'Panicked, hushed young Bangladeshi man gasping softly as battery turns critical',
  },
  bro_battery_dead: {
    id: 'bro_battery_dead',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'না! ফোনটা বন্ধ হয়ে গেল... কিছু দেখা যাচ্ছে না! মিম!',
    voice: 'Puck',
    style: 'Heartbroken, breathless, helpless young Bangladeshi older brother crying out emotionally in sudden darkness',
  },
  bro_timeout: {
    id: 'bro_timeout',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'সময় শেষ হয়ে গেল... মিম, আমি আবার আসছি তোকে খুঁজতে!',
    voice: 'Puck',
    style: 'Sorrowful, exhausted, emotional young Bangladeshi older brother refusing to give up',
  },

  // Victory / Reunion
  sis_found: {
    id: 'sis_found',
    speaker: 'sister',
    speakerLabel: 'ছোট বোন',
    text: 'ভাইয়া! তুমি এসে গেছ! আমি অনেক ভয় পেয়েছিলাম...',
    voice: 'Zephyr',
    style: 'Tearfully relieved, crying with joy, young Bangladeshi little girl hugging her older brother tightly',
  },
  bro_found_sister: {
    id: 'bro_found_sister',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'মিম! পেয়ে গেছি তোকে... আর কাঁদিস না রে, ভাইয়া চলে এসেছে।',
    voice: 'Puck',
    style: 'Deeply emotional, teary-voiced, tender young Bangladeshi older brother overwhelmed with relief',
  },

  // Sister spatial calls (frightened, tearful, trembling)
  sis_call_1: {
    id: 'sis_call_1',
    speaker: 'sister',
    speakerLabel: 'ছোট বোন',
    text: 'ভাইয়া... তুমি কোথায়? আমার খুব ভয় লাগছে...',
    voice: 'Zephyr',
    style: 'Frightened, tearful young Bangladeshi little girl with trembling soft voice sniffling quietly in the dark',
  },
  sis_call_2: {
    id: 'sis_call_2',
    speaker: 'sister',
    speakerLabel: 'ছোট বোন',
    text: 'ভাইয়া, আমি এখানে... কিচ্ছু দেখা যাচ্ছে না, খুব অন্ধকার...',
    voice: 'Zephyr',
    style: 'Shaking, choked-up, crying young Bangladeshi little girl scared of pitch darkness pleading weakly',
  },
  sis_call_3: {
    id: 'sis_call_3',
    speaker: 'sister',
    speakerLabel: 'ছোট বোন',
    text: 'ও ভাইয়া... তাড়াতাড়ি আসো না, প্লিজ!',
    voice: 'Zephyr',
    style: 'Tear-filled, vulnerable, trembling young Bangladeshi little girl sobbing softly reaching out for her brother',
  },

  // Tea-stall keeper (sincere, warm, fatherly neighborhood uncle)
  shop_charge: {
    id: 'shop_charge',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'এই নে বাবা, পাওয়ার ব্যাংক থেকে অল্প একটু চার্জ দিলাম। সাবধানে খুঁজে নিয়ে আয় তোর বোনকে।',
    voice: 'Charon',
    style: 'Deeply warm, heartfelt, sincere fatherly older Bangladeshi tea-stall uncle speaking kindly under a flickering lantern',
  },
  shop_ask_task: {
    id: 'shop_ask_task',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'আমার একটা ছোট কাজ করে দে বাবা। হারানো জিনিসটা এনে দিলেই মনে করে বলছি মিম কোন গলিতে গেছে।',
    voice: 'Charon',
    style: 'Kind, earnest, affectionate older Bangladeshi tea-stall uncle speaking sincerely with warm reassurance',
  },
  shop_need_more: {
    id: 'shop_need_more',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'ভালো করেছিস বাবা, কিন্তু আরেকটা চিহ্ন এখনো বাকি আছে। ওটাও খুঁজে নিয়ে আয়।',
    voice: 'Charon',
    style: 'Gentle, encouraging, warm older Bangladeshi tea-stall uncle urging kindly',
  },
  shop_task_done: {
    id: 'shop_task_done',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'আলহামদুলিল্লাহ, বাঁচালি রে বাবা! এবার মন দিয়ে শোন, তোর বোনকে কোন দিকে যেতে দেখেছি...',
    voice: 'Charon',
    style: 'Heartfelt, grateful, warm older Bangladeshi tea-stall uncle speaking affectionately with relief',
  },
  shop_no_charge: {
    id: 'shop_no_charge',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'ইশ বাবা, আজকে আমার ব্যাটারিতে একদম চার্জ নেই... তবুও কাজটা শেষ করলে আমি দিকটা বলে দেব।',
    voice: 'Charon',
    style: 'Compassionate, sorrowful, sincere older Bangladeshi tea-stall uncle speaking sympathetically in deep darkness',
  },

  // Directional clues from চা-দোকানদার
  clue_north: {
    id: 'clue_north',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'একটু আগেই ছোট মেয়েটাকে উত্তর দিকের টিনের ঘরের গলির দিকে যেতে দেখলাম। সোজা ওইদিকে যা বাবা।',
    voice: 'Charon',
    style: 'Sincere, earnest, caring older Bangladeshi tea-stall uncle guiding urgently with fatherly warmth',
  },
  clue_south: {
    id: 'clue_south',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'তোর বোন দক্ষিণের নিচু গলির দিকে ছুটে গেছে বাবা। ওই রিকশাটার পাশ দিয়ে ঘুরে তাড়াতাড়ি যা।',
    voice: 'Charon',
    style: 'Sincere, earnest, caring older Bangladeshi tea-stall uncle guiding urgently with fatherly warmth',
  },
  clue_east: {
    id: 'clue_east',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'ওকে পূর্ব দিকের বড় মোড়ের দিকে যেতে দেখেছি বাবা। ওই কোণের গাছপালার পাশে ভালো করে দেখ।',
    voice: 'Charon',
    style: 'Sincere, earnest, caring older Bangladeshi tea-stall uncle guiding urgently with fatherly warmth',
  },
  clue_west: {
    id: 'clue_west',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'পশ্চিমের সরু গলিটায় গেছে মনে হলো। একদম শেষের টিনের ঘরটার সামনে খুঁজে দেখ বাবা।',
    voice: 'Charon',
    style: 'Sincere, earnest, caring older Bangladeshi tea-stall uncle guiding urgently with fatherly warmth',
  },
};

export const SISTER_CALL_IDS = ['sis_call_1', 'sis_call_2', 'sis_call_3'] as const;
