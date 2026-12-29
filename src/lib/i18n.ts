import type { BillKind, Category, Lang, WalletKind } from './types.ts'
import { toBnDigits } from './money.ts'

const en = {
  // Tabs
  home: 'Today', month: 'Month', add: 'Add', wallets: 'Wallets', dhar: 'Dhar',
  settings: 'Settings', hide: 'Hide amounts', show: 'Show amounts', close: 'Close',

  // Home
  leftToday: 'Left for today', overToday: 'Over for today', spentToday: 'Spent {x}',
  perDay: '{x} a day', nextPay: '{n} days to go', nextPay1: 'Last day', stGood: 'Good', stEasy: 'Go easy', stOver: 'Over',
  noMoneyYet: 'Add your balances to see this',
  week: 'Last 7 days', noBills: 'bills left out', wkLess: '{x} less than the week before', wkMore: '{x} more than the week before', wkSame: 'Same as the week before',
  flow: 'Money flow', fHad: 'From before', fBorrowed: 'Borrowed', fFromAside: 'From savings', fOther: 'Other',
  fDaily: 'Spending', fLent: 'Lent', fLeft: 'Left now', fUnlogged: 'Not logged',
  overCalm: "Tomorrow's share is {x}",
  spentOn: 'What did you spend on?',
  todayList: 'Logged today', nothingYet: 'Nothing logged today', nothingYetSub: 'Bought something? Tap the + button.',
  seeAll: 'See the month',
  salaryQ: 'Did {x} arrive?', salarySub: 'Your monthly money was due {d}.', yesAdd: 'Yes, add it', notYet: 'Not yet',
  billDue: '{name} is due {d}', billLate: '{name} was due {d}', pay: 'Paid it',
  billsHint: 'Got rent or WiFi to pay?', billsHintSub: "Add them once and today's number stays right.", addBill: 'Add a bill', notNow: 'Not now',
  installHint: 'Put Finora on your Home Screen', installHintSub: 'Opens like an app and works offline.', install: 'Install',

  // Add
  spent: 'Spent', got: 'Got', move: 'Move', pasteSms: 'Paste SMS', note: 'Note', noteHint: 'What was it?',
  today: 'Today', yesterday: 'Yesterday', tomorrow: 'tomorrow', date: 'Date',
  tapToSave: 'Tap what it was for. That saves it.', tapFirst: 'Type the amount, then tap what it was for.',
  tapFrom: 'Tap where it came from. That saves it.', tapFirstIn: 'Type the amount, then tap where it came from.',
  from: 'From', to: 'To', charge: 'Charge', save: 'Save', del: 'Delete', edit: 'Change entry',
  back: 'Backspace', amount: 'Amount', paidWith: 'Paid with', gotIn: 'Came into',
  billWallet: '{x}: check what you paid with, then tap ✓', needTwo: 'Add one more wallet to move money between them.',
  smsTitle: 'Paste the SMS', smsPlace: 'Paste the full SMS from bKash, Nagad or your bank', smsRead: 'Read it',
  smsBad: "Couldn't read that one. Paste the full SMS, or type the amount.", smsDup: 'This SMS is already added.',
  smsOk: 'Filled from {x} SMS. Check it and save.', smsPrivate: 'Read on your phone only. Nothing is sent anywhere.',
  saved: '{x} saved', savedSync: '{x} saved. {w} now matches the SMS: {b}', deleted: 'Deleted', undo: 'Undo', updated: 'Updated',
  saveFailed: "Couldn't save on this phone. Check free storage and try again.",

  // Month
  prev: 'Previous month', next: 'Next month', days: 'Days', months: '6 months', spentIn: 'Spent', gotIn2: 'Got',
  whereWent: 'Where it went', plan: 'Monthly plan', monthly: 'Monthly money', monthlySub: 'Salary, pocket money, tuition',
  comes: 'Comes on day {n}', notSet: 'Not set', saving: 'Keep aside', savingSub: 'Taken out first',
  bills: 'Bills', paid: 'Paid', due: 'Due {d}', everything: 'All entries', more: 'Show more', emptyMonth: 'No entries this month.',
  clear: 'Show all', onDay: 'Spent on {d}', tapBar: 'Slide along the chart to see a day', avgDay: '{x} a day on average', perMonth: '{x} a month', onAvg: 'on average',
  moLess: '{x} less than a month earlier', moMore: '{x} more than a month earlier', moSame: 'Same as a month earlier',

  // Why
  why: 'How this is worked out', whyPlan: 'From your monthly plan', whyCash: 'From the money you have now',
  whyCashNote: 'We use this when it is lower than your monthly plan, so the number is always money you really have.',
  whyPartial: 'You started mid-month, so the plan is scaled to the days left.',
  lMonthly: 'Monthly money', lCame: 'Came in this month', lBills: 'Bills', lSaving: 'Keep aside', lSpent: 'Already spent', lHand: 'Money in hand',
  lUnpaid: 'Bills still to pay', lSpentToday: 'Spent today', lDays: 'Days to share it over', lShare: "Today's share", lLeft: 'Left for today',

  // Wallets
  allMoney: 'All your money', daily: 'For daily use', aside: 'Kept aside', addWallet: 'Add wallet', moveMoney: 'Move money',
  balance: 'Balance', setBal: 'Balance right now', countIn: 'Use for daily spending', countInSub: "Turn off for savings you don't want to touch.",
  name: 'Name', bankName: 'Which bank?', otherBank: 'Other bank', bankSearch: 'Search or type your bank', bankUse: 'Use "{x}"', delWallet: 'Delete wallet', delSure: 'Tap again to delete',
  noWallets: 'No wallets yet', noWalletsSub: 'Add cash or bKash to begin.', gone: 'Deleted wallet', done: 'Done', recent: 'Recent',
  balSaved: '{x} updated',

  // Dhar
  youGet: "You'll get", youOwe: 'You owe', gave: 'I gave', took: 'I took', noDhar: 'All clear',
  noDharSub: 'When you lend or borrow, log it here so nobody forgets.', owesYou: 'owes you', youOweP: 'you owe', settled: 'Settled',
  settle: 'Paid back', nudge: 'Remind', who: 'Who?', whoGave: 'Type the amount, then tap who you gave it to.', whoTook: 'Type the amount, then tap who you took it from.',
  newPerson: 'New name', addPerson: 'Save', contacts: 'Contacts', settleDone: '{x} is settled',
  nudgeText: 'Hey {x}, small reminder about the {m} 🙂 No rush, whenever you can!', copied: 'Reminder copied',

  // Bills
  newBill: 'New bill', editBill: 'Change bill', everyMonth: 'Every month on day', billName: 'Bill name', billSaved: '{x} added', delBill: 'Delete bill',
  whichDay: 'Which day does it come?', monthlyQ: 'How much comes in a month?', savingQ: 'How much to keep aside each month?', remove: 'Remove',

  // Settings
  language: 'Language', theme: 'Look', light: 'Light', dark: 'Dark', auto: 'Auto', backup: 'Back up', backupSub: 'Save a copy to Drive or Files',
  lastBackup: 'Last copy: {d}', restore: 'Restore', restoreSub: 'Bring back a saved copy', restoreSure: 'This replaces everything in the app with the copy ({n} entries).',
  restoreGo: 'Replace', cancel: 'Cancel', restoreBad: "That file isn't a Finora backup, or it's damaged. Nothing was changed.", restored: 'Restored',
  wipe: 'Delete everything', wipeSure: 'Tap again. This cannot be undone.', privacy: 'Your entries stay on this phone. There is no account and no server.', owner: 'Owned by Saad Ferozee',
  installApp: 'Install the app', installed: 'Installed',

  // Install
  insTitle: 'First, put Finora on your Home Screen', insTitle2: 'Put Finora on your Home Screen',
  insWhy: 'On iPhone the app keeps its own data, so what you type here will not move over later. Install first, then start.',
  ios1: 'Tap Share', ios1b: "Can't see it? Tap ⋯ first.", ios2: 'Choose “Add to Home Screen”', ios3: 'Keep “Open as Web App” on, tap Add',
  and1: 'Open the ⋮ menu in Chrome', and2: 'Choose “Install app” or “Add to Home screen”', and3: 'Tap Install',
  desk: 'Open this page on your phone in Safari or Chrome to install it.',
  inapp: 'You are inside another app', inappSub: 'Open this page in {b} to install. Look for ⋯ or ⋮, then “Open in browser”.',
  tryHere: 'Just try it here',

  // Welcome
  welcome: 'Money, without the headache', welcomeSub: 'Know what you can spend today. Logging takes seconds.',
  whereMoney: 'Where do you keep money?', whereMoneySub: 'Tap all that apply.', howMuch: 'How much is there now?', howMuchSub: 'A close guess is fine.',
  monthlyTitle: 'What comes in every month?', monthlySub2: 'Salary, pocket money or tuition. It sets your daily share.',
  continue: 'Continue', skip: 'Skip', start: 'Start', stepOf: 'Step {a} of {b}',
}
export type Key = keyof typeof en

