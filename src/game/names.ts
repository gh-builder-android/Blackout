// প্রতি লেভেলের ভাই–বোন। নাম বদলাতে শুধু এই তালিকা বদলাও।
const PAIRS: [string, string][] = [
  ['রাহিম', 'মিলা'], ['রাফিন', 'রিচি'], ['রেদুয়ান', 'ফিমা'], ['স্বপ্ন', 'নিম্মি'], ['আসিফ', 'মিম'],
  ['তানভীর', 'তিশা'], ['সাকিব', 'সামিয়া'], ['নাঈম', 'নুসরাত'], ['ফাহিম', 'ফারিয়া'], ['ইমন', 'ইশা'],
];

export function siblings(levelId: number) {
  const [bro, sis] = PAIRS[levelId - 1] ?? PAIRS[0];
  // ব্যঞ্জনে শেষ হওয়া নামে "-ের" (মিমের), বাকিগুলোতে "-র" (মিলার)
  const sisOf = sis + (['মিম', 'নুসরাত'].includes(sis) ? 'ের' : 'র');
  return { bro, sis, sisOf };
}

export function personalize(text: string, levelId: number): string {
  const { bro, sis, sisOf } = siblings(levelId);
  return text.replaceAll('মিতুর', sisOf).replaceAll('মিতু', sis).replaceAll('ভাইয়া', `${bro} ভাইয়া`);
}
