// The panel (GDD §1, PBI-39): Chickens, Clickers and Upgrades tabs. Every rule and number comes from the engine
// and packages/shared; this file only lays them out with the team's UI kit.
import type { HintId } from '../../engine/hints';
import { HINT_FIRST_MERGE } from '../../content/hint-texts';
import { useEffect, useMemo, useRef, useState, type Dispatch, type KeyboardEvent } from 'react';
import {
  formatAmount,
  slotCount,
  totalUnits,
  upgradeEffects,
  upgradeTiersOf,
  type SaveGame,
  type UnitKind,
} from '@chicken-farm/shared';
import { AREA_NAMES, UPGRADE_TEXTS } from '../../content/upgrade-texts';
import {
  autoMergeOn,
  buyCount,
  buyPrice,
  canBuy,
  canMergeInto,
  maxBuy,
  panelRows,
  upgradeRows,
  type UpgradeRow,
} from '../../engine/game';
import type { PrototypeAction } from '../../engine/prototype';
import { ICON, Icon } from '../TopBar';
import { CHICKEN_FRAME, CLICKER_ANIMATION, firstIdleFrame, spriteOf } from '../sprites';
import './panel.css';
import { CosmeticsShop } from './CosmeticsShop';

export type PanelTab = 'chicken' | 'clicker' | 'upgrades';

export const TAB_NAMES: Readonly<Record<PanelTab, string>> = {
  chicken: 'Chickens',
  clicker: 'Clickers',
  upgrades: 'Upgrades',
};

/** How long a newly revealed level row plays its reward animation */
export const REVEAL_MS = 1_200;

export interface PanelProps {
  save: SaveGame;
  dispatch: Dispatch<PrototypeAction>;
  /** Decides the chances of 2 units from a purchase or a merge (§4.1) */
  random: () => number;
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  /** The hints to show now (PBI-44): the buttons and the tab they point at glow */
  hints?: readonly HintId[];
}

const TABS = Object.keys(TAB_NAMES) as PanelTab[];

export function Panel({ save, dispatch, random, tab, onTab, hints = [] }: PanelProps) {
  // The tabs pattern: arrow keys, Home and End move between the tabs, and only the selected one is in the tab order
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = TABS.indexOf(tab);
    const moves: Record<string, number> = {
      ArrowRight: (index + 1) % TABS.length,
      ArrowLeft: (index + TABS.length - 1) % TABS.length,
      Home: 0,
      End: TABS.length - 1,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onTab(TABS[next]!);
    document.getElementById(`tab-${TABS[next]}`)?.focus();
  };
  return (
    <section className="panel" aria-label="Panel" lang="en">
      <div className="panel__tabs" role="tablist" aria-label="Panel tabs" onKeyDown={onKeyDown}>
        {TABS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            className={`ptab${id === 'clicker' && hints.includes('clickers-tab') ? ' is-glow' : ''}`}
            aria-selected={tab === id}
            aria-controls="panel-body"
            tabIndex={tab === id ? 0 : -1}
            onClick={() => onTab(id)}
          >
            {TAB_NAMES[id]}
          </button>
        ))}
      </div>
      <div className="panel__body" id="panel-body" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'upgrades' ? (
          <UpgradesTab save={save} dispatch={dispatch} random={random} />
        ) : (
          <UnitTab
            key={tab}
            kind={tab}
            save={save}
            dispatch={dispatch}
            random={random}
            hints={hints}
          />
        )}
      </div>
    </section>
  );
}

/** The level image of a row: the chicken sprite at 2×, or the first idle frame of the clicker */
function LevelImage({ kind, level, locked }: { kind: UnitKind; level: number; locked: boolean }) {
  const className = `row__image${locked ? ' is-silhouette' : ''}`;
  if (kind === 'chicken') {
    return (
      <img
        className={className}
        src={spriteOf('chicken', level).still}
        alt=""
        width={CHICKEN_FRAME * 2}
      />
    );
  }
  const sprite = spriteOf('clicker', level);
  const [width, height] = CLICKER_ANIMATION.frame_size;
  return (
    <span
      className={className}
      aria-hidden="true"
      style={{
        width,
        height,
        backgroundImage: `url(${sprite.idle})`,
        backgroundSize: `${width * sprite.idleFrames}px ${height}px`,
        backgroundPosition: `-${firstIdleFrame(sprite) * width}px 0`,
      }}
    />
  );
}

/** The highest open level of a tab; a rise reveals the row that was locked */
function useRevealed(highest: number): number | null {
  const previous = useRef(highest);
  const [revealed, setRevealed] = useState<number | null>(null);
  useEffect(() => {
    if (highest > previous.current) {
      setRevealed(highest);
      const timer = setTimeout(() => setRevealed(null), REVEAL_MS);
      previous.current = highest;
      return () => clearTimeout(timer);
    }
    // A prestige closes the rows again; nothing is being revealed then
    if (highest < previous.current) setRevealed(null);
    previous.current = highest;
  }, [highest]);
  return revealed;
}

