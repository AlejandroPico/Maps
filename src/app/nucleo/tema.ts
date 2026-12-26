export const THEMES = ['morning', 'afternoon', 'night', 'auto'] as const;
export type Theme = typeof THEMES[number];

export function readTheme(value: string | null): Theme {
  if (value === 'light') return 'morning';
  if (value === 'dark') return 'night';
  return THEMES.some(id => id === value) ? value as Theme : 'auto';
}

/** Horas solares aproximadas: longitud según el huso horario del dispositivo y 40° de latitud. */
export function solarTheme(now: Date): Exclude<Theme, 'auto'> {
  const radians = Math.PI / 180;
  const start = Date.UTC(now.getUTCFullYear(), 0, 1);
  const day = (now.getTime() - start) / 86_400_000;
  const angle = 2 * Math.PI * (day - 0.5) / 365.2422;
  const equation = 229.18 * (0.000075 + 0.001868 * Math.cos(angle)
    - 0.032077 * Math.sin(angle) - 0.014615 * Math.cos(2 * angle)
    - 0.040849 * Math.sin(2 * angle));
  const declination = 0.006918 - 0.399912 * Math.cos(angle) + 0.070257 * Math.sin(angle)
    - 0.006758 * Math.cos(2 * angle) + 0.000907 * Math.sin(2 * angle)
    - 0.002697 * Math.cos(3 * angle) + 0.00148 * Math.sin(3 * angle);
  const latitude = 40 * radians;
  const hourAngle = Math.acos((Math.cos(90.833 * radians) - Math.sin(latitude) * Math.sin(declination))
    / (Math.cos(latitude) * Math.cos(declination)));
  // En España la hora oficial va adelantada; el meridiano se aproxima con el huso de invierno.
  const offset = -new Date(now.getFullYear(), 0, 1).getTimezoneOffset();
  const noon = 720 - (offset === 60 ? 15 : offset) - equation;
  const daylightHalf = 4 * hourAngle / radians;
  // Minutos respecto al mediodía solar, entre −720 y 720.
  const minute = ((now.getUTCHours() * 60 + now.getUTCMinutes() - noon + 2160) % 1440) - 720;
  if (Math.abs(minute) >= daylightHalf) return 'night';
  return minute < 0 ? 'morning' : 'afternoon';
}
