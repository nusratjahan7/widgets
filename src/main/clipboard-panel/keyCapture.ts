import { globalShortcut } from 'electron';

/**
 * Linux-only keyboard capture for the clipboard panel's search field.
 *
 * The panel is a non-focusable notification window (see controller.ts): it must
 * never become the active window, or Cinnamon docks with intelligent hiding
 * (Plank dodge-active, auto-hidden panels) reveal themselves. Such a window
 * cannot receive X keyboard focus — `setFocusable(true)` + `focus()` is a no-op
 * on it — so plain `<input>` keystrokes never arrive.
 *
 * Instead the query is typed while the previous app keeps focus and the keys are
 * read here. `globalShortcut` is used rather than a passive hook (uiohook): it
 * consumes the keystroke, so letters meant for the search do not also land in
 * the app behind the panel. It only grabs single keys, so capture is armed while
 * the panel is open and released on hide.
 */

export interface KeyCaptureHandlers {
  /** A printable character to append to the query. */
  input(text: string): void;
  backspace(): void;
  enter(): void;
  escape(): void;
  tab(shift: boolean): void;
  move(direction: 'up' | 'down' | 'left' | 'right'): void;
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIGITS = '0123456789';
const SHIFTED_DIGITS = ['!', '@', '#', '$', '%', '^', '&', '*', '(', ')'];

const PLAIN_SYMBOLS: Record<string, string> = {
  Space: ' ',
  ';': ';',
  '=': '=',
  ',': ',',
  '.': '.',
  '/': '/',
  "'": "'",
  '[': '[',
  '\\': '\\',
  ']': ']',
  '`': '`',
  '-': '-',
};

const SHIFTED_SYMBOLS: Record<string, string> = {
  'Shift+;': ':',
  'Shift+=': '+',
  'Shift+,': '<',
  'Shift+.': '>',
  'Shift+/': '?',
  "Shift+'": '"',
  'Shift+[': '{',
  'Shift+\\': '|',
  'Shift+]': '}',
  'Shift+`': '~',
  'Shift+-': '_',
};

const KEY_ACTIONS: Record<string, (handlers: KeyCaptureHandlers) => void> = {
  Backspace: (handlers) => handlers.backspace(),
  Return: (handlers) => handlers.enter(),
  Escape: (handlers) => handlers.escape(),
  Tab: (handlers) => handlers.tab(false),
  'Shift+Tab': (handlers) => handlers.tab(true),
  Up: (handlers) => handlers.move('up'),
  Down: (handlers) => handlers.move('down'),
  Left: (handlers) => handlers.move('left'),
  Right: (handlers) => handlers.move('right'),
};

function bindings(): [string, (handlers: KeyCaptureHandlers) => void][] {
  const list: [string, (handlers: KeyCaptureHandlers) => void][] = [];

  for (const letter of LETTERS) {
    list.push([letter, (handlers) => handlers.input(letter.toLowerCase())]);
    list.push([`Shift+${letter}`, (handlers) => handlers.input(letter)]);
  }
  DIGITS.split('').forEach((digit, index) => {
    list.push([digit, (handlers) => handlers.input(digit)]);
    list.push([`Shift+${digit}`, (handlers) => handlers.input(SHIFTED_DIGITS[index] ?? digit)]);
  });
  for (const [key, char] of Object.entries(PLAIN_SYMBOLS)) {
    list.push([key, (handlers) => handlers.input(char)]);
  }
  for (const [key, char] of Object.entries(SHIFTED_SYMBOLS)) {
    list.push([key, (handlers) => handlers.input(char)]);
  }
  for (const [key, action] of Object.entries(KEY_ACTIONS)) list.push([key, action]);

  return list;
}

export class PanelKeyCapture {
  private handlers: KeyCaptureHandlers | null = null;
  private armed = false;
  private visible: () => boolean = () => true;

  /** Delivers keys to `handlers` until `stop()`. Safe to call repeatedly. */
  start(handlers: KeyCaptureHandlers, visible: () => boolean): void {
    this.handlers = handlers;
    this.visible = visible;
    if (this.armed) return;

    this.armed = true;
    const unbound: string[] = [];
    for (const [accelerator, action] of bindings()) {
      try {
        if (!globalShortcut.register(accelerator, () => this.dispatch(action))) unbound.push(accelerator);
      } catch {
        unbound.push(accelerator);
      }
    }

    if (unbound.length > 0) {
      // Another app can own a key. Keep the rest and note it once.
      console.warn(`[clipboard-panel] keys already taken by another app: ${unbound.join(', ')}`);
    }
  }

  /** Stops capturing and hands the keys back to the focused app. */
  stop(): void {
    this.handlers = null;
    if (!this.armed) return;
    this.armed = false;

    for (const [accelerator] of bindings()) {
      try {
        globalShortcut.unregister(accelerator);
      } catch {
        // Unregistering an accelerator we do not own is harmless.
      }
    }
  }

  private dispatch(action: (handlers: KeyCaptureHandlers) => void): void {
    if (!this.handlers || !this.visible()) return;
    action(this.handlers);
  }
}