const bn: Record<Key, string> = {
  home: 'আজ', month: 'মাস', add: 'যোগ', wallets: 'ওয়ালেট', dhar: 'ধার',
  settings: 'সেটিংস', hide: 'টাকা লুকাও', show: 'টাকা দেখাও', close: 'বন্ধ',

  leftToday: 'আজ খরচ করা যাবে', overToday: 'আজ বেশি খরচ', spentToday: 'খরচ {x}',
  perDay: 'দিনে {x}', nextPay: 'আর {n} দিন', nextPay1: 'শেষ দিন', stGood: 'ঠিক আছে', stEasy: 'বুঝে খরচ', stOver: 'বেশি',
  noMoneyYet: 'ব্যালেন্স দিলে এখানে হিসাব আসবে',
  week: 'শেষ ৭ দিন', noBills: 'বিল বাদে', wkLess: 'আগের সপ্তাহের চেয়ে {x} কম', wkMore: 'আগের সপ্তাহের চেয়ে {x} বেশি', wkSame: 'আগের সপ্তাহের সমান',
  flow: 'টাকার আসা-যাওয়া', fHad: 'আগে ছিল', fBorrowed: 'ধার নেওয়া', fFromAside: 'জমানো থেকে', fOther: 'অন্যান্য',
  fDaily: 'খরচ', fLent: 'ধার দেওয়া', fLeft: 'এখন আছে', fUnlogged: 'লেখা হয়নি',
  overCalm: 'কাল খরচ করা যাবে {x}',
  spentOn: 'কীসে খরচ হলো?',
  todayList: 'আজকের হিসাব', nothingYet: 'আজ কিছু লেখা হয়নি', nothingYetSub: 'কিছু কিনেছ? + বাটনে ট্যাপ করো।',
  seeAll: 'পুরো মাস দেখো',
  salaryQ: '{x} এসেছে?', salarySub: 'মাসের টাকা আসার কথা ছিল {d}।', yesAdd: 'হ্যাঁ, এসেছে', notYet: 'এখনো না',
  billDue: '{name} দিতে হবে {d}', billLate: '{name} দেওয়ার কথা ছিল {d}', pay: 'দিয়েছি',
  billsHint: 'ভাড়া বা ওয়াইফাই বিল আছে?', billsHintSub: 'একবার লিখে রাখো, আজকের হিসাব ঠিক থাকবে।', addBill: 'বিল যোগ করো', notNow: 'পরে',
  installHint: 'Finora হোম স্ক্রিনে রাখো', installHintSub: 'অ্যাপের মতো খুলবে, নেট ছাড়াও চলবে।', install: 'ইনস্টল',

  spent: 'খরচ', got: 'আয়', move: 'সরানো', pasteSms: 'SMS পেস্ট', note: 'নোট', noteHint: 'কী ছিল?',
  today: 'আজ', yesterday: 'গতকাল', tomorrow: 'আগামীকাল', date: 'তারিখ',
  tapToSave: 'কীসে খরচ, ট্যাপ করলেই সেভ।', tapFirst: 'টাকা লেখো, তারপর কীসে খরচ সেটা ট্যাপ করো।',
  tapFrom: 'কোথা থেকে এলো, ট্যাপ করলেই সেভ।', tapFirstIn: 'টাকা লেখো, তারপর কোথা থেকে এলো ট্যাপ করো।',
  from: 'থেকে', to: 'যাবে', charge: 'চার্জ', save: 'সেভ', del: 'মুছে ফেলো', edit: 'হিসাব বদলাও',
  back: 'মুছো', amount: 'টাকা', paidWith: 'কী দিয়ে', gotIn: 'কোথায় এলো',
  billWallet: '{x}: কী দিয়ে দিলে দেখে ✓ ট্যাপ করো', needTwo: 'টাকা সরাতে আরেকটা ওয়ালেট যোগ করো।',
  smsTitle: 'SMS পেস্ট করো', smsPlace: 'bKash, নগদ বা ব্যাংকের পুরো SMS এখানে পেস্ট করো', smsRead: 'পড়ে নাও',
  smsBad: 'এটা পড়া গেল না। পুরো SMS পেস্ট করো, অথবা টাকাটা লেখো।', smsDup: 'এই SMS আগেই যোগ করা আছে।',
  smsOk: '{x} SMS থেকে নেওয়া। দেখে সেভ করো।', smsPrivate: 'শুধু তোমার ফোনেই পড়া হয়। কোথাও পাঠানো হয় না।',
  saved: '{x} সেভ হয়েছে', savedSync: '{x} সেভ হয়েছে। {w} এখন SMS-এর সমান: {b}', deleted: 'মুছে ফেলা হয়েছে', undo: 'ফেরাও', updated: 'বদলানো হয়েছে',
  saveFailed: 'ফোনে সেভ হয়নি। স্টোরেজ খালি আছে কি না দেখে আবার চেষ্টা করো।',

  prev: 'আগের মাস', next: 'পরের মাস', days: 'দিন', months: '৬ মাস', spentIn: 'খরচ', gotIn2: 'আয়',
  whereWent: 'কোথায় গেল', plan: 'মাসের প্ল্যান', monthly: 'মাসের টাকা', monthlySub: 'বেতন, হাতখরচ, টিউশনি',
  comes: 'আসে {n} তারিখে', notSet: 'দেওয়া নেই', saving: 'আলাদা রাখি', savingSub: 'আগেই বাদ যায়',
  bills: 'বিল', paid: 'দেওয়া হয়েছে', due: '{d} দিতে হবে', everything: 'সব হিসাব', more: 'আরও দেখো', emptyMonth: 'এই মাসে কোনো হিসাব নেই।',
  clear: 'সব দেখাও', onDay: '{d} খরচ', tapBar: 'চার্টের ওপর আঙুল টানলে দিনের হিসাব দেখাবে', avgDay: 'গড়ে দিনে {x}', perMonth: 'মাসে {x}', onAvg: 'গড়ে',
  moLess: 'এক মাস আগের চেয়ে {x} কম', moMore: 'এক মাস আগের চেয়ে {x} বেশি', moSame: 'এক মাস আগের সমান',

  why: 'হিসাবটা যেভাবে হলো', whyPlan: 'তোমার মাসের প্ল্যান থেকে', whyCash: 'এখন হাতে যা আছে তা থেকে',
  whyCashNote: 'মাসের প্ল্যানের চেয়ে এটা কম হলে আমরা এটাই ধরি, যাতে সংখ্যাটা সত্যিই তোমার হাতে থাকে।',
  whyPartial: 'মাসের মাঝখানে শুরু করেছ, তাই বাকি দিনের হিসাবে ধরা হয়েছে।',
  lMonthly: 'মাসের টাকা', lCame: 'এই মাসে এসেছে', lBills: 'বিল', lSaving: 'আলাদা রাখি', lSpent: 'আগের খরচ', lHand: 'হাতে আছে',
  lUnpaid: 'বাকি বিল', lSpentToday: 'আজকের খরচ', lDays: 'যত দিনে ভাগ হবে', lShare: 'আজকের ভাগ', lLeft: 'আজ বাকি',

  allMoney: 'সব মিলিয়ে আছে', daily: 'রোজকার খরচের', aside: 'আলাদা রাখা', addWallet: 'ওয়ালেট যোগ', moveMoney: 'টাকা সরাও',
  balance: 'ব্যালেন্স', setBal: 'এখন কত আছে', countIn: 'রোজকার খরচে ধরো', countInSub: 'যে জমানো টাকায় হাত দিতে চাও না, সেটা বন্ধ রাখো।',
  name: 'নাম', bankName: 'কোন ব্যাংক?', otherBank: 'অন্য ব্যাংক', bankSearch: 'খোঁজো বা ব্যাংকের নাম লেখো', bankUse: '“{x}” নাও', delWallet: 'ওয়ালেট মুছো', delSure: 'মুছতে আবার ট্যাপ করো',
  noWallets: 'কোনো ওয়ালেট নেই', noWalletsSub: 'ক্যাশ বা bKash দিয়ে শুরু করো।', gone: 'মোছা ওয়ালেট', done: 'হয়েছে', recent: 'সাম্প্রতিক',
  balSaved: '{x} আপডেট হয়েছে',

  youGet: 'তুমি পাবে', youOwe: 'তুমি দেবে', gave: 'ধার দিলাম', took: 'ধার নিলাম', noDhar: 'কোনো ধার নেই',
  noDharSub: 'ধার দিলে বা নিলে এখানে লিখে রাখো, কেউ ভুলবে না।', owesYou: 'তোমাকে দেবে', youOweP: 'তুমি দেবে', settled: 'শোধ',
  settle: 'শোধ হয়েছে', nudge: 'মনে করাও', who: 'কে?', whoGave: 'টাকা লেখো, তারপর কাকে দিলে ট্যাপ করো।', whoTook: 'টাকা লেখো, তারপর কার থেকে নিলে ট্যাপ করো।',
  newPerson: 'নতুন নাম', addPerson: 'সেভ', contacts: 'কন্টাক্ট', settleDone: '{x}-এর হিসাব শোধ',
  nudgeText: '{x}, {m} টাকাটার কথা একটু মনে করিয়ে দিলাম 🙂 তাড়া নেই, সুবিধামতো দিও!', copied: 'মেসেজ কপি হয়েছে',

  newBill: 'নতুন বিল', editBill: 'বিল বদলাও', everyMonth: 'প্রতি মাসের তারিখ', billName: 'বিলের নাম', billSaved: '{x} যোগ হয়েছে', delBill: 'বিল মুছো',
  whichDay: 'কত তারিখে আসে?', monthlyQ: 'মাসে কত টাকা আসে?', savingQ: 'মাসে কত আলাদা রাখবে?', remove: 'বাদ দাও',

  language: 'ভাষা', theme: 'লুক', light: 'লাইট', dark: 'ডার্ক', auto: 'অটো', backup: 'ব্যাকআপ', backupSub: 'Drive বা Files-এ কপি রাখো',
  lastBackup: 'শেষ কপি: {d}', restore: 'ফিরিয়ে আনো', restoreSub: 'আগের কপি থেকে আনো', restoreSure: 'অ্যাপের সব হিসাব বদলে এই কপির {n}টি হিসাব আসবে।',
  restoreGo: 'বদলে দাও', cancel: 'থাক', restoreBad: 'এটা Finora ব্যাকআপ নয়, অথবা ফাইলটা নষ্ট। কিছু বদলানো হয়নি।', restored: 'ফিরে এসেছে',
  wipe: 'সব মুছে ফেলো', wipeSure: 'আবার ট্যাপ করো। আর ফেরানো যাবে না।', privacy: 'সব হিসাব শুধু এই ফোনেই থাকে। কোনো অ্যাকাউন্ট বা সার্ভার নেই।', owner: 'মালিক: Saad Ferozee',
  installApp: 'অ্যাপ ইনস্টল করো', installed: 'ইনস্টল করা আছে',

  insTitle: 'আগে Finora হোম স্ক্রিনে রাখো', insTitle2: 'Finora হোম স্ক্রিনে রাখো',
  insWhy: 'আইফোনে অ্যাপের ডেটা আলাদা থাকে, তাই এখানে যা লিখবে তা পরে অ্যাপে যাবে না। আগে ইনস্টল করো, তারপর শুরু।',
  ios1: 'Share-এ ট্যাপ করো', ios1b: 'না পেলে আগে ⋯ ট্যাপ করো।', ios2: '“Add to Home Screen” বেছে নাও', ios3: '“Open as Web App” চালু রেখে Add ট্যাপ করো',
  and1: 'Chrome-এর ⋮ মেনু খোলো', and2: '“Install app” বা “Add to Home screen” বেছে নাও', and3: 'Install ট্যাপ করো',
  desk: 'ইনস্টল করতে ফোনের Safari বা Chrome-এ এই পেজ খোলো।',
  inapp: 'তুমি অন্য অ্যাপের ভেতরে আছ', inappSub: 'ইনস্টল করতে {b}-এ খোলো। ⋯ বা ⋮ থেকে “Open in browser” বেছে নাও।',
  tryHere: 'এখানেই দেখি',

  welcome: 'টাকার হিসাব, ঝামেলা ছাড়া', welcomeSub: 'আজ কত খরচ করা যাবে, এক নজরে। লিখতে লাগে কয়েক সেকেন্ড।',
  whereMoney: 'টাকা কোথায় রাখো?', whereMoneySub: 'যেগুলো আছে সব ট্যাপ করো।', howMuch: 'এখন কোথায় কত আছে?', howMuchSub: 'কাছাকাছি হলেও চলবে।',
  monthlyTitle: 'মাসে কত টাকা আসে?', monthlySub2: 'বেতন, হাতখরচ বা টিউশনি। এটা দিয়ে দিনের ভাগ হবে।',
  continue: 'এগিয়ে যাও', skip: 'পরে দেবো', start: 'শুরু করি', stepOf: 'ধাপ {a}/{b}',
}

