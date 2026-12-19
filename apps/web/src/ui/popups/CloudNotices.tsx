// What the server has to tell the player (PBI-34, ADR 0003), the same in the game screen and in the prototype: the
// windows of the return summary, of another device and of the flag notice, and the "Farm server offline" strip.
import { SERVER_OFFLINE, SERVER_OFFLINE_HINT } from '../../content/popup-texts';
import type { Cloud } from '../../prototype/useCloud';
import '../kit/ui-tokens.css';
import '../kit/buttons/buttons.css';
import '../kit/windows/windows.css';
import './cloud-notices.css';
import { AnotherDeviceWindow, FlagNotice, OfflineWindow } from './Popups';

export function CloudNotices({ cloud }: { cloud: Cloud }) {
  return (
    <div className="pixel-ui">
      {cloud.offline && <OfflineWindow summary={cloud.offline} onCollect={cloud.collectOffline} />}
      {cloud.link === 'replaced' && <AnotherDeviceWindow onContinue={cloud.continueHere} />}
      {cloud.flagged && <FlagNotice onClose={cloud.dismissFlag} />}
    </div>
  );
}

/** UC-1: the game stays playable while the free server wakes up or is away, and says so. Under the top bar. */
export function ServerOfflineStrip() {
  return (
    <p className="pstrip server-strip" role="status" lang="en" data-testid="server-offline">
      <span>
        <strong>{SERVER_OFFLINE}</strong> {SERVER_OFFLINE_HINT}
      </span>
    </p>
  );
}
