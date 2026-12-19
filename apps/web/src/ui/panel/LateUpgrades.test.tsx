import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { BASE_UPGRADE_IDS, UPGRADES, newSave, type SaveGame } from '@chicken-farm/shared';
import { Panel } from './Panel';
import { buyUpgradeTier, newGame } from '../../engine/game';
function Harness({ save }: { save: SaveGame }) {
  const [game, setGame] = useState({ ...newGame(), save });
  return (
    <Panel
      save={game.save}
      tab="upgrades"
      onTab={() => {}}
      random={() => 0.99}
      dispatch={(action) => {
        if (action.type === 'upgrade') setGame((g) => buyUpgradeTier(g, action.id, () => 0.99));
      }}
    />
  );
}
const complete = () => Object.fromEntries(BASE_UPGRADE_IDS.map((id) => [id, UPGRADES[id].maxTier]));
it('distinguishes a locked branch from MAX and shows remaining tiers and shared starting price', () => {
  render(
    <Harness
      save={{
        ...newSave(),
        upgrades: { ...complete(), offlineLimit: UPGRADES.offlineLimit.maxTier - 1 },
      }}
    />,
  );
  const row = screen.getByTestId('upgrade-lateManualCritMultiplier');
  expect(row).toHaveTextContent('Locked · 1 original tiers remaining');
  expect(row).not.toHaveTextContent('MAX');
  expect(within(row).queryByRole('button')).toBeNull();
  expect(row).toHaveTextContent('Starts at');
});
it('buys exact-affordability tiers, shows the effect/next cost and retains MAX at the cap', () => {
  const id = 'lateManualCritMultiplier';
  render(
    <Harness save={{ ...newSave(), upgrades: complete(), goldenEggs: UPGRADES[id].baseCost }} />,
  );
  const row = screen.getByTestId('upgrade-' + id);
  expect(row).toHaveTextContent('×8');
  expect(row).toHaveTextContent('×8.5');
  fireEvent.click(within(row).getByRole('button'));
  expect(within(row).getByLabelText('Tier 1 of ' + UPGRADES[id].maxTier)).toBeInTheDocument();
  expect(within(row).getByRole('button')).toBeDisabled();
  expect(screen.getByTestId('upgrade-golden-eggs')).toHaveTextContent('0');
});
it('renders the completed branch as MAX with no purchase action', () => {
  const id = 'lateManualCritMultiplier';
  render(
    <Harness save={{ ...newSave(), upgrades: { ...complete(), [id]: UPGRADES[id].maxTier } }} />,
  );
  const row = screen.getByTestId('upgrade-' + id);
  expect(row).toHaveTextContent('MAX');
  expect(within(row).queryByRole('button')).toBeNull();
});
