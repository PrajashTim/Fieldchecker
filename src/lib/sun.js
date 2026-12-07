/** Sunset for the Chantilly area (NOAA solar equations), in minutes after local midnight. */
const LAT = 38.89;
const LNG = -77.43;
const rad = deg => (deg * Math.PI) / 180;
const deg = r => (r * 180) / Math.PI;

// US daylight saving: second Sunday of March to first Sunday of November.
function easternOffsetHours(year, month, day) {
  const nthSunday = (m, n) => 1 + ((7 - new Date(Date.UTC(year, m, 1)).getUTCDay()) % 7) + (n - 1) * 7;
  const dst = (month > 2 && month < 10)
    || (month === 2 && day >= nthSunday(2, 2))
    || (month === 10 && day < nthSunday(10, 1));
  return dst ? -4 : -5;
}

export function sunsetMinutes(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const dayOfYear = Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / 86400000) + 1;
  const g = ((2 * Math.PI) / 365) * (dayOfYear - 1 + 0.5);
  const eqTime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
    - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
    + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const hourAngle = deg(Math.acos(
    Math.cos(rad(90.833)) / (Math.cos(rad(LAT)) * Math.cos(decl)) - Math.tan(rad(LAT)) * Math.tan(decl),
  ));
  const utc = 720 - 4 * (LNG - hourAngle) - eqTime;
  return Math.round(utc + easternOffsetHours(year, month - 1, day) * 60);
}
