import { isWidgetKind } from '../shared/widgets';
import { WidgetProvider } from './state/WidgetProvider';
import { WIDGET_COMPONENTS } from './widgets/registry';

export function App() {
  const params = new URLSearchParams(window.location.search);
  const kind = params.get('widget');

  if (!isWidgetKind(kind)) {
    return <div className="p-4 font-mono text-xs text-red-400">Unknown widget: {kind ?? 'none'}</div>;
  }

  const instance = params.get('instance') ?? kind;

  const Widget = WIDGET_COMPONENTS[kind];
  return (
    <WidgetProvider id={instance} kind={kind}>
      <Widget />
    </WidgetProvider>
  );
}
