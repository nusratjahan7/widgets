import { useEffect, useMemo, useState } from 'react';
import type { PanelUseRequest } from '../../../shared/clipboard-panel/types';
import { CategoryPills } from '../CategoryPills';
import data from '../data/kaomoji.json';
import { useGridNav } from '../useGridNav';

interface Group {
  id: string;
  label: string;
  items: string[];
}

interface DisplayItem {
  value: string;
  label: string;
}

const groups = (data as { groups: Group[] }).groups;

interface KaomojiTabProps {
  query: string;
  onUse(request: PanelUseRequest): void;
}

export function KaomojiTab({ query, onUse }: KaomojiTabProps) {
  const [category, setCategory] = useState(0);
  const group = groups[category];
  const searching = query.trim().length > 0;

  const display = useMemo<DisplayItem[]>(() => {
    if (!searching) {
      return (group?.items ?? []).map((value) => ({ value, label: group?.label ?? 'Kaomoji' }));
    }

    const needle = query.trim().toLowerCase();
    const results: DisplayItem[] = [];
    for (const candidate of groups) {
      const groupMatch =
        candidate.label.toLowerCase().includes(needle) ||
        candidate.id.toLowerCase().includes(needle);
      for (const value of candidate.items) {
        if (groupMatch || value.toLowerCase().includes(needle)) {
          results.push({ value, label: candidate.label });
        }
      }
    }
    return results;
  }, [searching, query, group]);

  const { active, setActive, containerRef } = useGridNav({
    count: display.length,
    onActivate: (index) => {
      const item = display[index];
      if (!item) return;
      onUse({ source: 'kaomoji', value: item.value, label: item.label });
    },
  });

  useEffect(() => {
    setActive(0);
  }, [category, query, setActive]);

  return (
    <>
      <div className="cp-head">
        <span className="cp-title">
          {searching ? 'Kaomoji results' : (group?.label ?? 'Kaomoji')}
        </span>
        <span className="cp-count">{display.length} faces</span>
      </div>

      {!searching && (
        <CategoryPills
          items={groups}
          active={category}
          label="Kaomoji categories"
          onSelect={setCategory}
        />
      )}

      <div className="cp-scroll">
        {display.length === 0 ? (
          <div className="cp-empty">
            <span className="cp-empty-title">No kaomoji found</span>
            <span className="cp-empty-body">
              Try a mood like &ldquo;happy&rdquo;, &ldquo;sad&rdquo;, or &ldquo;love&rdquo;.
            </span>
          </div>
        ) : (
          <div ref={containerRef} className="cp-grid cp-grid-kaomoji">
            {display.map((item, index) => (
              <button
                key={`${item.value}:${index}`}
                type="button"
                className="cp-cell cp-kaomoji"
                data-cp-index={index}
                data-active={index === active}
                title={item.value}
                onClick={() =>
                  onUse({ source: 'kaomoji', value: item.value, label: item.label })
                }
              >
                {item.value}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="cp-footer">
        <span>{searching ? 'Search results' : 'Grouped by mood'}</span>
        <span>Enter to copy</span>
      </div>
    </>
  );
}
