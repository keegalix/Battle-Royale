// STUB: a start line. To be replaced.
import type { GameUi, UiHost } from '../shared/view.ts';
export function createUi(root: HTMLElement, host: UiHost): GameUi {
  const el = document.createElement('div'); el.style.cssText = 'position:absolute;inset:auto 0 40px;text-align:center;font:600 20px Barlow,sans-serif;color:#2e2b2b'; root.append(el);
  return { screen: 'loading', get modal() { return this.screen !== 'game'; }, show(s) { this.screen = s; el.textContent = s === 'menu' ? 'Press Enter to start' : ''; }, progress(_k, t) { el.textContent = t; }, update() {}, idle() { if (host.input.ui().ok) host.start(); } };
}
