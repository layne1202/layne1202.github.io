import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Astro = require("../../journal/sanctuary-astronomy.js");

test("Sanctuary Astronomy Engine — Real Sunrise/Sunset, Solar/Lunar Position & Window Orientation", async (t) => {
  const shanghai = { lat: 31.336, lon: 121.503, city: "上海", timezone: "Asia/Shanghai", utcOffsetSeconds: 28800 };
  const london = { lat: 51.5074, lon: -0.1278, city: "伦敦", timezone: "Europe/London", utcOffsetSeconds: 0 };
  const sydney = { lat: -33.8688, lon: 151.2093, city: "悉尼", timezone: "Australia/Sydney", utcOffsetSeconds: 39600 };

  await t.test("computes accurate Shanghai winter (Dec 2) and summer (Jun 21) sunrise/sunset & auto phases", () => {
    // Shanghai Dec 2, 2026: real sunrise ~06:34, real sunset ~16:51 CST
    const decNoon = new Date("2026-12-02T04:00:00Z"); // 12:00 CST
    const decTimes = Astro.getSunTimes(decNoon, shanghai.lat, shanghai.lon, 480);
    const riseStr = Astro.formatLocalHHMM(decTimes.sunrise, shanghai);
    const setStr = Astro.formatLocalHHMM(decTimes.sunset, shanghai);
    assert.match(riseStr, /^06:3[0-9]$/, `Expected Shanghai Dec sunrise ~06:34, got ${riseStr}`);
    assert.match(setStr, /^16:5[0-5]$/, `Expected Shanghai Dec sunset ~16:52, got ${setStr}`);

    // At 18:00 CST on Dec 2 in Shanghai, it's ALREADY dark night (~1h after sunset)!
    assert.equal(Astro.getAutoLightPhase(new Date("2026-12-02T10:00:00Z"), shanghai), "night");
    // At 16:40 CST on Dec 2 in Shanghai, it's golden dusk!
    assert.equal(Astro.getAutoLightPhase(new Date("2026-12-02T08:40:00Z"), shanghai), "dusk");
    // At 09:00 CST -> morning; at 13:30 CST -> afternoon
    assert.equal(Astro.getAutoLightPhase(new Date("2026-12-02T01:00:00Z"), shanghai), "morning");
    assert.equal(Astro.getAutoLightPhase(new Date("2026-12-02T05:30:00Z"), shanghai), "afternoon");

    // Shanghai Jun 21, 2026: real sunrise ~04:50, real sunset ~19:01 CST
    const junNoon = new Date("2026-06-21T04:00:00Z");
    const junTimes = Astro.getSunTimes(junNoon, shanghai.lat, shanghai.lon, 480);
    const junRise = Astro.formatLocalHHMM(junTimes.sunrise, shanghai);
    const junSet = Astro.formatLocalHHMM(junTimes.sunset, shanghai);
    assert.match(junRise, /^04:4[5-9]|04:5[0-5]$/, `Expected Shanghai Jun sunrise ~04:50, got ${junRise}`);
    assert.match(junSet, /^18:5[5-9]|19:0[0-6]$/, `Expected Shanghai Jun sunset ~19:01, got ${junSet}`);

    // At 18:00 CST on Jun 21 in Shanghai, sun is still high -> afternoon (NOT dusk/night!)
    assert.equal(Astro.getAutoLightPhase(new Date("2026-06-21T10:00:00Z"), shanghai), "afternoon");
    // At 18:50 CST on Jun 21 -> dusk!
    assert.equal(Astro.getAutoLightPhase(new Date("2026-06-21T10:50:00Z"), shanghai), "dusk");
  });

  await t.test("respects other timezones (London winter early sunset & Sydney summer inverted daylight)", () => {
    // London Dec 21 at 15:40 UTC (local 15:40 GMT): just before London ~15:53 sunset -> dusk!
    const lonDecTimes = Astro.getSunTimes(new Date("2026-12-21T12:00:00Z"), london.lat, london.lon, 0);
    const lonSet = Astro.formatLocalHHMM(lonDecTimes.sunset, london);
    assert.match(lonSet, /^15:5[0-8]$/, `Expected London Dec 21 sunset ~15:53, got ${lonSet}`);
    assert.equal(Astro.getAutoLightPhase(new Date("2026-12-21T15:40:00Z"), london), "dusk");
    // London Dec 21 at 17:00 UTC -> night!
    assert.equal(Astro.getAutoLightPhase(new Date("2026-12-21T17:00:00Z"), london), "night");

    // Sydney Dec 21 at 06:00 UTC = 17:00 AEDT (summer afternoon!) -> afternoon!
    assert.equal(Astro.getAutoLightPhase(new Date("2026-12-21T06:00:00Z"), sydney), "afternoon");
  });

  await t.test("North-facing Shanghai campus window NEVER sees direct Sun, South-facing Jiangnan window DOES", () => {
    const northWindow = { facingAzDeg: 0, halfFovXDeg: 68, minAltDeg: 11, maxAltDeg: 66 };
    const southWindow = { facingAzDeg: 180, halfFovXDeg: 76, minAltDeg: 4, maxAltDeg: 84 };

    // Sweep every 30 minutes across both Dec 2 and Jun 21 in Shanghai
    for (const dayPrefix of ["2026-12-02", "2026-06-21"]) {
      let northSawSun = false;
      let southSawSun = false;
      for (let h = 0; h < 24; h += 0.5) {
        const d = new Date(`${dayPrefix}T00:00:00Z`);
        d.setTime(d.getTime() + h * 3600000);
        const sun = Astro.getSolarPosition(d, shanghai.lat, shanghai.lon);
        const pN = Astro.projectToWindow(sun.altDeg, sun.azDeg, northWindow);
        const pS = Astro.projectToWindow(sun.altDeg, sun.azDeg, southWindow);
        if (pN.inView) northSawSun = true;
        if (pS.inView) southSawSun = true;
      }
      assert.equal(northSawSun, false, `North window in Shanghai must NEVER see direct Sun on ${dayPrefix}`);
      assert.equal(southSawSun, true, `South window in Shanghai MUST see Sun on ${dayPrefix}`);
    }

    // Verify Sun moves LEFT (East) -> CENTER (South) -> RIGHT (West) in South-facing window!
    const morningSun = Astro.getSolarPosition(new Date("2026-12-02T01:30:00Z"), shanghai.lat, shanghai.lon); // 09:30 CST
    const noonSun = Astro.getSolarPosition(new Date("2026-12-02T04:00:00Z"), shanghai.lat, shanghai.lon);    // 12:00 CST
    const pmSun = Astro.getSolarPosition(new Date("2026-12-02T07:00:00Z"), shanghai.lat, shanghai.lon);      // 15:00 CST
    const pAM = Astro.projectToWindow(morningSun.altDeg, morningSun.azDeg, southWindow);
    const pNoon = Astro.projectToWindow(noonSun.altDeg, noonSun.azDeg, southWindow);
    const pPM = Astro.projectToWindow(pmSun.altDeg, pmSun.azDeg, southWindow);
    assert.ok(pAM.nx < pNoon.nx && pNoon.nx < pPM.nx, `Sun must arc Left->Right in South window (${pAM.nx.toFixed(2)} < ${pNoon.nx.toFixed(2)} < ${pPM.nx.toFixed(2)})`);
    assert.ok(noonSun.altDeg > morningSun.altDeg && noonSun.altDeg > pmSun.altDeg);
    assert.ok(pNoon.ny < pAM.ny && pNoon.ny < pPM.ny, "Noon sun must sit higher (smaller canvas Y) than morning/afternoon");
  });

  await t.test("computes realistic Lunar altitude, phase illumination, and North vs South visibility", () => {
    // Check an entire lunar month (29.5 days) in Shanghai:
    // - South window sees Moon often (~80+ night hours); North window sees Moon ONLY rarely when high northern declination rises NE / sets NW!
    const northWindow = { facingAzDeg: 0, halfFovXDeg: 68, minAltDeg: 8.5, maxAltDeg: 66 };
    const southWindow = { facingAzDeg: 180, halfFovXDeg: 76, minAltDeg: 4, maxAltDeg: 84 };
    let northMoonHours = 0;
    let southMoonHours = 0;
    const baseMs = Date.parse("2026-12-01T00:00:00Z");
    for (let hr = 0; hr < 29 * 24; hr += 1) {
      const d = new Date(baseMs + hr * 3600000);
      const sun = Astro.getSolarPosition(d, shanghai.lat, shanghai.lon);
      if (sun.altDeg > -4) continue; // night hours only
      const moon = Astro.getLunarPositionAndPhase(d, shanghai.lat, shanghai.lon);
      assert.ok(moon.illumination >= 0 && moon.illumination <= 1);
      assert.ok(Number.isFinite(moon.screenSunAngle));
      if (Astro.projectToWindow(moon.altDeg, moon.azDeg, northWindow).inView) northMoonHours++;
      if (Astro.projectToWindow(moon.altDeg, moon.azDeg, southWindow).inView) southMoonHours++;
    }
    assert.ok(southMoonHours > 70, `Expected South window to see Moon across many night hours, got ${southMoonHours}`);
    assert.ok(northMoonHours > 0 && northMoonHours < southMoonHours, `Expected North window to see Moon occasionally (${northMoonHours}h < ${southMoonHours}h)`);
  });
});
