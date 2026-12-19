import { browserCloudApi } from './env';
import { Prototype } from './prototype/Prototype';
import { PasswordReset } from './PasswordReset';
import { GameScreen } from './ui/GameScreen';
import { LegalPage, legalDocumentOf } from './ui/LegalPage';
import { SpritePreview } from './ui/SpritePreview';
// Capture once and remove the secret from browser history before rendering or making requests.
const resetToken = new URLSearchParams(window.location.hash.slice(1)).get('resetToken');
if (resetToken)
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
export function App() {
  if (resetToken) return <PasswordReset token={resetToken} />;
  const query = new URLSearchParams(window.location.search);
  // The privacy policy and the KVKK notice (PBI-33)
  const legal = legalDocumentOf(query.get('page'));
  if (legal) return <LegalPage document={legal} />;
  const ui = query.get('ui');
  if (ui === 'sprites') return <SpritePreview />;
  // The game screen of Epic 4 is the game. The prototype of PBI-06 (plain tables and buttons) stays at ?ui=prototype
  // for comparing the rules. Both play on the farm server (PBI-34).
  return ui === 'prototype' ? (
    <Prototype cloudApi={browserCloudApi} />
  ) : (
    <GameScreen cloudApi={browserCloudApi} />
  );
}
