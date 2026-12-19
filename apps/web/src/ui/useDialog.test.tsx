import { fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useDialog } from './useDialog';

function Dialog({
  name,
  onClose,
  children,
}: {
  name: string;
  onClose: () => void;
  children?: React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const onKeyDown = useDialog(box, onClose);
  return (
    <div ref={box} role="dialog" aria-label={name} tabIndex={-1} onKeyDown={onKeyDown}>
      {children}
    </div>
  );
}

function Nested({ onOuter, onInner }: { onOuter: () => void; onInner: () => void }) {
  // The inner window opens from the outer one, as a confirmation opens from a menu
  const [inner, setInner] = useState(false);
  return (
    <Dialog name="Outer" onClose={onOuter}>
      <button type="button" onClick={() => setInner(true)}>
        Open inner
      </button>
      {inner && (
        <Dialog
          name="Inner"
          onClose={() => {
            onInner();
            setInner(false);
          }}
        >
          <button type="button">Inner button</button>
        </Dialog>
      )}
    </Dialog>
  );
}

describe('useDialog', () => {
  it('closes only the top window with Escape', () => {
    const onOuter = vi.fn();
    const onInner = vi.fn();
    render(<Nested onOuter={onOuter} onInner={onInner} />);
    const opener = screen.getByRole('button', { name: 'Open inner' });
    expect(opener).toHaveFocus();
    fireEvent.click(opener);
    expect(screen.getByRole('button', { name: 'Inner button' })).toHaveFocus();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onInner).toHaveBeenCalledOnce();
    expect(onOuter).not.toHaveBeenCalled();
    // The focus goes back to the button that opened the inner window
    expect(opener).toHaveFocus();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onOuter).toHaveBeenCalledOnce();
  });

  it('focuses the window itself when nothing in it can take the focus, and ignores other keys', () => {
    const onClose = vi.fn();
    render(<Dialog name="Empty" onClose={onClose} />);
    const dialog = screen.getByRole('dialog', { name: 'Empty' });
    expect(dialog).toHaveFocus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    fireEvent.keyDown(dialog, { key: 'Enter' });
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(dialog).toHaveFocus();
    expect(onClose).not.toHaveBeenCalled();
  });
});
