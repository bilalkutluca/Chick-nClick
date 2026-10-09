import { useEffect, useState } from 'react';
import chickenSprite from './assets/sprites/chicken-base.png';
import { getHealth } from './services/apiClient';

type ServerStatus = 'checking' | 'online' | 'offline';

const statusText: Record<ServerStatus, string> = {
  checking: 'Checking farm server...',
  online: 'Farm server online',
  offline: 'Farm server offline',
};

// Placeholder until the new game (docs/game-design.md) is built; it keeps staging and its health check alive.
export function App() {
  const [serverStatus, setServerStatus] = useState<ServerStatus>('checking');

  useEffect(() => {
    const controller = new AbortController();
    getHealth(controller.signal)
      .then(() => setServerStatus('online'))
      .catch(() => {
        if (!controller.signal.aborted) setServerStatus('offline');
      });
    return () => controller.abort();
  }, []);

  return (
    <main className="placeholder">
      <img className="sprite" src={chickenSprite} alt="Chicken" width={128} height={128} />
      <h1 className="title">Chick&apos;nClick</h1>
      <p>A new version of the game is being built.</p>
      <p className={`server server--${serverStatus}`} role="status">
        {statusText[serverStatus]}
      </p>
    </main>
  );
}
