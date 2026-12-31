import type { ReactNode } from 'react';
import { WidgetFrame } from '../../components/WidgetFrame';
import { useWidgetContext } from '../../state/WidgetProvider';

const RADIUS = 38;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

interface RingMetric {
  key: string;
  label: string;
  value: number | null;
  icon: ReactNode;
}

function BatteryIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="8" y="4" width="8" height="17" rx="2.2" />
      <path d="M10.5 2h3M10 16.5h4" />
    </svg>
  );
}

function MemoryIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="7" width="18" height="9" rx="1.6" />
      <path d="M7 5v2M12 5v2M17 5v2M7 16v2M12 16v2M17 16v2" />
      <rect x="6.5" y="10" width="4.5" height="3" rx="0.6" />
    </svg>
  );
}

function CpuIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6.5" y="6.5" width="11" height="11" rx="1.8" />
      <rect x="9.5" y="9.5" width="5" height="5" rx="0.8" />
      <path d="M9 3.5v3M12 3.5v3M15 3.5v3M9 17.5v3M12 17.5v3M15 17.5v3M3.5 9h3M3.5 12h3M3.5 15h3M17.5 9h3M17.5 12h3M17.5 15h3" />
    </svg>
  );
}

function DiskIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <path d="M12 12h6.5" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

function Ring({ metric }: { metric: RingMetric }) {
  const value = metric.value;
  const clamped = value === null ? null : Math.max(0, Math.min(100, value));
  const filled = clamped === null ? 0 : (CIRCUMFERENCE * clamped) / 100;

  return (
    <div className="ring-item" title={metric.label}>
      <div className="ring-wrap">
        <svg className="ring-svg" viewBox="0 0 100 100" aria-hidden="true">
          <circle className="ring-track" cx="50" cy="50" r={RADIUS} />
          {clamped !== null && (
            <circle
              className="ring-progress"
              cx="50"
              cy="50"
              r={RADIUS}
              strokeDasharray={`${filled} ${CIRCUMFERENCE - filled}`}
            />
          )}
        </svg>
        {clamped !== null && <span className="ring-icon">{metric.icon}</span>}
      </div>
      <span className="ring-value">{clamped === null ? '\u00A0' : `${clamped}%`}</span>
    </div>
  );
}

export function RingsWidget() {
  const { context, stats } = useWidgetContext();
  const config = context.config;

  const metrics: RingMetric[] = [];
  if (config.showBattery !== false) {
    metrics.push({
      key: 'battery',
      label: 'Battery',
      value: stats ? stats.battery : null,
      icon: <BatteryIcon />,
    });
  }
  if (config.showMemory !== false) {
    metrics.push({
      key: 'memory',
      label: 'RAM',
      value: stats ? stats.memory : null,
      icon: <MemoryIcon />,
    });
  }
  if (config.showCpu !== false) {
    metrics.push({
      key: 'cpu',
      label: 'CPU',
      value: stats ? stats.cpu : null,
      icon: <CpuIcon />,
    });
  }
  if (config.showDisk !== false) {
    metrics.push({
      key: 'disk',
      label: 'Disk',
      value: stats ? stats.disk : null,
      icon: <DiskIcon />,
    });
  }

  return (
    <WidgetFrame className="rings-card flex items-center justify-center p-[6cqw]">
      <div className="rings-row">
        {metrics.map((metric) => (
          <Ring key={metric.key} metric={metric} />
        ))}
      </div>
    </WidgetFrame>
  );
}
