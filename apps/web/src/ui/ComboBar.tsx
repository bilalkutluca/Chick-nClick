import { formatMultiplier } from '@chicken-farm/shared';
import type { Layout } from './useLayout';

export interface ComboBarProps {
  /** The bar, 0 (empty) to 1 (full) */
  fill: number;
  /** The combo multiplier of manual clicks now */
  multiplier: number;
  layout: Layout;
}

/** Next to the ring: vertical in the side layout, horizontal under the ring in the bottom layout (GDD §1, §3.2). */
export function ComboBar({ fill, multiplier, layout }: ComboBarProps) {
  const max = fill >= 1;
  const vertical = layout === 'side';
  return (
    <div className={`combo combo--${vertical ? 'vertical' : 'horizontal'}`} lang="en">
      <span
        className={`pbar pbar--combo${vertical ? ' pbar--vertical' : ''}${max ? ' is-max' : ''}`}
        role="meter"
        aria-label="Combo"
        aria-orientation={vertical ? 'vertical' : 'horizontal'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(fill * 100)}
        aria-valuetext={`×${formatMultiplier(multiplier)}`}
        data-testid="combo-bar"
      >
        <span className="pbar__fill" style={{ '--value': fill } as React.CSSProperties} />
      </span>
      <span className={`combo__multiplier${max ? ' t-gold' : ' t-muted'}`} data-testid="combo">
        ×{formatMultiplier(multiplier)}
      </span>
    </div>
  );
}
