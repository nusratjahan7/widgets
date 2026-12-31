import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { SystemStats, WeatherSnapshot, WidgetContext } from '../../shared/types';
import type { WidgetKind } from '../../shared/widgets';
import { applyTheme } from '../lib/theme';

export interface PreviewSize {
  width: number;
  height: number;
}

interface WidgetStateValue {
  context: WidgetContext;
  stats: SystemStats | null;
  weather: WeatherSnapshot | null;
  preview?: boolean;
  previewSize?: PreviewSize;
}

const WidgetStateContext = createContext<WidgetStateValue | null>(null);

interface WidgetProviderProps {
  id: string;
  kind: WidgetKind;
  context?: WidgetContext;
  previewSize?: PreviewSize;
  children: ReactNode;
}

export function WidgetProvider({
  id,
  kind,
  context: externalContext,
  previewSize,
  children,
}: WidgetProviderProps) {
  const [internalContext, setInternalContext] = useState<WidgetContext | null>(null);
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const context = externalContext ?? internalContext;
  const hasExternalContext = externalContext !== undefined;

  useEffect(() => {
    if (hasExternalContext) return;
    let alive = true;
    const bridge = window.widgets;

    bridge
      .getContext()
      .then((next) => {
        if (alive) setInternalContext(next);
      })
      .catch((error: unknown) => console.error('[widget] context failed', error));

    const offSettings = bridge.onSettings((next) => setInternalContext(next));
    return () => {
      alive = false;
      offSettings();
    };
  }, [id, hasExternalContext]);

  useEffect(() => {
    let alive = true;
    const bridge = window.widgets;

    bridge
      .getStats()
      .then((next) => {
        if (alive) setStats(next);
      })
      .catch(() => {});

    if (kind === 'weather') {
      bridge
        .getWeather()
        .then((next) => {
          if (alive) setWeather(next);
        })
        .catch(() => {});
    }

    const offStats = bridge.onStats((next) => setStats(next));
    const offWeather = bridge.onWeather((next) => setWeather(next));

    return () => {
      alive = false;
      offStats();
      offWeather();
    };
  }, [id, kind]);

  useEffect(() => {
    if (context) applyTheme(context.theme, context.resolvedTheme);
  }, [context]);

  const value = useMemo(
    () =>
      context
        ? {
            context,
            stats,
            weather,
            preview: hasExternalContext,
            previewSize,
          }
        : null,
    [context, stats, weather, hasExternalContext, previewSize],
  );

  if (!value) return null;
  return <WidgetStateContext.Provider value={value}>{children}</WidgetStateContext.Provider>;
}

export function useWidgetContext(): WidgetStateValue {
  const value = useContext(WidgetStateContext);
  if (!value) throw new Error('useWidgetContext must be used inside WidgetProvider');
  return value;
}
