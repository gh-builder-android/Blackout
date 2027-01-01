// প্রতি লেভেলের ভাই-বোন
export const SIBLINGS: ReadonlyArray<{ bro: string; sis: string }> = [
  { bro: 'রাহিম', sis: 'মিলা' },
  { bro: 'রাফিন', sis: 'রিচি' },
  { bro: 'রেদুয়ান', sis: 'ফিমা' },
  { bro: 'স্বপ্ন', sis: 'নিম্মি' },
  { bro: 'আসিফ', sis: 'মিম' },
  { bro: 'তানভীর', sis: 'তিশা' },
  { bro: 'সাকিব', sis: 'সুমি' },
  { bro: 'ইমন', sis: 'ইরা' },
  { bro: 'নাঈম', sis: 'নুহা' },
  { bro: 'আরিফ', sis: 'আফরা' },
];

export function siblingsFor(levelId: number) {
  return SIBLINGS[Math.max(1, Math.min(SIBLINGS.length, levelId)) - 1];
}

export function fillNames(text: string, levelId: number): string {
  const { bro, sis } = siblingsFor(levelId);
  // স্বরচিহ্নে শেষ হলে 'র', নাহলে 'ের'
  const sisR = sis + (/[\u09BE-\u09CC]$/.test(sis) ? 'র' : 'ের');
  return text.replaceAll('{sisR}', sisR).replaceAll('{bro}', bro).replaceAll('{sis}', sis);
}
