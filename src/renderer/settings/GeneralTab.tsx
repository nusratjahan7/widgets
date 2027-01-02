import { useEffect, useState } from 'react';
import type { SettingsSnapshot, UpdateStatus } from '../../shared/types';
import type { SettingsController } from './useSettings';

interface GeneralTabProps {
  snapshot: SettingsSnapshot;
  controller: SettingsController;
}

function updateMessage(update: UpdateStatus | null): string {
  if (!update || update.state === 'idle') return 'Checks GitHub Releases automatically.';
  if (update.state === 'checking') return 'Checking for updates…';
  if (update.state === 'available') {
    return `Version ${update.latestVersion} is available — download it from GitHub.`;
  }
  if (update.state === 'up-to-date') return "You're on the latest version.";
  return update.error ?? 'Could not check for updates.';
}

export function GeneralTab({ snapshot, controller }: GeneralTabProps) {
  const { autostart, locked, keepDockIcon } = snapshot.settings;
  const [update, setUpdate] = useState<UpdateStatus | null>(null);

  useEffect(() => {
    let alive = true;
    window.widgets
      .getUpdateStatus()
      .then((next) => {
        if (alive) setUpdate(next);
      })
      .catch((error: unknown) => console.error('[update] status failed', error));

    const off = window.widgets.onUpdateStatus(setUpdate);
    return () => {
      alive = false;
      off();
    };
  }, []);

  return (
    <>
      <header className="settings-header">
        <div>
          <h1 className="settings-title">General</h1>
          <p className="settings-subtitle">Settings that affect the app as a whole.</p>
        </div>
      </header>

      <div className="settings-panel px-4">
        <div className="settings-field">
          <div className="settings-field-head">
            <div>
              <span className="settings-label">Start at login</span>
              <p className="settings-help">Launch Desktop Widgets when you sign in.</p>
            </div>
            <button
              type="button"
              className="settings-switch"
              role="switch"
              aria-checked={autostart}
              aria-label="Start at login"
              data-on={autostart}
              onClick={() => void controller.setSettings({ autostart: !autostart })}
            />
          </div>
        </div>

        <div className="settings-field">
          <div className="settings-field-head">
            <div>
              <span className="settings-label">Keep a dock icon while Settings is closed</span>
              <p className="settings-help">
                Adds a tiny invisible placeholder window so the panel keeps an app entry. It may also show up in
                Alt+Tab and task switchers. Off by default — use the tray icon to reopen Settings.
              </p>
            </div>
            <button
              type="button"
              className="settings-switch"
              role="switch"
              aria-checked={keepDockIcon}
              aria-label="Keep a dock icon while Settings is closed"
              data-on={keepDockIcon}
              onClick={() => void controller.setSettings({ keepDockIcon: !keepDockIcon })}
            />
          </div>
        </div>

        <div className="settings-field">
          <div className="settings-field-head">
            <div>
              <span className="settings-label">Lock all positions</span>
              <p className="settings-help">Disables dragging and resizing for every widget.</p>
            </div>
            <button
              type="button"
              className="settings-switch"
              role="switch"
              aria-checked={locked}
              aria-label="Lock all positions"
              data-on={locked}
              onClick={() => void controller.setSettings({ locked: !locked })}
            />
          </div>
        </div>

        <div className="settings-field">
          <div className="settings-field-head">
            <div>
              <span className="settings-label">Reload widgets</span>
              <p className="settings-help">Recreate every widget window without restarting the app.</p>
            </div>
            <button type="button" className="settings-btn" onClick={() => void window.widgets.reloadWidgets()}>
              Reload
            </button>
          </div>
        </div>

        <div className="settings-field">
          <div className="settings-field-head">
            <div>
              <span className="settings-label">Version {update?.currentVersion ?? '…'}</span>
              <p className="settings-help">{updateMessage(update)}</p>
            </div>
            <div className="settings-field-actions">
              {update?.state === 'available' ? (
                <button
                  type="button"
                  className="settings-btn settings-btn-primary"
                  onClick={() => void window.widgets.openUpdatePage()}
                >
                  Download v{update.latestVersion}
                </button>
              ) : null}
              <button
                type="button"
                className="settings-btn"
                disabled={update?.state === 'checking'}
                onClick={() => void window.widgets.checkForUpdates().then(setUpdate)}
              >
                {update?.state === 'checking' ? 'Checking…' : 'Check for updates'}
              </button>
            </div>
          </div>
        </div>

        <div className="settings-field">
          <div className="settings-field-head">
            <div>
              <span className="settings-label">Quit Desktop Widgets</span>
              <p className="settings-help">Stop the app and remove every widget from the desktop.</p>
            </div>
            <button
              type="button"
              className="settings-btn settings-btn-danger"
              onClick={() => void window.widgets.quitApp()}
            >
              Quit
            </button>
          </div>
        </div>

        <div className="settings-field">
          <span className="settings-label">Settings file</span>
          <p className="settings-help">Stored in ~/.config/Widgets/settings.json</p>
        </div>
      </div>
    </>
  );
}
