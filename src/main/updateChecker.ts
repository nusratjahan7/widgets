import { app, net, Notification, shell } from 'electron';
import Store from 'electron-store';
import type { UpdateStatus } from '../shared/types.js';

const RELEASES_API = 'https://api.github.com/repos/nusratjahan7/widgets/releases/latest';
const RELEASES_PAGE = 'https://github.com/nusratjahan7/widgets/releases/latest';
const FIRST_CHECK_DELAY_MS = 15_000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

interface UpdateState {
  lastNotifiedVersion?: string;
}

interface LatestRelease {
  tag_name?: unknown;
  html_url?: unknown;
}

const notified = new Store<UpdateState>({ name: 'update-state' });

let status: UpdateStatus = { state: 'idle', currentVersion: app.getVersion() };
let onStatusChange: ((next: UpdateStatus) => void) | null = null;
let inFlight: Promise<UpdateStatus> | null = null;

function publish(next: UpdateStatus): void {
  status = next;
  onStatusChange?.(next);
}

function parseVersion(value: string): [number, number, number] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(value.trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function isNewerVersion(latest: string, current: string): boolean {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] > b[index];
  }
  return false;
}

async function fetchLatestRelease(): Promise<{ version: string; url: string }> {
  const response = await net.fetch(RELEASES_API, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'desktop-widgets',
    },
  });
  if (!response.ok) throw new Error(`GitHub responded with ${response.status}`);

  const data = (await response.json()) as LatestRelease;
  const tag = typeof data.tag_name === 'string' ? data.tag_name.trim() : '';
  if (!tag) throw new Error('Release tag missing');

  const url =
    typeof data.html_url === 'string' && data.html_url ? data.html_url : RELEASES_PAGE;
  return { version: tag.replace(/^v/i, ''), url };
}

function notifyAvailable(version: string, url: string): void {
  if (notified.get('lastNotifiedVersion') === version) return;
  notified.set('lastNotifiedVersion', version);
  if (!Notification.isSupported()) return;

  const notification = new Notification({
    title: 'Widgets update available',
    body: `Version ${version} is ready to download — you have ${app.getVersion()}. Click to open the release page.`,
  });
  notification.on('click', () => void shell.openExternal(url));
  notification.show();
}

export function checkForUpdates(): Promise<UpdateStatus> {
  if (inFlight) return inFlight;

  publish({ ...status, state: 'checking', error: undefined });

  inFlight = (async () => {
    try {
      const latest = await fetchLatestRelease();
      const currentVersion = app.getVersion();
      if (isNewerVersion(latest.version, currentVersion)) {
        const next: UpdateStatus = {
          state: 'available',
          currentVersion,
          latestVersion: latest.version,
          url: latest.url,
        };
        publish(next);
        notifyAvailable(latest.version, latest.url);
        return next;
      }

      const next: UpdateStatus = {
        state: 'up-to-date',
        currentVersion,
        latestVersion: latest.version,
        url: latest.url,
      };
      publish(next);
      return next;
    } catch (error) {
      console.warn('[update] check failed:', error);
      const next: UpdateStatus = {
        state: 'error',
        currentVersion: app.getVersion(),
        error: 'Could not check for updates — check your connection.',
      };
      publish(next);
      return next;
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

export function getUpdateStatus(): UpdateStatus {
  return status;
}

export async function openUpdatePage(): Promise<void> {
  await shell.openExternal(status.url ?? RELEASES_PAGE);
}

export function startUpdateChecker(onStatus: (next: UpdateStatus) => void): void {
  onStatusChange = onStatus;
  setTimeout(() => {
    void checkForUpdates();
    setInterval(() => void checkForUpdates(), CHECK_INTERVAL_MS);
  }, FIRST_CHECK_DELAY_MS);
}
