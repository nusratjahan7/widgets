import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { promisify } from 'node:util';
import { powerMonitor } from 'electron';

const execFileAsync = promisify(execFile);

const DISPLAY_DEVICE = '/org/freedesktop/UPower/devices/DisplayDevice';
const PERCENTAGE_PATTERN = /^\s*percentage:\s*([0-9]+(?:\.[0-9]+)?)%/m;
const POLL_MS = 15_000;
const EVENT_DEBOUNCE_MS = 200;
const MONITOR_RETRY_MS = 10_000;

let current: number | null = null;
let onUpdate: (() => void) | null = null;
let pollTimer: NodeJS.Timeout | null = null;
let eventTimer: NodeJS.Timeout | null = null;
let monitor: ChildProcess | null = null;
let monitorRetry: NodeJS.Timeout | null = null;
let watching = false;

export function getBattery(): number | null {
  return current;
}

/** UPower's DisplayDevice percentage is what GNOME Shell's top bar shows. */
async function readPercentage(): Promise<number | null> {
  if (process.platform !== 'linux') return null;
  try {
    const { stdout } = await execFileAsync('upower', ['-i', DISPLAY_DEVICE], {
      env: { ...process.env, LC_ALL: 'C' },
      timeout: 4000,
    });
    const raw = PERCENTAGE_PATTERN.exec(stdout)?.[1];
    if (!raw) return null;
    const value = Number(raw);
    if (!Number.isFinite(value)) return null;
    return Math.min(100, Math.max(0, Math.round(value)));
  } catch {
    return null;
  }
}

async function refreshAndNotify(): Promise<void> {
  const next = await readPercentage();
  current = next;
  if (watching) onUpdate?.();
}

function scheduleRefresh(): void {
  if (!watching || eventTimer) return;
  eventTimer = setTimeout(() => {
    eventTimer = null;
    void refreshAndNotify();
  }, EVENT_DEBOUNCE_MS);
}

function startMonitor(): void {
  if (!watching || process.platform !== 'linux') return;
  const child = spawn('upower', ['--monitor-detail'], {
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  monitor = child;
  child.stdout?.on('data', scheduleRefresh);
  child.on('error', () => {
    if (monitor !== child) return;
    monitor = null;
  });
  child.on('exit', () => {
    if (monitor !== child || !watching) return;
    monitor = null;
    monitorRetry = setTimeout(startMonitor, MONITOR_RETRY_MS);
    monitorRetry.unref?.();
  });
}

export function startBatteryWatch(onUpdateCallback: () => void): void {
  if (watching) return;
  watching = true;
  onUpdate = onUpdateCallback;

  void refreshAndNotify();
  pollTimer = setInterval(() => void refreshAndNotify(), POLL_MS);
  pollTimer.unref?.();
  powerMonitor.on('resume', () => void refreshAndNotify());
  startMonitor();
}

export function stopBatteryWatch(): void {
  watching = false;
  onUpdate = null;
  if (pollTimer) clearInterval(pollTimer);
  if (eventTimer) clearTimeout(eventTimer);
  if (monitorRetry) clearTimeout(monitorRetry);
  pollTimer = null;
  eventTimer = null;
  monitorRetry = null;
  if (monitor) {
    monitor.removeAllListeners();
    monitor.kill();
    monitor = null;
  }
}
