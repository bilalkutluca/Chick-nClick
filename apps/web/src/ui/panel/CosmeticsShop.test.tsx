import { useReducer } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import {
  COSMETICS,
  cosmeticsOf,
  UPGRADE_IDS,
  UPGRADES,
  newSave,
  type SaveGame,
} from '@chicken-farm/shared';
import { CosmeticsShop } from './CosmeticsShop';
import { newPrototype, prototypeReducer } from '../../engine/prototype';
import { newGame, prestigeNow } from '../../engine/game';
import { loadLocalSave, writeLocalSave } from '../../services/local-save';

const complete = (): SaveGame => ({
  ...newSave(),
  xp: 1e24,
  goldenEggs: COSMETICS.meadow.price,
  upgrades: Object.fromEntries(UPGRADE_IDS.map((id) => [id, UPGRADES[id].maxTier])),
});
function Harness({ save }: { save: SaveGame }) {
  const [state, dispatch] = useReducer(prototypeReducer, newPrototype(newGame(save)));
  return (
    <>
      <output aria-label="Golden eggs">{state.game.save.goldenEggs}</output>
      <CosmeticsShop save={state.game.save} dispatch={dispatch} />
    </>
  );
}
it('previews every decoration while locked and prevents purchases', () => {
  render(<Harness save={newSave()} />);
  expect(
    within(screen.getByRole('region', { name: 'Coop decorations' })).getByRole('status'),
  ).toHaveTextContent('168 gameplay tiers remaining');
  expect(screen.getAllByRole('img')).toHaveLength(3);
  for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled();
});
it('buys once at exact affordability and equips/unequips without another charge', () => {
  render(<Harness save={complete()} />);
  const row = screen.getByTestId('cosmetic-meadow');
  fireEvent.click(within(row).getByRole('button', { name: 'Buy Meadow Garland' }));
  expect(screen.getByLabelText('Golden eggs')).toHaveTextContent('0');
  expect(within(row).queryByRole('button', { name: /Buy/ })).toBeNull();
  fireEvent.click(within(row).getByRole('button', { name: 'Equip Meadow Garland' }));
  expect(row).toHaveTextContent('Equipped');
  fireEvent.click(within(row).getByRole('button', { name: 'Unequip Meadow Garland' }));
  expect(row).toHaveTextContent('Owned');
  expect(screen.getByLabelText('Golden eggs')).toHaveTextContent('0');
  expect(within(screen.getByTestId('cosmetic-royal')).getByRole('button')).toBeDisabled();
  expect(screen.getAllByText('Not enough golden eggs')).toHaveLength(2);
});
it('retains ownership/equipped decoration through real engine prestige and local save/load', () => {
  const initial = newPrototype(newGame(complete()));
  const bought = prototypeReducer(initial, { type: 'buyCosmetic', id: 'meadow' });
  const equipped = prototypeReducer(bought, { type: 'equipCosmetic', id: 'meadow' });
  const after = prestigeNow({
    ...equipped.game,
    save: { ...equipped.game.save, runMaxLevel: { chicken: 6, clicker: 0 } },
  });
  expect(after.save.prestigeCount).toBe(1);
  expect(cosmeticsOf(after.save)).toEqual({ owned: ['meadow'], equipped: 'meadow' });
  expect(
    writeLocalSave(localStorage, { save: after.save, playedMs: 0, firstPrestigeAfterMs: null }),
  ).toBe(true);
  expect(loadLocalSave(localStorage)?.save.upgrades).toEqual(after.save.upgrades);
  localStorage.clear();
});
