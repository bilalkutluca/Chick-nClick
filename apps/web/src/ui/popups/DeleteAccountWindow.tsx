// "Delete account" (PBI-33, GDD §6.5): says what goes, asks once, and after the server has deleted everything says so and
// starts a new game. Nothing is deleted before the button is pressed, and the safe button has the focus.
import { useState } from 'react';
import {
  DELETE_CONFIRM,
  DELETE_DONE,
  DELETE_DONE_TITLE,
  DELETE_FLAG_NOTE,
  DELETE_INTRO,
  DELETE_ITEMS,
  DELETE_OTHER_ERROR,
  DELETE_RESTART,
  DELETE_TITLE,
  DELETE_UNREACHABLE,
} from '../../content/account-texts';
import type { Cloud } from '../../prototype/useCloud';
import { LegalLinks } from './LegalLinks';
import { Window } from './Popups';

export function DeleteAccountWindow({
  cloud,
  onClose,
  onRestart,
}: {
  cloud: Cloud;
  onClose: () => void;
  /** After the deletion: the page starts again, as a new player */
  onRestart: () => void;
}) {
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    setProblem(null);
    const outcome = await cloud.deleteAccount();
    setBusy(false);
    if (outcome.kind === 'deleted') setDone(true);
    else setProblem(outcome.kind === 'unreachable' ? DELETE_UNREACHABLE : DELETE_OTHER_ERROR);
  }

  if (done) {
    return (
      <Window
        id="deleted"
        title={DELETE_DONE_TITLE}
        frame="neutral"
        onClose={onRestart}
        closable={false}
      >
        <p className="popup__big" data-testid="account-deleted">
          {DELETE_DONE}
        </p>
        <div className="pwin__actions">
          <button type="button" className="pbtn" data-autofocus onClick={onRestart}>
            {DELETE_RESTART}
          </button>
        </div>
      </Window>
    );
  }

  return (
    <Window id="delete" title={DELETE_TITLE} frame="danger" onClose={onClose}>
      <p>{DELETE_INTRO}</p>
      <ul>
        {DELETE_ITEMS.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p className="t-muted">{DELETE_FLAG_NOTE}</p>
      <LegalLinks />
      {problem && (
        <p className="paccount__error" role="alert">
          {problem}
        </p>
      )}
      <div className="pwin__actions">
        <button type="button" className="pbtn" data-autofocus disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="pbtn pbtn--danger"
          disabled={busy}
          onClick={() => void confirm()}
        >
          {busy ? 'Deleting…' : DELETE_CONFIRM}
        </button>
      </div>
    </Window>
  );
}
