import { useCallback, useEffect, useRef, useState } from 'react';
import type { PanelTab, PanelUseRequest } from '../../shared/clipboard-panel/types';
import { EmojiTab } from './tabs/EmojiTab';
import { GifTab } from './tabs/GifTab';
import { HistoryTab } from './tabs/HistoryTab';
import { KaomojiTab } from './tabs/KaomojiTab';
import { RecentTab } from './tabs/RecentTab';
import { SymbolsTab } from './tabs/SymbolsTab';
import { PANEL_TABS, Tabs } from './Tabs';
import { usePanelData } from './usePanelData';

const TAB_ORDER = PANEL_TABS.map((item) => item.id);

const ARROW_KEYS = {
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
} as const;

const SEARCH_PLACEHOLDER: Record<PanelTab, string> = {
  recent: 'Search recent',
  emoji: 'Search emoji',
  gif: 'Search KLIPY',
  kaomoji: 'Search kaomoji',
  symbols: 'Search symbols',
  history: 'Search clipboard',
};

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="10.5" cy="10.5" r="5.6" />
      <path d="M14.7 14.7l4.1 4.1" />
    </svg>
  );
}

export function PanelApp() {
  const { history, recents } = usePanelData();
  const [tab, setTab] = useState<PanelTab>('history');
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  const useItem = useCallback((request: PanelUseRequest) => {
    void window.widgets.useClipboardPanelItem(request);
  }, []);

  const canSearch = tab !== 'history';

  // On Linux the panel window is never focusable (focusing it would reveal a
  // Cinnamon dock with intelligent hiding), so keystrokes for the search are
  // captured in the main process and forwarded here. It captures while the panel
  // is open, so typing simply works. On macOS/Windows the input keeps real focus.
  const focusSearch = useCallback(() => {
    searchRef.current?.focus();
  }, []);

  const changeTab = useCallback((next: PanelTab) => {
    setTab(next);
    setQuery('');
  }, []);

  useEffect(() => {
    return window.widgets.onClipboardPanelShown(() => setQuery(''));
  }, []);

  // Keys captured in the main process while the panel is open (Linux only).
  useEffect(() => {
    return window.widgets.onClipboardPanelKey((input) => {
      if (input.type === 'input') {
        setQuery((current) => (current + input.text).slice(0, 100));
        return;
      }
      if (input.type === 'backspace') {
        setQuery((current) => current.slice(0, -1));
        return;
      }

      // Escape, Enter, Tab and the arrows are handled by the existing keydown
      // listeners (tab switching, grid navigation, copy, close).
      if (input.type === 'tab') {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: input.shift }));
        return;
      }

      const key =
        input.type === 'escape'
          ? 'Escape'
          : input.type === 'enter'
            ? 'Enter'
            : ARROW_KEYS[input.direction];
      window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    });
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (query) setQuery('');
        else window.widgets.hideClipboardPanel();
        return;
      }

      if (event.key === 'Tab') {
        const pills = document.querySelector<HTMLElement>('.cp-pills');
        const activePill = pills?.querySelector<HTMLElement>('.cp-pill[data-active="true"]');
        if (!event.shiftKey && pills && activePill && !pills.contains(document.activeElement)) {
          event.preventDefault();
          activePill.focus();
          return;
        }

        event.preventDefault();
        const index = TAB_ORDER.indexOf(tab);
        const delta = event.shiftKey ? -1 : 1;
        changeTab(TAB_ORDER[(index + delta + TAB_ORDER.length) % TAB_ORDER.length]);
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, query, changeTab]);

  return (
    <div className="cp-root">
      <div className="cp-card">
        <Tabs tab={tab} onChange={changeTab} />

        <div className="cp-body">
          {canSearch && (
            <div className="cp-search">
              <SearchIcon />
              <input
                ref={searchRef}
                value={query}
                spellCheck={false}
                aria-label={SEARCH_PLACEHOLDER[tab]}
                placeholder={SEARCH_PLACEHOLDER[tab]}
                onPointerDown={focusSearch}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query && (
                <button
                  type="button"
                  className="cp-search-clear"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery('');
                    focusSearch();
                  }}
                >
                  ×
                </button>
              )}
            </div>
          )}

          {tab === 'recent' && <RecentTab recents={recents} query={query} onUse={useItem} />}
          {tab === 'emoji' && <EmojiTab query={query} onUse={useItem} />}
          {tab === 'gif' && <GifTab query={query} onUse={useItem} />}
          {tab === 'kaomoji' && <KaomojiTab query={query} onUse={useItem} />}
          {tab === 'symbols' && <SymbolsTab query={query} onUse={useItem} />}
          {tab === 'history' && (
            <HistoryTab
              history={history}
              onUse={useItem}
              onDelete={(id) => {
                void window.widgets.deleteClipboardItem(id);
              }}
              onPin={(id, pinned) => {
                void window.widgets.pinClipboardItem(id, pinned);
              }}
              onClear={() => {
                void window.widgets.clearClipboardHistory();
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
