/**
 * Sanctuary Spherical Astronomy & Window Orientation Optics Engine
 * Zero external dependencies — UMD-compatible (works in both browser window.StudyAstronomy and Node.js tests).
 *
 * Implements Meeus / SunCalc-grade solar & lunar ephemeris:
 * - True Solar altitude, compass azimuth (0=N, 90=E, 180=S, 270=W), and exact sunrise/noon/sunset/twilight times.
 * - True Geocentric Lunar altitude, compass azimuth, illumination fraction, phase name, and bright-limb tilt angle
 *   (accounting for observer parallactic rotation so the lit crescent always physically faces the sun!).
 * - Window compass orientation projection (e.g., North-facing campus window vs South-facing Jiangnan courtyard).
 */
(function (rootFactory) {
  const api = rootFactory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (typeof window !== "undefined") {
    window.StudyAstronomy = api;
  }
})(function () {
  "use strict";

  const RAD = Math.PI / 180;
  const DEG = 180 / Math.PI;
  const DAY_MS = 86400000;
  const J1970 = 2440588;
  const J2000 = 2451545;
  const OBLIQUITY = 23.4397 * RAD; // Earth's axial tilt

  const isValidNum = (v) => v !== null && v !== "" && typeof v !== "boolean" && Number.isFinite(Number(v));

  const GEO_STORAGE_KEY = "study-astro-geo-v2";
  const DEFAULT_GEO = {
    lat: 31.336,       // Fudan Jiangwan Campus, Shanghai
    lon: 121.503,
    city: "上海",
    timezone: "Asia/Shanghai",
    utcOffsetSeconds: 28800
  };
  const BEIJING_GEO = {
    lat: 39.904,
    lon: 116.407,
    city: "北京",
    timezone: "Asia/Shanghai",
    utcOffsetSeconds: 28800
  };

  let activeGeo = { ...DEFAULT_GEO };
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(GEO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && isValidNum(parsed.lat) && isValidNum(parsed.lon)) {
          activeGeo = {
            lat: Number(parsed.lat),
            lon: Number(parsed.lon),
            city: typeof parsed.city === "string" && parsed.city.trim() ? parsed.city.trim() : DEFAULT_GEO.city,
            timezone: typeof parsed.timezone === "string" ? parsed.timezone : "",
            utcOffsetSeconds: isValidNum(parsed.utcOffsetSeconds)
              ? Number(parsed.utcOffsetSeconds)
              : null
          };
        }
      }
    }
  } catch {}

  function toDays(date) {
    const ms = date instanceof Date ? date.getTime() : Number(date) || Date.now();
    return ms / DAY_MS - 0.5 + J1970 - J2000;
  }

  function fromJulian(j) {
    return new Date((j + 0.5 - J1970) * DAY_MS);
  }

  function rightAscension(l, b) {
    return Math.atan2(Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY), Math.cos(l));
  }

  function declination(l, b) {
    return Math.asin(Math.sin(b) * Math.cos(OBLIQUITY) + Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l));
  }

  // Returns compass azimuth in radians measured clockwise from North (0 = N, PI/2 = E, PI = S, 3PI/2 = W)
  function compassAzimuthRad(H, phi, dec) {
    const southAz = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
    let northAz = southAz + Math.PI;
    northAz = ((northAz % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    return northAz;
  }

  function altitudeRad(H, phi, dec) {
    return Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  }

  function siderealTime(d, lw) {
    return RAD * (280.16 + 360.9856235 * d) - lw;
  }

  function astroRefraction(h) {
    if (h < 0) h = 0;
    return 0.0002967 / Math.tan(h + 0.00312536 / (h + 0.08901179));
  }

  /* ======================== 1. SOLAR EPHEMERIS ======================== */
  function solarMeanAnomaly(d) {
    return RAD * (357.5291 + 0.98560028 * d);
  }

  function eclipticLongitude(M) {
    const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
    const P = RAD * 102.9372; // perihelion of Earth
    return M + C + P + Math.PI;
  }

  function sunCoords(d) {
    const M = solarMeanAnomaly(d);
    const L = eclipticLongitude(M);
    return {
      dec: declination(L, 0),
      ra: rightAscension(L, 0),
      eclLon: L
    };
  }

  function getSolarPosition(date, lat = activeGeo.lat, lon = activeGeo.lon) {
    const lw = RAD * -lon;
    const phi = RAD * lat;
    const d = toDays(date);
    const c = sunCoords(d);
    const H = siderealTime(d, lw) - c.ra;
    const rawAlt = altitudeRad(H, phi, c.dec);
    const alt = rawAlt > -0.02 ? rawAlt + astroRefraction(rawAlt) : rawAlt;
    const az = compassAzimuthRad(H, phi, c.dec);
    // Normalize hour angle to (-PI, PI] so < 0 is before solar noon, >= 0 is afternoon
    let normH = ((H % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
    return {
      altRad: alt,
      altDeg: alt * DEG,
      azRad: az,
      azDeg: az * DEG,
      hourAngleDeg: normH * DEG,
      isAfterNoon: normH >= 0,
      ra: c.ra,
      dec: c.dec
    };
  }

  // Exact daily sunrise, solar noon, sunset, civil dawn & dusk for the local calendar day of `date`
  function getSunTimes(date, lat = activeGeo.lat, lon = activeGeo.lon, offsetMinutes = null) {
    const refMs = date instanceof Date ? date.getTime() : Number(date) || Date.now();
    const tzOffMin = isValidNum(offsetMinutes)
      ? Number(offsetMinutes)
      : resolveOffsetMinutes(date, activeGeo.timezone, activeGeo.utcOffsetSeconds, lon);

    // Anchor Julian cycle `n` to local solar noon of the location's calendar date
    const localMs = refMs + tzOffMin * 60000;
    const localDay = new Date(localMs);
    const localNoonUtcMs =
      Date.UTC(localDay.getUTCFullYear(), localDay.getUTCMonth(), localDay.getUTCDate(), 12, 0, 0) -
      tzOffMin * 60000;

    const lw = RAD * -lon;
    const phi = RAD * lat;
    const J0 = 0.0009;
    const dNoon = toDays(new Date(localNoonUtcMs));
    const n = Math.round(dNoon - J0 - lw / (2 * Math.PI));
    const ds = J0 + lw / (2 * Math.PI) + n;
    const M = solarMeanAnomaly(ds);
    const L = eclipticLongitude(M);
    const dec = declination(L, 0);
    const Jnoon = J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);

    function timeForAngle(h0Deg) {
      const cosH = (Math.sin(h0Deg * RAD) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
      if (cosH < -1) return { polar: "day", rise: null, set: null };
      if (cosH > 1) return { polar: "night", rise: null, set: null };
      const w = Math.acos(cosH);
      const a = J0 + (w + lw) / (2 * Math.PI) + n;
      const Jset = J2000 + a + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
      const Jrise = Jnoon - (Jset - Jnoon);
      return { polar: null, rise: fromJulian(Jrise), set: fromJulian(Jset) };
    }

    const horizon = timeForAngle(-0.833);
    const civil = timeForAngle(-6.0);
    const golden = timeForAngle(6.0);
    const solarNoon = fromJulian(Jnoon);

    return {
      solarNoon,
      sunrise: horizon.rise,
      sunset: horizon.set,
      civilDawn: civil.rise,
      civilDusk: civil.set,
      goldenMorningEnd: golden.rise,
      goldenEveningStart: golden.set,
      polarState: horizon.polar
    };
  }

  /* ======================== 2. LUNAR EPHEMERIS & PHASE TILT ======================== */
  function moonCoords(d) {
    const L = RAD * (218.316 + 13.176396 * d); // ecliptic longitude
    const M = RAD * (134.963 + 13.064993 * d); // mean anomaly
    const F = RAD * (93.272 + 13.229350 * d);  // mean distance
    const Ms = solarMeanAnomaly(d);
    const Ls = eclipticLongitude(Ms);
    const D = L - Ls; // mean elongation

    // Major Meeus lunar perturbations (evection + variation + annual eq) -> ~0.3° accuracy!
    const l =
      L +
      RAD *
        (6.289 * Math.sin(M) +
          1.274 * Math.sin(2 * D - M) +
          0.658 * Math.sin(2 * D) -
          0.186 * Math.sin(Ms) -
          0.114 * Math.sin(2 * F));
    const b = RAD * (5.128 * Math.sin(F) + 0.281 * Math.sin(M + F) - 0.278 * Math.sin(F - M));
    const dt = 385001 - 20905 * Math.cos(M); // distance to Earth in km

    return {
      ra: rightAscension(l, b),
      dec: declination(l, b),
      dist: dt
    };
  }

  function getLunarPhaseName(phaseFrac) {
    const f = ((phaseFrac % 1) + 1) % 1;
    if (f < 0.03 || f >= 0.97) return "新月";
    if (f < 0.22) return "峨眉月";
    if (f < 0.28) return "上弦月";
    if (f < 0.47) return "盈凸月";
    if (f < 0.53) return "满月";
    if (f < 0.72) return "亏凸月";
    if (f < 0.78) return "下弦月";
    return "残月";
  }

  function getLunarPositionAndPhase(date, lat = activeGeo.lat, lon = activeGeo.lon) {
    const lw = RAD * -lon;
    const phi = RAD * lat;
    const d = toDays(date);
    const m = moonCoords(d);
    const s = sunCoords(d);
    const H = siderealTime(d, lw) - m.ra;

    const rawAlt = altitudeRad(H, phi, m.dec);
    const alt = rawAlt > -0.02 ? rawAlt + astroRefraction(rawAlt) : rawAlt;
    const az = compassAzimuthRad(H, phi, m.dec);

    // Parallactic angle q (angle between zenith & north celestial pole at moon's position)
    const parallacticAngle = Math.atan2(
      Math.sin(H),
      Math.tan(phi) * Math.cos(m.dec) - Math.sin(m.dec) * Math.cos(H)
    );

    // Phase illumination & position angle of illuminated limb (Meeus Ch. 48)
    const sdist = 149598000;
    const cosPhi =
      Math.sin(s.dec) * Math.sin(m.dec) +
      Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra);
    const elongation = Math.acos(Math.max(-1, Math.min(1, cosPhi)));
    const inc = Math.atan2(sdist * Math.sin(elongation), m.dist - sdist * Math.cos(elongation));
    const brightLimbPA = Math.atan2(
      Math.cos(s.dec) * Math.sin(s.ra - m.ra),
      Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra)
    );

    const illumination = (1 + Math.cos(inc)) / 2;
    const phaseFrac = 0.5 + (0.5 * inc * (brightLimbPA < 0 ? -1 : 1)) / Math.PI;
    const normalizedPhase = ((phaseFrac % 1) + 1) % 1;

    // Rotation angle in screen coordinates so the right-hand waxing semicircle points directly toward the sun!
    // When limbRotation = 0, bright limb points straight LEFT (-x); brightLimbPA - parallacticAngle measures CCW from zenith.
    // Canvas `rotate(rot)` rotates CW from +x: if our base lit limb is drawn facing RIGHT (+x), rot = (brightLimbPA - parallacticAngle) - PI/2!
    const zenithToSunCCW = brightLimbPA - parallacticAngle;
    // Note: in sky view facing compass, East (+PA) is to the LEFT of North celestial pole, so screen-right is -x =>
    // Base lit limb on RIGHT (+x, waxing in N hemisphere at transit has brightLimbPA ~ -PI/2, parallactic ~ 0 => zenithToSunCCW ~ -PI/2):
    // Let's compute exact screen vector directly from Sun & Moon horizon coordinates! Zero sign ambiguity!!
    const sunPos = getSolarPosition(date, lat, lon);
    // Screen local tangent frame around Moon: +X = right along increasing azimuth, +Y = down (decreasing altitude)
    let dAzSun = ((sunPos.azRad - az + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    const dxSun = Math.sin(dAzSun) * Math.cos(sunPos.altRad);
    const dySun = -(
      Math.sin(sunPos.altRad) * Math.cos(alt) -
      Math.cos(sunPos.altRad) * Math.sin(alt) * Math.cos(dAzSun)
    );
    const screenSunAngle = Math.atan2(dySun, dxSun); // Exact Canvas CW angle from +X (right) toward Sun!

    return {
      altRad: alt,
      altDeg: alt * DEG,
      azRad: az,
      azDeg: az * DEG,
      illumination,
      phaseFrac: normalizedPhase,
      waxing: normalizedPhase <= 0.5,
      name: getLunarPhaseName(normalizedPhase),
      parallacticAngle,
      brightLimbPA,
      zenithToSunCCW,
      screenSunAngle
    };
  }

  /* ======================== 3. WINDOW COMPASS ORIENTATION PROJECTION ======================== */
  /**
   * Projects a celestial body (altDeg, azDeg) into normalized window canvas coordinates [0..1, 0..1].
   * Window looks toward `facingAzDeg` (0 = North, 90 = East, 180 = South, 270 = West):
   * - Looking North (0°): West (270°, delta=-90°) is LEFT, East (90°, delta=+90°) is RIGHT.
   * - Looking South (180°): East (90°, delta=-90°) is LEFT, West (270°, delta=+90°) is RIGHT.
   */
  function projectToWindow(altDeg, azDeg, windowSpec = {}) {
    const facingAz = isValidNum(windowSpec.facingAzDeg) ? Number(windowSpec.facingAzDeg) : 180;
    const halfFovX = isValidNum(windowSpec.halfFovXDeg) ? Number(windowSpec.halfFovXDeg) : 64;
    const minAlt = isValidNum(windowSpec.minAltDeg) ? Number(windowSpec.minAltDeg) : 4;
    const maxAlt = isValidNum(windowSpec.maxAltDeg) ? Number(windowSpec.maxAltDeg) : 68;
    const skyBottomY = isValidNum(windowSpec.skyBottomY) ? Number(windowSpec.skyBottomY) : 0.72;
    const skyTopY = isValidNum(windowSpec.skyTopY) ? Number(windowSpec.skyTopY) : 0.10;

    // Signed angular offset from window center (-180..+180); positive = to the right of window center
    let deltaAz = ((azDeg - facingAz + 540) % 360) - 180;
    const nx = 0.5 + (deltaAz / halfFovX) * 0.44;
    const altNorm = (altDeg - minAlt) / Math.max(1, maxAlt - minAlt);
    const ny = skyBottomY - altNorm * (skyBottomY - skyTopY);

    // Inside visible arched window glass (soft margin to respect arched upper frame & lower roofline/hills)
    const horizIn = Math.abs(deltaAz) <= halfFovX * 0.96;
    const vertIn = altDeg >= minAlt && altDeg <= maxAlt;
    // Soft visibility factor near frame edges so celestial bodies glide smoothly out behind the frame/rooftop
    const horizFade = Math.max(0, Math.min(1, (halfFovX - Math.abs(deltaAz)) / 10));
    const lowFade = Math.max(0, Math.min(1, (altDeg - (minAlt - 2)) / 5));
    const highFade = Math.max(0, Math.min(1, (maxAlt + 4 - altDeg) / 9));
    const edgeVisibility = horizFade * lowFade * highFade;

    return {
      nx,
      ny,
      deltaAz,
      altDeg,
      azDeg,
      inView: horizIn && vertIn && edgeVisibility > 0.02,
      edgeVisibility,
      // Clamped edge direction for ambient atmospheric sky glow even when Sun/Moon is off-frame
      glowX: Math.max(0.06, Math.min(0.94, 0.5 + (Math.max(-110, Math.min(110, deltaAz)) / 110) * 0.44)),
      glowY: Math.max(0.08, Math.min(skyBottomY + 0.04, ny))
    };
  }

  /* ======================== 4. TIMEZONE & CIRCADIAN PHASE LINKAGE ======================== */
  function resolveOffsetMinutes(date, tzName, utcOffsetSeconds, lon) {
    if (tzName && typeof Intl !== "undefined" && typeof Intl.DateTimeFormat === "function") {
      try {
        const d = date instanceof Date ? date : new Date(date || Date.now());
        const parts = new Intl.DateTimeFormat("en-US", {
          timeZone: tzName,
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false
        }).formatToParts(d);
        const map = {};
        for (const p of parts) map[p.type] = p.value;
        const h = Number(map.hour) === 24 ? 0 : Number(map.hour);
        const asUtc = Date.UTC(
          Number(map.year),
          Number(map.month) - 1,
          Number(map.day),
          h,
          Number(map.minute),
          Number(map.second)
        );
        return Math.round((asUtc - d.getTime()) / 60000);
      } catch {}
    }
    if (isValidNum(utcOffsetSeconds)) {
      return Math.round(Number(utcOffsetSeconds) / 60);
    }
    if (isValidNum(lon)) {
      return Math.round(Number(lon) / 15) * 60;
    }
    return 480; // UTC+8 default
  }

  function getLocalClock(date = new Date(), geo = activeGeo) {
    const d = date instanceof Date ? date : new Date(date || Date.now());
    const offsetMin = resolveOffsetMinutes(d, geo.timezone, geo.utcOffsetSeconds, geo.lon);
    const shifted = new Date(d.getTime() + offsetMin * 60000);
    const year = shifted.getUTCFullYear();
    const month = shifted.getUTCMonth() + 1;
    const day = shifted.getUTCDate();
    const hour = shifted.getUTCHours();
    const minute = shifted.getUTCMinutes();
    const second = shifted.getUTCSeconds();
    const pad = (n) => String(n).padStart(2, "0");
    const sign = offsetMin >= 0 ? "+" : "-";
    const absH = Math.floor(Math.abs(offsetMin) / 60);
    const absM = Math.abs(offsetMin) % 60;
    const utcLabel = absM ? `UTC${sign}${absH}:${pad(absM)}` : `UTC${sign}${absH}`;

    return {
      year,
      month,
      day,
      hour,
      minute,
      second,
      mins: hour * 60 + minute,
      offsetMinutes: offsetMin,
      utcLabel,
      dateStr: `${year}-${pad(month)}-${pad(day)}`,
      hhmm: `${pad(hour)}:${pad(minute)}`,
      hhmmss: `${pad(hour)}:${pad(minute)}:${pad(second)}`
    };
  }

  function formatLocalHHMM(dateObj, geo = activeGeo) {
    if (!(dateObj instanceof Date) || !Number.isFinite(dateObj.getTime())) return "--:--";
    return getLocalClock(dateObj, geo).hhmm;
  }

  function getBeijingClock(date = new Date()) {
    return getLocalClock(date, BEIJING_GEO);
  }

  function formatBeijingHHMM(dateObj) {
    if (!(dateObj instanceof Date) || !Number.isFinite(dateObj.getTime())) return "--:--";
    return getLocalClock(dateObj, BEIJING_GEO).hhmm;
  }

  /**
   * Determines authentic circadian study phase from REAL solar altitude at (lat, lon):
   * - night:     sun < -5.5° (past civil twilight after sunset until civil dawn before sunrise)
   * - dusk:      afternoon sun between -5.5° and +9.5° (real golden hour + blue-hour twilight!)
   * - morning:   before solar noon (hourAngle < -10°) while sun >= -5.5°
   * - afternoon: solar noon onward while sun > +9.5°
   */
  function getAutoLightPhase(date = new Date(), geo = activeGeo) {
    const sun = getSolarPosition(date, geo.lat, geo.lon);
    if (sun.altDeg < -5.5) return "night";
    if (sun.isAfterNoon && sun.altDeg <= 9.5) return "dusk";
    if (!sun.isAfterNoon && sun.hourAngleDeg < -10) return "morning";
    return "afternoon";
  }

  /**
   * When the user manually selects a lighting mood preview (morning / afternoon / dusk / night),
   * returns an authentic astronomical Date anchored to TODAY'S real sunrise/noon/sunset at (lat, lon).
   * In `auto` mode, always returns the exact live `nowDate`.
   */
  function getEffectiveAstroDate(lightMode, resolvedPhase, nowDate = new Date(), geo = activeGeo) {
    if (lightMode === "auto") return nowDate;
    const realPhase = getAutoLightPhase(nowDate, geo);
    if (realPhase === resolvedPhase) return nowDate;

    const times = getSunTimes(nowDate, geo.lat, geo.lon);
    const noonMs = times.solarNoon.getTime();
    const riseMs = times.sunrise ? times.sunrise.getTime() : noonMs - 6 * 3600000;
    const setMs = times.sunset ? times.sunset.getTime() : noonMs + 6 * 3600000;

    if (resolvedPhase === "morning") {
      return new Date(riseMs + Math.min(2.2 * 3600000, Math.max(45 * 60000, (noonMs - riseMs) * 0.36)));
    }
    if (resolvedPhase === "afternoon") {
      return new Date(noonMs + Math.min(2.4 * 3600000, Math.max(60 * 60000, (setMs - noonMs) * 0.42)));
    }
    if (resolvedPhase === "dusk") {
      // 14 minutes before real sunset -> iconic golden hour sun kissing the horizon!
      return new Date(setMs - 14 * 60000);
    }
    // Night preview: 3 hours after real sunset (deep starry night with authentic tonight's moon!)
    return new Date(setMs + 3.0 * 3600000);
  }

  function updateGeo(info = {}) {
    const next = { ...activeGeo };
    const hasLat = isValidNum(info.lat);
    const hasLon = isValidNum(info.lon);
    const coordsChanged =
      (hasLat && Math.abs(Number(info.lat) - activeGeo.lat) > 1e-4) ||
      (hasLon && Math.abs(Number(info.lon) - activeGeo.lon) > 1e-4);
    if (hasLat) next.lat = Number(info.lat);
    if (hasLon) next.lon = Number(info.lon);
    if (typeof info.city === "string" && info.city.trim()) next.city = info.city.trim();
    const hasExplicitTz = typeof info.timezone === "string" && info.timezone.trim().length > 0;
    if (hasExplicitTz) {
      next.timezone = info.timezone.trim();
    } else if (coordsChanged) {
      next.timezone = "";
    }
    if (isValidNum(info.utcOffsetSeconds)) {
      next.utcOffsetSeconds = Number(info.utcOffsetSeconds);
    } else if (hasLon && !hasExplicitTz) {
      next.utcOffsetSeconds = Math.round(Number(info.lon) / 15) * 3600;
    }
    activeGeo = next;
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(GEO_STORAGE_KEY, JSON.stringify(activeGeo));
      }
    } catch {}
    return { ...activeGeo };
  }

  function getGeo() {
    return { ...activeGeo };
  }

  function getCompassLabel(azDeg) {
    const dirs = ["北", "东北", "东", "东南", "南", "西南", "西", "西北"];
    const idx = Math.round((((azDeg % 360) + 360) % 360) / 45) % 8;
    return dirs[idx];
  }

  return {
    getSolarPosition,
    getSunTimes,
    getLunarPositionAndPhase,
    projectToWindow,
    getLocalClock,
    getBeijingClock,
    formatLocalHHMM,
    formatBeijingHHMM,
    getAutoLightPhase,
    getEffectiveAstroDate,
    getCompassLabel,
    updateGeo,
    getGeo,
    DEFAULT_GEO,
    BEIJING_GEO
  };
});
