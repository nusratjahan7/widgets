import { WidgetFrame } from '../../components/WidgetFrame';
import { useWidgetContext } from '../../state/WidgetProvider';
import { describeWeather } from './conditions';
import { WeatherIcon } from './WeatherIcon';

function hourLabel(time: string): string {
  return time.slice(11, 13);
}

export function WeatherWidget() {
  const { context, weather } = useWidgetContext();
  const condition = weather ? describeWeather(weather.code, weather.isDay) : null;
  const showHourly = context.config.showHourly !== false;
  const hourly = weather?.hourly ?? [];

  return (
    <WidgetFrame className="weather-card flex flex-col justify-between gap-[2cqw] p-[6cqw]">
      <div className="flex min-h-0 flex-1 items-start justify-between gap-[4cqw]">
        <div className="flex min-w-0 flex-col items-start">
          <button
            type="button"
            className="weather-city"
            title="Change location"
            onClick={() => void window.widgets.openCityEditor()}
          >
            {weather?.city ?? context.weather.city ?? 'Locating…'}
          </button>

          <span className="weather-temp">{weather ? `${weather.temperature}°` : ''}</span>
        </div>

        <div className="weather-aside">
          <WeatherIcon name={condition?.icon ?? 'cloud'} className="weather-icon" />
          <div className="weather-condition">{condition?.label ?? 'Loading…'}</div>
          <span className="weather-range">
            {weather ? `H:${weather.high}°  L:${weather.low}°` : ''}
          </span>
        </div>
      </div>

      {showHourly && hourly.length > 0 && (
        <div className="weather-hours">
          {hourly.map((hour) => (
            <div className="weather-hour" key={hour.time}>
              <span className="weather-hour-time">{hourLabel(hour.time)}</span>
              <WeatherIcon
                name={describeWeather(hour.code, hour.isDay).icon}
                className="weather-hour-icon"
              />
              <span className="weather-hour-temp">{hour.temperature}°</span>
            </div>
          ))}
        </div>
      )}
    </WidgetFrame>
  );
}
