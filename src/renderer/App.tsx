import { isWidgetId } from '../shared/widgets';
import { WidgetProvider } from './state/WidgetProvider';
import { WIDGET_COMPONENTS } from './widgets/registry';

export function App() {
  const id = new URLSearchParams(window.location.search).get('widget');

  if (!isWidgetId(id)) {
    return <div className="p-4 font-mono text-xs text-red-400">Unknown widget: {id ?? 'none'}</div>;
  }

  const Widget = WIDGET_COMPONENTS[id];
  return (
    <WidgetProvider id={id}>
      <Widget />
    </WidgetProvider>
  );
}