const dict = { en, bn }
export const t = (lang: Lang, key: Key, vars?: Record<string, string | number>) => {
  const s = dict[lang][key]
  return vars ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? '')) : s
}

export const CATEGORY: Record<Category, Record<Lang, string>> = {
  food: { en: 'Food', bn: 'খাবার' }, snacks: { en: 'Cha-nasta', bn: 'চা-নাস্তা' }, ride: { en: 'Transport', bn: 'যাতায়াত' }, bazar: { en: 'Bazar', bn: 'বাজার' },
  recharge: { en: 'Recharge', bn: 'রিচার্জ' }, shopping: { en: 'Shopping', bn: 'শপিং' }, hangout: { en: 'Adda', bn: 'আড্ডা' }, bills: { en: 'Bills', bn: 'বিল' },
  health: { en: 'Health', bn: 'চিকিৎসা' }, study: { en: 'Study', bn: 'পড়াশোনা' }, family: { en: 'Family', bn: 'পরিবার' }, other: { en: 'Other', bn: 'অন্যান্য' },
  salary: { en: 'Salary', bn: 'বেতন' }, pocket: { en: 'From home', bn: 'হাতখরচ' }, tuition: { en: 'Tuition', bn: 'টিউশনি' }, freelance: { en: 'Freelance', bn: 'ফ্রিল্যান্স' },
  remittance: { en: 'Remittance', bn: 'রেমিট্যান্স' }, gift: { en: 'Gift', bn: 'উপহার' }, cashback: { en: 'Cashback', bn: 'ক্যাশব্যাক' }, otherIn: { en: 'Other', bn: 'অন্যান্য' },
}
export const WALLET: Record<WalletKind, Record<Lang, string>> = {
  cash: { en: 'Cash', bn: 'ক্যাশ' }, bkash: { en: 'bKash', bn: 'বিকাশ' }, nagad: { en: 'Nagad', bn: 'নগদ' }, rocket: { en: 'Rocket', bn: 'রকেট' },
  upay: { en: 'Upay', bn: 'উপায়' }, bank: { en: 'Bank', bn: 'ব্যাংক' }, savings: { en: 'Savings', bn: 'সঞ্চয়' },
}
export const BILL: Record<Exclude<BillKind, 'custom'>, Record<Lang, string>> = {
  rent: { en: 'Rent', bn: 'ভাড়া' }, wifi: { en: 'WiFi', bn: 'ওয়াইফাই' }, mess: { en: 'Mess', bn: 'মেস' }, electricity: { en: 'Electricity', bn: 'বিদ্যুৎ' },
  dps: { en: 'DPS', bn: 'ডিপিএস' }, fees: { en: 'Study fees', bn: 'পড়ার ফি' }, subscription: { en: 'Subscription', bn: 'সাবস্ক্রিপশন' }, home: { en: 'Send home', bn: 'বাড়িতে পাঠাই' },
}

const loc = (lang: Lang) => (lang === 'bn' ? 'bn-BD' : 'en-GB')
/** Phones don't agree on the short names of Bangla months: some write them out in full, and some shorten August to "আগ". */
const BN_MONTHS = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে']
export const fmtDate = (ms: number, lang: Lang, opts: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat(loc(lang), opts)
  if (lang === 'en' || opts.month !== 'short') return f.format(ms)
  return f.formatToParts(ms).map((p) => (p.type === 'month' ? BN_MONTHS[new Date(ms).getMonth()] : p.value)).join('')
}
export const fmtTime = (ms: number, lang: Lang) => new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', { hour: 'numeric', minute: '2-digit' }).format(ms)
export const digits = (n: number, lang: Lang) => (lang === 'bn' ? toBnDigits(String(n)) : String(n))
