// Short names for big amounts (GDD §1, "Sayı gösterimi"): the suffix at index i stands for 1,000^(i+1).
// The browser's compact notation stops at T and writes 7.8 × 10^15 as "7800T", so the list goes on with the names
// idle games use. Amounts from 1,000 × Dc (10^36) on are shown in scientific notation (#219).
export const NUMBER_SUFFIXES = [
  'K',
  'M',
  'B',
  'T',
  'Qa',
  'Qi',
  'Sx',
  'Sp',
  'Oc',
  'No',
  'Dc',
] as const;
