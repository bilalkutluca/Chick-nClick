// The sound files of each effect and the music (PBI-45). Made for the game by the team (ui/assets/LICENSES.md). An
// effect with several files plays one of them at random, so a sound heard a thousand times does not wear.
import type { SoundId } from '../engine/sounds';
import musicFile from '../ui/assets/audio/music/ChicknClick_Master.mp3';
import loopPoints from '../ui/assets/audio/music/loop_points.json';
import achievement from '../ui/assets/audio/sfx/ChicknClick_achievement.mp3';
import buy from '../ui/assets/audio/sfx/ChicknClick_button_buy.mp3';
import merge from '../ui/assets/audio/sfx/ChicknClick_button_merge.mp3';
import death from '../ui/assets/audio/sfx/ChicknClick_chicken_death.mp3';
import click1 from '../ui/assets/audio/sfx/ChicknClick_click_1.mp3';
import click2 from '../ui/assets/audio/sfx/ChicknClick_click_2.mp3';
import click3 from '../ui/assets/audio/sfx/ChicknClick_click_3.mp3';
import click4 from '../ui/assets/audio/sfx/ChicknClick_click_4.mp3';
import click5 from '../ui/assets/audio/sfx/ChicknClick_click_5.mp3';
import crit1 from '../ui/assets/audio/sfx/ChicknClick_click_crit_1.mp3';
import crit2 from '../ui/assets/audio/sfx/ChicknClick_click_crit_2.mp3';
import feedFailed from '../ui/assets/audio/sfx/ChicknClick_feed_failed.mp3';
import feedNothing from '../ui/assets/audio/sfx/ChicknClick_feed_nothing.mp3';
import feedSuccess from '../ui/assets/audio/sfx/ChicknClick_feed_success.mp3';
import levelUp from '../ui/assets/audio/sfx/ChicknClick_level_up.mp3';
import prestige from '../ui/assets/audio/sfx/ChicknClick_prestige.mp3';

export const SOUND_FILES: Readonly<Record<SoundId, readonly string[]>> = {
  click: [click1, click2, click3, click4, click5],
  crit: [crit1, crit2],
  buy: [buy],
  merge: [merge],
  levelUp: [levelUp],
  achievement: [achievement],
  prestige: [prestige],
  feedBoost: [feedSuccess],
  feedNothing: [feedNothing],
  feedDeath: [feedFailed, death],
};

/** The music: an intro, then the part between the loop points again and again (Design/08-audio/music) */
export const MUSIC = {
  file: musicFile,
  loopStart: loopPoints.ChicknClick_Master.loopStart,
  loopEnd: loopPoints.ChicknClick_Master.loopEnd,
};

/** How loud the two are against each other: the music stays under the effects */
export const VOLUME = { effects: 0.8, music: 0.35 };
