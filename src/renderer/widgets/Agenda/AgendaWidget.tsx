import { WidgetFrame } from '../../components/WidgetFrame';
import { useMinuteClock } from '../../hooks/useMinuteClock';
import { formatClock, occurrencesForDay, type ReminderOccurrence } from '../../../shared/reminders';
import { useWidgetContext } from '../../state/WidgetProvider';
import { useReminders } from '../Reminder/useReminders';

function EventPill({ occurrence, hour12 }: { occurrence: ReminderOccurrence; hour12: boolean }) {
  const { reminder, end } = occurrence;
  const ends = end !== null && reminder.end ? formatClock(reminder.end, hour12) : null;

  return (
    <div className="agenda-event">
      <span className="agenda-dot" style={{ background: reminder.color }} />
      <div className="min-w-0">
        <span className="agenda-event-title">{reminder.title}</span>
        <span className="agenda-event-time">
          {formatClock(reminder.start, hour12)}
          {ends ? ` · Ends ${ends}` : ''}
        </span>
      </div>
    </div>
  );
}

function EventList({
  occurrences,
  hour12,
}: {
  occurrences: ReminderOccurrence[];
  hour12: boolean;
}) {
  if (occurrences.length === 0) return <span className="agenda-empty">No events</span>;
  return (
    <>
      {occurrences.map((occurrence) => (
        <EventPill
          key={`${occurrence.reminder.id}-${occurrence.day}`}
          occurrence={occurrence}
          hour12={hour12}
        />
      ))}
    </>
  );
}

export function AgendaWidget() {
  const { context } = useWidgetContext();
  const config = context.config;
  const now = useMinuteClock();
  const reminders = useReminders();

  const hour12 = config.hour12 !== false;
  const showTomorrow = config.showTomorrow !== false;

  const weekday = now.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase();
  const today = occurrencesForDay(reminders, now);
  const tomorrowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const tomorrow = occurrencesForDay(reminders, tomorrowDate);

  return (
    <WidgetFrame
      className="agenda-card flex items-stretch gap-[5cqw] p-[6cqw]"
      onActivate={() => void window.widgets.openReminderEditor()}
    >
      <div className="agenda-today">
        <div className="agenda-today-head">
          <span className="agenda-weekday">{weekday}</span>
          <span className="agenda-day">{now.getDate()}</span>
        </div>
        <div className="agenda-events">
          <EventList occurrences={today} hour12={hour12} />
        </div>
      </div>

      {showTomorrow && (
        <div className="agenda-tomorrow">
          <span className="agenda-heading">Tomorrow</span>
          <div className="agenda-events">
            <EventList occurrences={tomorrow} hour12={hour12} />
          </div>
        </div>
      )}
    </WidgetFrame>
  );
}
