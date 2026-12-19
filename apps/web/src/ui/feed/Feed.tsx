// The feed button and window (GDD §1, §3.8; PBI-40 AC 3, PBI-41 AC 2). The button sits in a corner of the stage,
// outside the ring: it glows when a feed can be bought, shows the time left while one works and the cooldown after.
// Prices, odds and every rule come from the engine and packages/shared.
import { useRef } from 'react';
import {
  FEED_DURATION_SECONDS,
  FEEDS,
  activeFeed,
  canBuyFeed,
  formatAmount,
  rollFeed,
  type FeedId,
  type SaveGame,
} from '@chicken-farm/shared';
import { FEED_NAMES, feedOdds, feedResult } from '../../content/feed-texts';
import { formatDuration } from '../../duration';
import { canBuyFeedNow, feedPriceList, type FeedReport } from '../../engine/game';
import cornImage from '../assets/icons/corn_48x72.png';
import { useDialog } from '../useDialog';
import mysteryImage from '../assets/icons/mystery_48x72.png';
import wormImage from '../assets/icons/worm_48x72.png';
import './feed.css';

/** Positions in the kit's icons_9x9.png strip (kit/windows/windows.css) */
const ICON9: Readonly<Record<FeedId | 'clock' | 'close', number>> = {
  worm: 10,
  mystery: 11,
  clock: 16,
  corn: 19,
  close: 23,
};

const IMAGES: Readonly<Record<FeedId, string>> = {
  corn: cornImage,
  worm: wormImage,
  mystery: mysteryImage,
};
const FEED_IDS = Object.keys(FEEDS) as FeedId[];

/** Rounded up, so the button never says 0:00 while time is left */
const left = (until: number, at: number) => formatDuration(Math.ceil((until - at) / 1000) * 1000);

function Icon9({ index }: { index: number }) {
  return (
    <span className="picon9" style={{ '--i': index } as React.CSSProperties} aria-hidden="true" />
  );
}

export interface FeedButtonProps {
  save: SaveGame;
  /** The wall clock (epoch ms): feeds and their cooldown run on real time */
  at: number;
  onOpen: () => void;
}

export function FeedButton({ save, at, onOpen }: FeedButtonProps) {
  const active = activeFeed(save.feed, at);
  const ready = canBuyFeed(save.feed, at);
  if (active) {
    const fraction = Math.max(0, (active.endsAt - at) / (FEED_DURATION_SECONDS * 1000));
    return (
      <button
        type="button"
        className="feed-button pbtn"
        aria-label={`Feed: ${FEED_NAMES[active.id]}, ${left(active.endsAt, at)} left`}
        data-state="active"
        onClick={onOpen}
      >
        <Icon9 index={ICON9[active.id]} />
        {left(active.endsAt, at)}
        <span className="feed-button__bar pbar pbar--feed" aria-hidden="true">
          <span className="pbar__fill" style={{ '--value': fraction } as React.CSSProperties} />
        </span>
      </button>
    );
  }
  if (!ready && save.feed.cooldownEndsAt !== null) {
    return (
      <button
        type="button"
        className="feed-button pbtn"
        aria-label={`Feed: ready in ${left(save.feed.cooldownEndsAt, at)}`}
        data-state="cooldown"
        onClick={onOpen}
      >
        <Icon9 index={ICON9.clock} />
        {left(save.feed.cooldownEndsAt, at)}
      </button>
    );
  }
  return (
    <button type="button" className="feed-button pbtn is-glow" data-state="ready" onClick={onOpen}>
      <Icon9 index={ICON9.corn} />
      Feed
    </button>
  );
}

export interface FeedWindowProps {
  save: SaveGame;
  at: number;
  /** What the last feed did, in this session */
  report: FeedReport | null;
  onBuy: (id: FeedId) => void;
  onClose: () => void;
}

/** The line under the cards: the working feed and its result, the cooldown, or a prompt (same words as the prototype) */
function statusLine(save: SaveGame, at: number, report: FeedReport | null): string {
  const active = activeFeed(save.feed, at);
  if (active) {
    const outcome = rollFeed(active.id, active.seed);
    const result = feedResult(
      outcome.kind,
      outcome.kind === 'boost' ? outcome.multiplier : null,
      report?.id === active.id ? report : null,
    );
    return `${FEED_NAMES[active.id]} · ${result} · ${left(active.endsAt, at)} left`;
  }
  if (save.feed.cooldownEndsAt !== null && !canBuyFeed(save.feed, at)) {
    return `Next feed in ${left(save.feed.cooldownEndsAt, at)}`;
  }
  return 'Choose a feed.';
}

/** The three feeds with their odds and prices; one can be bought when the cooldown is over and the eggs suffice */
export function FeedWindow({ save, at, report, onBuy, onClose }: FeedWindowProps) {
  const prices = feedPriceList(save);
  const box = useRef<HTMLDivElement>(null);

  // The keyboard starts on the first feed that can be bought, or the close button
  const onKeyDown = useDialog(box, onClose, (dialog) =>
    dialog.querySelector<HTMLElement>('.feed-card button:not(:disabled)'),
  );

  return (
    <div className="poverlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={box}
        className="pwin pwin--primary feed-window pixel-ui"
        role="dialog"
        aria-modal="true"
        aria-labelledby="feed-title"
        lang="en"
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <h2 className="pwin__ribbon" id="feed-title">
          Feeds
        </h2>
        <button
          type="button"
          className="pwin__close pbtn pbtn--square pbtn--danger"
          aria-label="Close"
          onClick={onClose}
        >
          <span className="picon" style={{ '--i': 9 } as React.CSSProperties} aria-hidden="true" />
        </button>
        <p className="pwin__lead">
          One feed works for {FEED_DURATION_SECONDS} s; then the next waits a few minutes.
        </p>
        <ul className="feed-window__cards">
          {FEED_IDS.map((id) => (
            <li key={id} className="pcard feed-card" data-testid={`feed-${id}`}>
              <img src={IMAGES[id]} alt="" width={48} height={72} className="feed-card__image" />
              <span className="feed-card__text">
                <strong>{FEED_NAMES[id]}</strong>
                <span className="t-muted">{feedOdds(id)}</span>
              </span>
              <button
                type="button"
                className="pbtn pbtn--primary"
                aria-label={`Buy · ${formatAmount(prices[id])} eggs: ${FEED_NAMES[id]}`}
                disabled={!canBuyFeedNow(save, id, at)}
                onClick={() => onBuy(id)}
              >
                Buy · {formatAmount(prices[id])}
              </button>
            </li>
          ))}
        </ul>
        <p className="feed-window__status" data-testid="feed-status" aria-live="polite">
          {statusLine(save, at, report)}
        </p>
      </div>
    </div>
  );
}
