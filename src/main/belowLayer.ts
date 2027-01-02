import { execFile, execFileSync } from 'node:child_process';
import type { BrowserWindow } from 'electron';
import { sessionIsX11 } from './x11.js';

/**
 * Widgets use ordinary windows pinned to the bottom of the stack with the EWMH
 * "below" hint (the same recipe conky uses for desktop widgets).
 *
 * `_NET_WM_WINDOW_TYPE_DESKTOP` would exclude them from Cinnamon's Overview and
 * Alt+Tab by itself, but Muffin stacks Nemo's desktop window above other
 * desktop-type windows, so pointer events never reach the widgets. Instead we
 * use normal windows and add `_NET_WM_STATE_SKIP_TASKBAR`, which is what makes
 * Cinnamon's Overview/Expo/Alt+Tab ignore them. Electron's own `skipTaskbar`
 * flag is a no-op on Linux, so both hints go through wmctrl.
 */

let availability: boolean | null = null;
let warned = false;

export function belowLayerAvailable(): boolean {
  if (availability !== null) return availability;

  if (process.platform !== 'linux') {
    availability = false;
    return availability;
  }

  try {
    execFileSync('wmctrl', ['-m'], { stdio: 'ignore', timeout: 2000 });
    availability = true;
  } catch {
    availability = false;
  }
  return availability;
}

function windowHandle(win: BrowserWindow): number | null {
  if (win.isDestroyed()) return null;
  const handle = win.getNativeWindowHandle();
  return handle.length >= 4 ? handle.readUInt32LE(0) : null;
}

export function applyBelowLayer(win: BrowserWindow): void {
  if (process.platform !== 'linux') return;

  if (!sessionIsX11()) {
    if (!warned) {
      warned = true;
      console.warn('[widgets] Wayland session: compositors do not allow pinning windows below others or free positioning; use an X11 session for the full desktop behavior.');
    }
    return;
  }

  if (!belowLayerAvailable()) {
    if (!warned) {
      warned = true;
      console.warn('[widgets] wmctrl is missing: widgets cannot be pinned below other windows or hidden from the Overview. Install it with `sudo apt install wmctrl`.');
    }
    return;
  }

  const xid = windowHandle(win);
  if (xid === null) return;

  const id = `0x${xid.toString(16)}`;
  execFile('wmctrl', ['-i', '-r', id, '-b', 'add,below,skip_taskbar'], { timeout: 3000 }, (error) => {
    if (error && !warned) {
      warned = true;
      console.warn('[widgets] could not apply the below layer:', error.message);
    }
  });

  // Re-mapping a sticky window sets the urgency hint on some WMs; passive
  // widgets should never ask for attention.
  execFile('wmctrl', ['-i', '-r', id, '-b', 'remove,demands_attention'], () => {});
}