function UnitTab({
  kind,
  save,
  dispatch,
  random,
  hints,
}: {
  kind: UnitKind;
  save: SaveGame;
  dispatch: Dispatch<PrototypeAction>;
  random: () => number;
  hints: readonly HintId[];
}) {
  const glowBuy = kind === 'chicken' && hints.includes('buy-chicken');
  const glowMerge = kind === 'chicken' && hints.includes('first-merge');
  // With auto-merge this is a loop over every purchase, so it only runs again when the save changes
  const maxCount = useMemo(() => maxBuy(save, kind), [save, kind]);
  const auto = autoMergeOn(save, kind);
  const rows = panelRows(save, kind);
  const revealed = useRevealed(rows.filter((r) => !r.locked).length);
  const interval = upgradeEffects(upgradeTiersOf(save.upgrades)).clickerIntervalSeconds;
  const units = kind === 'chicken' ? 'chickens' : 'clickers';

  return (
    <>
      <h2 className="panel__title" data-testid="panel-title">
        {kind === 'chicken' ? 'Coop' : 'Clickers'} {totalUnits(save.units[kind])}/{slotCount(kind)}
        {kind === 'clicker' && <span className="t-muted"> · every {formatAmount(interval)} s</span>}
      </h2>
      <ul className="rows">
        {rows.map(({ level, locked }) => (
          <li
            key={level}
            className={`row${locked ? ' is-locked' : ''}${revealed === level ? ' is-revealed' : ''}`}
            data-testid={`row-${kind}-${level}`}
          >
            <LevelImage kind={kind} level={level} locked={locked} />
            <span className="row__label">
              {locked ? (
                <>Lv {level} · ?</>
              ) : (
                <>
                  Lv {level}{' '}
                  <span className="t-muted">×{formatAmount(save.units[kind][level - 1] ?? 0)}</span>
                </>
              )}
            </span>
            <span className="row__actions">
              {level === 1 && (
                <>
                  <button
                    type="button"
                    className={`pbtn pbtn--primary${glowBuy ? ' is-glow' : ''}`}
                    // The name starts with the visible text, so voice control finds it (WCAG 2.5.3)
                    aria-label={`Buy ×${buyCount(save, kind)} · ${formatAmount(buyPrice(save, kind))} ${units}`}
                    disabled={!canBuy(save, kind)}
                    onClick={() => dispatch({ type: 'buy', kind, rng: random })}
                  >
                    <Icon index={ICON.plus} />
                    Buy ×{buyCount(save, kind)} · {formatAmount(buyPrice(save, kind))}
                  </button>
                  <button
                    type="button"
                    className="pbtn pbtn--gold"
                    aria-label={`Max · ${formatAmount(maxCount)} ${units}`}
                    disabled={maxCount === 0}
                    onClick={() => dispatch({ type: 'buyMax', kind, rng: random })}
                  >
                    Max · {formatAmount(maxCount)}
                  </button>
                </>
              )}
              {level > 1 && auto && !locked && (
                <span className="row__auto t-green">Auto-Merge on</span>
              )}
              {level > 1 && !auto && (
                <button
                  type="button"
                  className={`pbtn pbtn--merge${glowMerge && level === 2 ? ' is-glow' : ''}`}
                  aria-label={`Merge ${units} into Level ${level}`}
                  disabled={!canMergeInto(save, level, kind)}
                  onClick={() => dispatch({ type: 'merge', level, kind, rng: random })}
                >
                  <Icon index={ICON.merge} />
                  Merge
                </button>
              )}
            </span>
            {glowMerge && level === 2 && !auto && (
              <p className="row__hint t-gold" role="note" data-testid="hint-first-merge">
                {HINT_FIRST_MERGE}
              </p>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function UpgradeLine({ row, onBuy }: { row: UpgradeRow; onBuy: () => void }) {
  const text = UPGRADE_TEXTS[row.id];
  const max = !row.locked && row.cost === null;
  return (
    <li className="row row--upgrade" data-testid={`upgrade-${row.id}`}>
      <span className="row__label">
        {text.name}
        <span className="t-muted">
          {' '}
          {text.value(row.effects)}
          {row.nextEffects && <> → {text.value(row.nextEffects)}</>}
        </span>
        <span
          className={`ppips${max ? ' is-max' : ''}`}
          aria-label={`Tier ${row.tier} of ${row.maxTier}`}
        >
          {Array.from({ length: row.maxTier }, (_, i) => (
            <i key={i} className={i < row.tier ? 'on' : undefined} />
          ))}
        </span>
      </span>
      <span className="row__actions">
        {row.locked ? (
          <span className="t-muted" role="status">
            Locked · {row.remainingBaseTiers} original tiers remaining. Starts at{' '}
            {formatAmount(row.firstTierCost)} golden eggs.
          </span>
        ) : max ? (
          <span className="row__max t-gold">MAX</span>
        ) : (
          <button
            type="button"
            className="pbtn pbtn--gold"
            aria-label={`Buy ${text.name} · ${formatAmount(row.cost!)} golden eggs`}
            disabled={!row.affordable}
            onClick={onBuy}
          >
            <Icon index={ICON.goldenEgg} />
            {formatAmount(row.cost!)}
          </button>
        )}
      </span>
    </li>
  );
}

function UpgradesTab({
  save,
  dispatch,
  random,
}: {
  save: SaveGame;
  dispatch: Dispatch<PrototypeAction>;
  random: () => number;
}) {
  const rows = upgradeRows(save);
  const areas = [...new Set(rows.map((row) => row.area))];
  return (
    <>
      <h2 className="panel__title">
        Upgrades
        <span className="t-gold" data-testid="upgrade-golden-eggs">
          <Icon index={ICON.goldenEgg} label="Golden eggs" />
          {formatAmount(save.goldenEggs)}
        </span>
      </h2>
      {areas.map((area) => (
        <section key={area} aria-label={AREA_NAMES[area]}>
          <h3 className="panel__area t-muted">{AREA_NAMES[area]}</h3>
          <ul className="rows">
            {rows
              .filter((row) => row.area === area)
              .map((row) => (
                <UpgradeLine
                  key={row.id}
                  row={row}
                  onBuy={() => dispatch({ type: 'upgrade', id: row.id, rng: random })}
                />
              ))}
          </ul>
        </section>
      ))}
      <CosmeticsShop save={save} dispatch={dispatch} />
    </>
  );
}
