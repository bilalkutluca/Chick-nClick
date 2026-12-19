// The numbers of the plausibility check of PUT /api/save (GDD §6.2). Generous on purpose: it must only catch obvious
// cheats, because flagging an honest player is worse than letting a cheat through (§6.2, "Sınırı aşan kayıtlar").
import { ACHIEVEMENTS, ACHIEVEMENT_REWARD } from './achievements.js';

export const PLAUSIBILITY = {
  /** The XP gained between two saves may be this many times the most the rules allow (§6.2-3: "e.g. 2×") */
  margin: 2,
  /**
   * Seconds added to the time between two saves. The time is the server's (the device clock has no say), but requests
   * arrive late and close together: a slow first answer and a fast second one make 15 seconds of play look like 5.
   */
  graceSeconds: 10,
} as const;

/**
 * Golden eggs paid for each achievement, by id (§5.1, §6.3), from the list of achievements (PBI-42). The server counts
 * these golden eggs as earned, so a new achievement in data/achievements.ts is counted without a change here.
 */
export const ACHIEVEMENT_REWARDS: Readonly<Record<string, number>> = Object.fromEntries(
  ACHIEVEMENTS.map((a) => [a.id, ACHIEVEMENT_REWARD[a.difficulty]]),
);
