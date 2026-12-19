// The simple profanity list for usernames (GDD §6.1). A username is refused when, in lower case, it contains one of
// these parts. Kept short on purpose: it stops the obvious names, not every possible insult. English and Turkish,
// since the team and the first players are in Turkey. Add a word here, not in code. A part must not occur in common
// names: "nazi" was left out because it blocks Nazım, Nazire and Nazife.

export const PROFANITY: readonly string[] = [
  // English
  'fuck',
  'shit',
  'cunt',
  'bitch',
  'whore',
  'slut',
  'nigger',
  'nigga',
  'faggot',
  'rapist',
  'hitler',
  // Turkish (ASCII spellings: usernames only allow a–z)
  'amk',
  'amcik',
  'orospu',
  'sikis',
  'sikik',
  'siktir',
  'yarrak',
  'yarak',
  'pezevenk',
  'gavat',
  'kahpe',
  'ibne',
];
