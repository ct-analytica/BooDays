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
  // Must match server/index.js. Set on the root: image-rendering inherits, and
  // react-native-web paints <Image> as a DIV with background-image, so a rule
  // targeting `img` styles only the hidden accessibility element.
  style.textContent =
    'html { image-rendering: crisp-edges; image-rendering: pixelated; }';
  document.head.appendChild(style);
};
