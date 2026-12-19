// ?ui=sprites: every chicken and auto-clicker level side by side, at 1× (24 px, close to the 28–30 px of a phone
// coop, PBI-37 AC 2) and at 2×, on the coop's grass. Whole-number scales only, so every art pixel is the same size.
// For the readability check of the PO and the phone test (PBI-49); not part of the game.
import type { CSSProperties } from 'react';
import {
  CHICKEN_FRAME,
  CHICKEN_SPRITES,
  CLICKER_ANIMATION,
  CLICKER_SPRITES,
  firstIdleFrame,
  type ClickerSprite,
} from './sprites';
import './kit/ui-tokens.css';

const GRASS = '#5a9a3a';
const SCALES = [1, 2] as const;
const label: CSSProperties = { color: '#fff', textShadow: '0 0 2px #000, 0 1px 0 #000' };

/** One frame of a clicker's idle image, cut out of the strip */
function ClickerFrame({ sprite, scale }: { sprite: ClickerSprite; scale: number }) {
  const [width, height] = CLICKER_ANIMATION.frame_size;
  return (
    <span
      role="img"
      aria-label={`Level ${sprite.level} auto-clicker (${sprite.skin})`}
      style={{
        display: 'inline-block',
        width: width * scale,
        height: height * scale,
        backgroundImage: `url(${sprite.idle})`,
        backgroundSize: `${width * sprite.idleFrames * scale}px ${height * scale}px`,
        backgroundPosition: `-${firstIdleFrame(sprite) * width * scale}px 0`,
        imageRendering: 'pixelated',
      }}
    />
  );
}

export function SpritePreview() {
  return (
    <main
      className="pixel-ui"
      style={{ padding: 16, background: 'var(--background)', minHeight: '100vh' }}
    >
      <h1>Level visuals</h1>
      {SCALES.map((scale) => (
        <section key={scale} aria-label={`Chickens at ${scale}×`}>
          <h2>
            Chickens · {scale}× ({CHICKEN_FRAME * scale} px)
          </h2>
          <ul style={{ display: 'flex', gap: 8, padding: 8, listStyle: 'none', background: GRASS }}>
            {CHICKEN_SPRITES.map((sprite) => (
              <li key={sprite.level} style={{ textAlign: 'center' }}>
                <img
                  src={sprite.still}
                  alt={`Level ${sprite.level} chicken (${sprite.skin})`}
                  width={CHICKEN_FRAME * scale}
                  height={CHICKEN_FRAME * scale}
                  style={{ imageRendering: 'pixelated' }}
                />
                <div style={label}>{sprite.level}</div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section aria-label="Auto-clickers">
        <h2>Auto-clickers · 2×</h2>
        <ul style={{ display: 'flex', gap: 8, listStyle: 'none', padding: 0 }}>
          {CLICKER_SPRITES.map((sprite) => (
            <li key={sprite.level} style={{ textAlign: 'center' }}>
              <ClickerFrame sprite={sprite} scale={2} />
              <div>{sprite.level}</div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
