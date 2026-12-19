import type { Dispatch } from 'react';
import {
  COSMETICS,
  COSMETIC_IDS,
  cosmeticsUnlocked,
  cosmeticsOf,
  equippedCosmetic,
  formatAmount,
  remainingCosmeticUpgradeTiers,
  type SaveGame,
} from '@chicken-farm/shared';
import { COSMETIC_NAMES } from '../../content/cosmetic-texts';
import type { PrototypeAction } from '../../engine/prototype';
import '../cosmetics.css';
import { spriteOf } from '../sprites';

export function CosmeticsShop({
  save,
  dispatch,
}: {
  save: SaveGame;
  dispatch: Dispatch<PrototypeAction>;
}) {
  const unlocked = cosmeticsUnlocked(save);
  const equipped = equippedCosmetic(save);
  return (
    <section aria-label="Coop decorations">
      <h3 className="panel__area">Coop decorations</h3>
      <p className="t-muted cosmetic-help">Optional looks only. No production or stat bonuses.</p>
      {!unlocked && (
        <p role="status">
          Locked · {remainingCosmeticUpgradeTiers(save)} gameplay tiers remaining.
        </p>
      )}
      <ul className="rows">
        {COSMETIC_IDS.map((id) => {
          const owned = cosmeticsOf(save).owned.includes(id);
          const active = equipped === id;
          const name = COSMETIC_NAMES[id];
          const affordable = COSMETICS[id].price <= save.goldenEggs;
          return (
            <li className="row cosmetic-card" key={id} data-testid={`cosmetic-${id}`}>
              <div
                className="cosmetic-preview coop-decoration"
                data-decoration={id}
                role="img"
                aria-label={`${name} preview`}
              >
                <img src={spriteOf('chicken', 1).still} width={48} height={48} alt="" />
              </div>
              <span className="row__label">
                {name}
                <span className="t-muted">
                  {owned
                    ? active
                      ? 'Equipped'
                      : 'Owned'
                    : `${formatAmount(COSMETICS[id].price)} golden eggs`}
                </span>
              </span>
              <div className="row__actions">
                {owned ? (
                  <button
                    type="button"
                    className="pbtn"
                    disabled={!unlocked}
                    onClick={() => dispatch({ type: 'equipCosmetic', id: active ? null : id })}
                  >
                    {active ? `Unequip ${name}` : `Equip ${name}`}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="pbtn pbtn--gold"
                    disabled={!unlocked || !affordable}
                    onClick={() => dispatch({ type: 'buyCosmetic', id })}
                  >
                    {unlocked ? `Buy ${name}` : `Locked: ${name}`}
                  </button>
                )}
                {!owned && unlocked && !affordable && (
                  <span className="t-muted">Not enough golden eggs</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
