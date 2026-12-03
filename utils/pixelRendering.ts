import { Platform } from 'react-native';

/**
 * Ensures pixel art scales with hard edges.
 *
 * server/index.js injects the same rule into the production HTML head, which
 * applies before first paint. But `expo start --web` serves through Metro and
 * never touches Express, so without this the whole dev loop art-directs a
 * bilinear-smoothed version of the app. Injected from JS so both paths agree.
 */
export const ensurePixelRendering = (): void => {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  if (document.getElementById('boodays-pixel-rendering')) return;

  const style = document.createElement('style');
  style.id = 'boodays-pixel-rendering';
  style.textContent =
    'img, canvas { image-rendering: pixelated; image-rendering: crisp-edges; }';
  document.head.appendChild(style);
};
