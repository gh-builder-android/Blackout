export type SpeakerId = 'brother' | 'sister' | 'shopkeeper' | 'grandma' | 'rickshaw' | 'guard';

export interface DialogueLine {
  id: string;
  file: string; // MP3 filename inside public/voice/
  speaker: SpeakerId;
  speakerLabel: string;
  text: string;
  emotion: string;
}

export const SPEAKER_LABELS: Record<SpeakerId, string> = {
  brother: 'ভাই',
  sister: 'ছোট বোন {sis}',
  shopkeeper: 'চা-দোকানদার',
  grandma: 'দাদি',
  rickshaw: 'রিকশাওয়ালা',
  guard: 'পাহারাদার',
};

export const DIALOGUE_LINES: Record<string, DialogueLine> = {
  // Opening Story
  story_opening: {
    id: 'story_opening',
    file: 'story_opening.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: 'হঠাৎ পুরো পাড়ায় লোডশেডিং হয়ে গেল... বাইরে এসে দেখি {sis} কোথাও নেই! ফোনে মাত্র আঠারো পার্সেন্ট চার্জ আছে। যেভাবেই হোক ওকে খুঁজে বের করতে হবে।',
    emotion: 'উদ্বিগ্ন ও আবেগঘন',
  },

  // Levels 1-10 intros
  lvl_1_intro: {
    id: 'lvl_1_intro',
    file: 'lvl_1_intro.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: '{sis}! কোথায় তুই? চায়ের দোকানের কাকাকে বলি—হয়তো ওনার কাছেই {sisR} খোঁজ পাব।',
    emotion: 'উদ্বিগ্ন, দৃঢ়',
  },
  lvl_2_intro: {
    id: 'lvl_2_intro',
    file: 'lvl_2_intro.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: '{sis}! আমি {bro} ভাইয়া, তোকে খুঁজছি। আবার অন্ধকার নেমে এসেছে... কাকার হারিকেনের চাবিটা খুঁজে দিতে হবে।',
    emotion: 'চিন্তিত ও ফিসফিসে',
  },
  lvl_3_intro: {
    id: 'lvl_3_intro',
    file: 'lvl_3_intro.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: '{sis}! আমি {bro} ভাইয়া, তোকে খুঁজছি। গলিতে {sisR} লাল ফিতাটা পড়ে আছে মনে হচ্ছে। আগে ওটা খুঁজে দেখি।',
    emotion: 'কোমল ও উদ্বিগ্ন',
  },
  lvl_4_intro: {
    id: 'lvl_4_intro',
    file: 'lvl_4_intro.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: '{sis}! আমি {bro} ভাইয়া, তোকে খুঁজছি। এবার সময়ও কম! কেরোসিনের বোতলটা খুঁজে কাকার হারিকেনটা জ্বালাই।',
    emotion: 'তাড়াহুড়ো ও শ্বাসফেলা',
  },
  lvl_5_intro: {
    id: 'lvl_5_intro',
    file: 'lvl_5_intro.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: '{sis}! আমি {bro} ভাইয়া, তোকে খুঁজছি। পাড়াটা আরও বড় হয়ে গেছে! চায়ের কৌটাটা পেলেই ঠিক দিক জানতে পারব।',
    emotion: 'চাপযুক্ত কিন্তু মমতাময়',
  },
  lvl_6_intro: {
    id: 'lvl_6_intro',
    file: 'lvl_6_intro.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: '{sis}! আমি {bro} ভাইয়া, তোকে খুঁজছি। {sisR} হাতের কাচের চুড়ি পড়ে আছে নাকি এই অন্ধকারে... সাবধানে খুঁজি।',
    emotion: 'গভীর উদ্বেগ',
  },
  lvl_7_intro: {
    id: 'lvl_7_intro',
    file: 'lvl_7_intro.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: '{sis}! আমি {bro} ভাইয়া, তোকে খুঁজছি। দেয়ালের গায়ে ভেজা গন্ধ... {sisR} ছোট ছাতাটা কোথাও পড়ে আছে।',
    emotion: 'নীরব ও চিন্তিত',
  },
  lvl_8_intro: {
    id: 'lvl_8_intro',
    file: 'lvl_8_intro.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: '{sis}! আমি {bro} ভাইয়া, তোকে খুঁজছি। চার্জ খুব দ্রুত শেষ হচ্ছে! পাড়ার ভেতর একটা খুদে ব্যাটারি পড়ে আছে, ওটা জোগাড় করি।',
    emotion: 'উৎকণ্ঠিত ও দ্রুত',
  },
  lvl_9_intro: {
    id: 'lvl_9_intro',
    file: 'lvl_9_intro.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: '{sis}! আমি {bro} ভাইয়া, তোকে খুঁজছি। কাকার কাছে আজ চার্জ নেই... রিকশার বেলটা পেলেই বাজিয়ে {sisR} সাড়া শুনতে পাব।',
    emotion: 'আকুল ও আশাবাদী',
  },
  lvl_10_intro: {
    id: 'lvl_10_intro',
    file: 'lvl_10_intro.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: '{sis}! আমি {bro} ভাইয়া, তোকে খুঁজছি। এটাই শেষ রাতের খোঁজ... {sisR} লাল ফিতা আর মায়ের চিঠি দুটোই খুঁজে ওকে ফিরিয়ে আনতে হবে!',
    emotion: 'গভীর আবেগ ও দৃঢ়তা',
  },

  // Item pickups & candle/matchbox
  bro_item_found: {
    id: 'bro_item_found',
    file: 'bro_item_found.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: 'এই তো পেয়ে গেছি! তাড়াতাড়ি চায়ের দোকানে কাকাকে দিয়ে আসি।',
    emotion: 'স্বস্তি ও আশা',
  },
  bro_battery_item_found: {
    id: 'bro_battery_item_found',
    file: 'bro_battery_item_found.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: 'বাহ! ব্যাটারিটা পাওয়া গেছে, একটু চার্জও বাড়ল।',
    emotion: 'কৃতজ্ঞ ও উৎসাহিত',
  },
  bro_candle_found: {
    id: 'bro_candle_found',
    file: 'bro_candle_found.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: 'একটা মোমবাতি পেলাম! দিয়াশলাই থাকলে ফোনের চার্জ বাঁচিয়ে আলো জ্বালাতে পারব।',
    emotion: 'স্বস্তি ও বুদ্ধিমান সতর্কতা',
  },

  // Power back event & Rain/Thunder & Dog warnings
  bro_power_back: {
    id: 'bro_power_back',
    file: 'bro_power_back.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: 'আরে! কারেন্ট চলে এসেছে! মাত্র তিরিশ সেকেন্ড—তাড়াতাড়ি {sis}কে দেখে নিই!',
    emotion: 'আনন্দিত ও উত্তেজিত',
  },
  bro_power_gone: {
    id: 'bro_power_gone',
    file: 'bro_power_gone.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: 'ইশ, আবার কারেন্ট চলে গেল! টর্চটা জ্বালাতে হবে।',
    emotion: 'হতাশ ও সতর্ক',
  },
  bro_dog_warn: {
    id: 'bro_dog_warn',
    file: 'bro_dog_warn.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: 'সাবধান, সামনে কুকুর! আওয়াজ না করে পাশ কাটিয়ে যাই।',
    emotion: 'ফিসফিসে ও ভীত-সতর্ক',
  },
  bro_dog_chase: {
    id: 'bro_dog_chase',
    file: 'bro_dog_chase.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: 'ওরে বাবারে, কুকুরটা তেড়ে আসছে! দৌড়াও!',
    emotion: 'আতঙ্কিত ও দমফাটানো',
  },
  bro_rain_start: {
    id: 'bro_rain_start',
    file: 'bro_rain_start.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: 'বৃষ্টি শুরু হয়ে গেল... {sis} নিশ্চয়ই আরও ভয় পাচ্ছে!',
    emotion: 'মমতাময় ও উৎকণ্ঠিত',
  },

  // Low battery warnings & Game Over
  bro_low_battery_warn: {
    id: 'bro_low_battery_warn',
    file: 'bro_low_battery_warn.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: 'ইশ, চার্জ সাত পার্সেন্টের নিচে নেমে গেছে... এখন টর্চটা বুঝে ব্যবহার করতে হবে।',
    emotion: 'সতর্ক ও নার্ভাস',
  },
  bro_low_battery: {
    id: 'bro_low_battery',
    file: 'bro_low_battery.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: 'হায় রে! ফোনের চার্জ প্রায় শেষ... আলো নিভে যাচ্ছে, তাড়াতাড়ি করতে হবে!',
    emotion: 'উদ্বেগ ও আকুলতা',
  },
  bro_battery_dead: {
    id: 'bro_battery_dead',
    file: 'bro_battery_dead.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: 'না! ফোনটা বন্ধ হয়ে গেল... কিছু দেখা যাচ্ছে না! {sis}!',
    emotion: 'ভেঙে পড়া ও অসহায় কান্নাভেজা',
  },
  bro_timeout: {
    id: 'bro_timeout',
    file: 'bro_timeout.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: 'সময় শেষ হয়ে গেল... {sis}, আমি আবার আসছি তোকে খুঁজতে!',
    emotion: 'ক্লান্ত ও আবেগঘন',
  },

  // Victory / Emotional Kneeling Reunion
  sis_found: {
    id: 'sis_found',
    file: 'sis_found.mp3',
    speaker: 'sister',
    speakerLabel: 'ছোট বোন {sis}',
    text: 'ভাইয়া! তুমি এসে গেছ! আমি অনেক ভয় পেয়েছিলাম...',
    emotion: 'আনন্দাশ্রু ও কান্নাভেজা স্বস্তি',
  },
  bro_found_sister: {
    id: 'bro_found_sister',
    file: 'bro_found_sister.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই {bro}',
    text: '{sis}! পেয়ে গেছি তোকে... আর কাঁদিস না রে, ভাইয়া চলে এসেছে।',
    emotion: 'কান্নাভেজা, মমতাময় ও গভীর স্বস্তি',
  },

  // Sister spatial calls
  sis_call_1: {
    id: 'sis_call_1',
    file: 'sis_call_1.mp3',
    speaker: 'sister',
    speakerLabel: 'ছোট বোন {sis}',
    text: 'ভাইয়া... তুমি কোথায়? আমার খুব ভয় লাগছে...',
    emotion: 'ভয় পাওয়া ও কাঁপতে থাকা কান্নাভেজা কণ্ঠ',
  },
  sis_call_2: {
    id: 'sis_call_2',
    file: 'sis_call_2.mp3',
    speaker: 'sister',
    speakerLabel: 'ছোট বোন {sis}',
    text: 'ভাইয়া, আমি এখানে... কিচ্ছু দেখা যাচ্ছে না, খুব অন্ধকার...',
    emotion: 'ভীত, ফুঁপিয়ে কাঁদা নরম কণ্ঠ',
  },
  sis_call_3: {
    id: 'sis_call_3',
    file: 'sis_call_3.mp3',
    speaker: 'sister',
    speakerLabel: 'ছোট বোন {sis}',
    text: 'ও ভাইয়া... তাড়াতাড়ি আসো না, প্লিজ!',
    emotion: 'অশ্রুসিক্ত ও আকুল ডাক',
  },

  // Tea-stall keeper (চা-দোকানদার)
  shop_charge: {
    id: 'shop_charge',
    file: 'shop_charge.mp3',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'এই নে বাবা, পাওয়ার ব্যাংক থেকে অল্প একটু চার্জ দিলাম। সাবধানে খুঁজে নিয়ে আয় {sis}কে।',
    emotion: 'আন্তরিক ও স্নেহপূর্ণ',
  },
  shop_ask_task: {
    id: 'shop_ask_task',
    file: 'shop_ask_task.mp3',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'আমার একটা ছোট কাজ করে দে বাবা। হারানো জিনিসটা এনে দিলেই বলছি {sis} কোন গলিতে গেছে।',
    emotion: 'নম্র ও আন্তরিক',
  },
  shop_need_more: {
    id: 'shop_need_more',
    file: 'shop_need_more.mp3',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'ভালো করেছিস বাবা, কিন্তু আরেকটা চিহ্ন এখনো বাকি আছে। ওটাও নিয়ে আয়।',
    emotion: 'স্নেহময় ও উৎসাহদায়ক',
  },
  shop_task_done: {
    id: 'shop_task_done',
    file: 'shop_task_done.mp3',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'আলহামদুলিল্লাহ, বাঁচালি রে বাবা! এবার শোন, {sis}কে কোন দিকে যেতে দেখেছি...',
    emotion: 'কৃতজ্ঞ ও উষ্ণ',
  },
  shop_no_charge: {
    id: 'shop_no_charge',
    file: 'shop_no_charge.mp3',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'ইশ বাবা, আজকে আমার ব্যাটারিতে একদম চার্জ নেই... তবুও কাজটা শেষ করলে দিকটা বলে দেব।',
    emotion: 'সহানুভূতিশীল ও বিনয়ী',
  },

  // Directional clues
  clue_north: {
    id: 'clue_north',
    file: 'clue_north.mp3',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'একটু আগেই {sis}কে উত্তর দিকের টিনের ঘরের গলির দিকে যেতে দেখলাম। সোজা ওইদিকে যা বাবা।',
    emotion: 'আন্তরিক ও তৎপর',
  },
  clue_south: {
    id: 'clue_south',
    file: 'clue_south.mp3',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: '{sis} দক্ষিণের নিচু গলির দিকে ছুটে গেছে বাবা। ওই রিকশাটার পাশ দিয়ে ঘুরে যা।',
    emotion: 'আন্তরিক ও তৎপর',
  },
  clue_east: {
    id: 'clue_east',
    file: 'clue_east.mp3',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'ওকে পূর্ব দিকের বড় মোড়ের দিকে যেতে দেখেছি বাবা। ওই কোণের গাছপালার পাশে দেখ।',
    emotion: 'আন্তরিক ও তৎপর',
  },
  clue_west: {
    id: 'clue_west',
    file: 'clue_west.mp3',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'পশ্চিমের সরু গলিটায় গেছে মনে হলো। একদম শেষের টিনের ঘরটার সামনে দেখ বাবা।',
    emotion: 'আন্তরিক ও তৎপর',
  },

  // New NPCs (দাদি, রিকশাওয়ালা, পাহারাদার)
  npc_grandma_clue: {
    id: 'npc_grandma_clue',
    file: 'npc_grandma_clue.mp3',
    speaker: 'grandma',
    speakerLabel: 'দাদি',
    text: 'দাদুভাই, কাঁদিস না... ছোট নাতনিটা কিছুক্ষণ আগে এই পথ দিয়েই ভয়ে ভয়ে দৌড়ে গেছে।',
    emotion: 'মমতাময়ী ও বৃদ্ধা স্নেহ',
  },
  npc_rickshaw_clue: {
    id: 'npc_rickshaw_clue',
    file: 'npc_rickshaw_clue.mp3',
    speaker: 'rickshaw',
    speakerLabel: 'রিকশাওয়ালা',
    text: 'ভাই, ওই মোড়ে একটা ছোট মেয়েকে কাঁদতে শুনলাম! তাড়াতাড়ি গিয়ে দেখেন।',
    emotion: 'সাহায্যকারী ও উদ্বিগ্ন',
  },
  npc_guard_clue: {
    id: 'npc_guard_clue',
    file: 'npc_guard_clue.mp3',
    speaker: 'guard',
    speakerLabel: 'পাহারাদার',
    text: 'শোনো বাবা, গলির কুকুরটা এখন জেগে আছে। টর্চটা কমিয়ে চুপচাপ পাশ দিয়ে বেরিয়ে যাও।',
    emotion: 'গম্ভীর, সতর্ক ও দায়িত্বশীল',
  },

  // Open World — Free Roam & Mission 1 (name-agnostic so saved MP3s fit any custom names)
  ow_intro: {
    id: 'ow_intro',
    file: 'ow_intro.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'পুরো পাড়াটা আজ খোলা... যেখানে খুশি ঘুরে দেখা যাবে। আগে চায়ের দোকানের কাকার সাথে কথা বলি, আর ছোট বোনের খোঁজটাও রাখি।',
    emotion: 'স্বাভাবিক, উষ্ণ ও কৌতূহলী',
  },
  ow_shop_mission_1: {
    id: 'ow_shop_mission_1',
    file: 'ow_shop_mission_1.mp3',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'আরে এসো বাবা! আমার দোকানে যত খুশি চার্জ নিয়ে নিও। শোনো—পাড়ার ভেতরে একটা লাল ফিতা আর একটা চায়ের কৌটা হারিয়ে গেছে। ও দুটো পেলে এনে দিও, তারপর বলে দেব ছোট বোনটা কোথায় বসে আছে।',
    emotion: 'আন্তরিক, খোশমেজাজে ও স্নেহপূর্ণ',
  },
  ow_item_found: {
    id: 'ow_item_found',
    file: 'ow_item_found.mp3',
    speaker: 'brother',
    speakerLabel: 'ভাই',
    text: 'বাহ, একটা জিনিস পেয়ে গেছি! বাকিগুলো খুঁজে চায়ের দোকানে কাকাকে দিয়ে আসি।',
    emotion: 'আনন্দিত ও স্বস্তি',
  },
  ow_mission_1_done: {
    id: 'ow_mission_1_done',
    file: 'ow_mission_1_done.mp3',
    speaker: 'shopkeeper',
    speakerLabel: 'চা-দোকানদার',
    text: 'শাবাশ বাবা! সবগুলো জিনিস এনে দিয়েছ। ছোট বোনটাকে ওপাশের আলোকিত মোড়ের দিকে বসে থাকতে দেখেছি। যাও, নিয়ে এসো!',
    emotion: 'খুশি, কৃতজ্ঞ ও উষ্ণ',
  },
  ow_sister_call: {
    id: 'ow_sister_call',
    file: 'ow_sister_call.mp3',
    speaker: 'sister',
    speakerLabel: 'ছোট বোন',
    text: 'ভাইয়া! আমি এই মোড়ে দাঁড়িয়ে আছি... তুমি তাড়াতাড়ি এদিকে আসো!',
    emotion: 'মিষ্টি, একটু ভয় পাওয়া ও আশাভরা কণ্ঠ',
  },
  ow_sister_found: {
    id: 'ow_sister_found',
    file: 'ow_sister_found.mp3',
    speaker: 'sister',
    speakerLabel: 'ছোট বোন',
    text: 'ভাইয়া, তুমি এসে গেছ! চলো এবার দুজনে মিলে পুরো পাড়াটা ঘুরে দেখি!',
    emotion: 'অনেক খুশি ও প্রাণবন্ত',
  },
  ow_npc_grandma: {
    id: 'ow_npc_grandma',
    file: 'ow_npc_grandma.mp3',
    speaker: 'grandma',
    speakerLabel: 'দাদি',
    text: 'এসো দাদুভাই, এই বড় পাড়াটায় আজ বাতাসটা খুব ঠান্ডা। সাবধানে ঘোরাঘুরি কোরো, আর হারিয়ে যাওয়া জিনিসগুলো খুঁজতে থেকো।',
    emotion: 'স্নেহময়ী ও শান্ত',
  },
  ow_npc_rickshaw: {
    id: 'ow_npc_rickshaw',
    file: 'ow_npc_rickshaw.mp3',
    speaker: 'rickshaw',
    speakerLabel: 'রিকশাওয়ালা',
    text: 'ভাই, আজকে তো পুরো পাড়া ঘোরার মতো দারুণ রাত! ওই পূর্ব আর পশ্চিমের গলিতে একবার নজর দিয়ে দেখেন।',
    emotion: 'হাসিখুশি ও সাহায্যকারী',
  },
  ow_npc_guard: {
    id: 'ow_npc_guard',
    file: 'ow_npc_guard.mp3',
    speaker: 'guard',
    speakerLabel: 'পাহারাদার',
    text: 'ভয় পেও না বাবা, আমি এই চত্বরটা পাহারা দিচ্ছি। তবে পাশের গলিতে কুকুরটা ঘুরছে, সাবধানে যেও।',
    emotion: 'গম্ভীর, আশ্বস্তকারী ও দায়িত্বশীল',
  },
};

export const SISTER_CALL_IDS = ['sis_call_1', 'sis_call_2', 'sis_call_3'] as const;
