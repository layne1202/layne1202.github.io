/* ==========================================================================
   With Nana (/withnana/) — Interactive Living Cozy Cottage & Twin-Pet Engine
   Real-time twin-city window weather, autonomous cat & dog warm nest AI,
   fetch/teaser play, cross-city visits, decor studio, rituals & soundscapes
   ========================================================================== */

(function () {
  "use strict";

  const CD = window.WithNanaCottageData;

  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  class LivingCottageController {
    constructor(host) {
      this.host = host; // { getState, apiFetch, showToast, openLightboxById, openReunionDossier, openReunionModal, openUploadModal, switchTab, refreshAll }
      this.container = null;
      this.mounted = false;
      this.fxRaf = 0;
      this.aiTimer = 0;
      this.particles = [];
      this.decorActiveSlot = "wallpaper";
      this.vinylPlaying = false;
      this.petPositions = {
        pet_cat: { x: 46.2, y: 86.0, facingLeft: false, pose: "cozy" },
        pet_dog: { x: 53.8, y: 86.2, facingLeft: true, pose: "cozy" }
      };
      this.bubbleTimers = {};
      this.userPannedMobile = false;
      this.savedScrollLeft = null;

      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          if (this.fxRaf) {
            cancelAnimationFrame(this.fxRaf);
            this.fxRaf = 0;
          }
        } else if (this.mounted) {
          this.startFxLoop();
        }
      });
    }

    mount(containerEl) {
      if (!containerEl) return;
      this.container = containerEl;
      this.mounted = true;
      this.render();
      this.startAiLoop();
      this.startFxLoop();
    }

    getSkyPalette(phase, weatherCode = "") {
      const code = String(weatherCode || "").toLowerCase();
      const isCloudy = code.includes("cloud") || code.includes("overcast") || code.includes("rain") || code.includes("snow");
      if (phase === "night") {
        return { top: "#161E31", mid: "#24314A", bot: "#3A445E", celestial: "moon", sunBeam: 0 };
      }
      if (phase === "dawn") {
        return { top: "#7592B5", mid: "#D9A796", bot: "#F7D9B4", celestial: "sun_low", sunBeam: isCloudy ? 0.12 : 0.34 };
      }
      if (phase === "dusk") {
        return { top: "#5D6994", mid: "#CD847A", bot: "#F3BE8D", celestial: "sun_low", sunBeam: isCloudy ? 0.14 : 0.38 };
      }
      if (isCloudy) {
        return { top: "#8DA4B8", mid: "#B9C9D6", bot: "#DCE3E8", celestial: "cloud", sunBeam: 0.08 };
      }
      return { top: "#78A9D4", mid: "#A9CCE6", bot: "#E4EFF6", celestial: "sun", sunBeam: 0.42 };
    }

    buildRoomSvg({ home, profile, weather, souvenirs, isNightOrCold, phase }) {
      const wp = CD.getWallpaper(home?.decor?.wallpaper);
      const himW = weather?.him || { label: "晴朗", tempC: 18, icon: "sun" };
      const herW = weather?.her || { label: "微风", tempC: 12, icon: "cloud" };
      const leftSky = this.getSkyPalette(phase, himW.icon || himW.label);
      const rightSky = this.getSkyPalette(phase, herW.icon || herW.label);
      const isNight = phase === "night";
      const lampOn = isNight || Boolean(home?.goodnight?.active) || Boolean(home?.focus?.him?.active) || Boolean(home?.focus?.her?.active);
      const fireOn = isNightOrCold || Boolean(home?.goodnight?.active) || document.body.classList.contains("is-candlelight");
      const sunAlpha = Math.max(leftSky.sunBeam, rightSky.sunBeam);

      // Garland SVG
      const garlandId = home?.decor?.garland || "fairy_lights";
      let garlandSvg = "";
      if (garlandId === "fairy_lights") {
        const bulbs = [140, 210, 285, 360, 445, 530, 615, 700, 785, 870, 955, 1045].map((bx, i) => {
          const by = 22 + Math.sin((i / 11) * Math.PI) * 24 + (i % 2 === 0 ? 4 : -2);
          return `<g class="wn-fairy-bulb"><circle cx="${bx}" cy="${by}" r="7.5" fill="rgba(255, 216, 130, 0.32)"/><circle cx="${bx}" cy="${by}" r="3.2" fill="#FFE6A3"/></g>`;
        });
        garlandSvg = `<path d="M 90 12 Q 360 64 600 22 Q 840 64 1110 12" fill="none" stroke="rgba(130, 96, 62, 0.42)" stroke-width="1.4"/>${bulbs.join("")}`;
      } else if (garlandId === "ivy_vine") {
        const leaves = [150, 220, 300, 380, 470, 560, 650, 740, 830, 920, 1020].map((lx, i) => {
          const ly = 24 + Math.sin((i / 10) * Math.PI) * 20;
          return `<ellipse cx="${lx}" cy="${ly + 5}" rx="7" ry="4" transform="rotate(${i % 2 ? 25 : -25} ${lx} ${ly + 5})" fill="${i % 3 === 0 ? "#7EA07F" : "#5B8162"}"/>`;
        });
        garlandSvg = `<path d="M 90 12 Q 360 58 600 20 Q 840 58 1110 12" fill="none" stroke="#5D7D5C" stroke-width="2"/>${leaves.join("")}`;
      } else if (garlandId === "bunting_linen") {
        const flags = [160, 240, 320, 400, 790, 870, 950, 1030].map((fx, i) => {
          const fy = 22 + (i % 2) * 8;
          const fill = i % 2 === 0 ? "#D88E7B" : "#F3E4CE";
          return `<polygon points="${fx - 14},${fy} ${fx + 14},${fy} ${fx},${fy + 22}" fill="${fill}" stroke="rgba(120,76,46,0.28)" stroke-width="1"/>`;
        });
        garlandSvg = `<path d="M 110 14 Q 350 42 440 20 M 760 20 Q 880 42 1080 14" fill="none" stroke="rgba(130,96,62,0.5)" stroke-width="1.3"/>${flags.join("")}`;
      }

      // Fireplace SVG (Left Wing)
      const fpStyle = home?.decor?.fireplace || "hearth_warm";
      const flames = fireOn
        ? `<g>
             <ellipse cx="182" cy="436" rx="46" ry="22" fill="rgba(255, 162, 68, 0.25)"/>
             <path class="wn-fire-flame" d="M 164 446 C 158 424 174 410 182 396 C 192 412 206 426 198 446 Z" fill="#E97D3B"/>
             <path class="wn-fire-flame is-inner" d="M 172 446 C 170 432 178 422 182 413 C 188 423 194 434 191 446 Z" fill="#FFD37A"/>
           </g>`
        : `<path d="M 164 444 L 198 438 M 166 438 L 200 445" stroke="#5A3C28" stroke-width="5.5" stroke-linecap="round"/>`;

      const fireplaceSvg =
        fpStyle === "cast_iron"
          ? `<g>
               <rect x="171" y="210" width="22" height="110" fill="#3B3735"/>
               <rect x="122" y="316" width="120" height="142" rx="16" fill="#35312F" stroke="#221F1E" stroke-width="2"/>
               <rect x="140" y="350" width="84" height="86" rx="10" fill="#1D1714" stroke="#6E5A49" stroke-width="2"/>
               ${flames}
               <rect x="112" y="308" width="140" height="14" rx="5" fill="#524842"/>
             </g>`
          : `<g>
               <rect x="88" y="294" width="188" height="164" rx="8" fill="#EFE4D4" stroke="#CEB89D" stroke-width="2"/>
               <rect x="76" y="282" width="212" height="18" rx="6" fill="#E3D0B8" stroke="#C4AB8C" stroke-width="1.8"/>
               <rect x="108" y="314" width="148" height="144" rx="4" fill="#E5D5C0"/>
               <path d="M 136 458 L 136 376 C 136 346 228 346 228 376 L 228 458 Z" fill="#2A201A" stroke="#BA9E7F" stroke-width="2.5"/>
               ${flames}
               <path d="M 154 448 L 208 444 M 158 442 L 204 450" stroke="#4D3322" stroke-width="5" stroke-linecap="round"/>
             </g>`;

      // Souvenirs displayed along mantelpiece (x: 92..260, y: 252)
      const souvenirArt = (souvenirs || []).slice(0, 5).map((s, i) => CD.buildSouvenirSvg(s, i)).join("");

      // Lamp SVG (Right Table)
      const lampId = home?.decor?.lamp || "pleated_warm";
      const lampGlow = lampOn
        ? `<circle cx="916" cy="368" r="88" fill="url(#wnLampGlow)" opacity="0.92"/>`
        : "";
      const lampArt =
        lampId === "paper_lantern"
          ? `<rect x="910" y="402" width="12" height="8" rx="2" fill="#8C6742"/><ellipse cx="916" cy="378" rx="22" ry="26" fill="${lampOn ? "#FFF5D8" : "#F3EBDC"}" stroke="#D6C2A3" stroke-width="1.4"/><path d="M 896 370 Q 916 375 936 370 M 895 384 Q 916 389 937 384" fill="none" stroke="#DEC9AA" stroke-width="1"/>`
          : lampId === "wax_warmer"
            ? `<rect x="900" y="403" width="32" height="7" rx="3" fill="#B58546"/><path d="M 926 403 L 926 356 Q 926 346 914 348 L 912 356" fill="none" stroke="#B58546" stroke-width="3"/><path d="M 902 356 L 922 356 L 918 368 L 906 368 Z" fill="#D5A664"/><rect x="905" y="384" width="14" height="19" rx="3" fill="#F8ECE0" stroke="#D9C3AE" stroke-width="1"/>`
            : lampId === "star_globe"
              ? `<rect x="904" y="401" width="24" height="9" rx="3" fill="#8F6540"/><circle cx="916" cy="380" r="21" fill="${lampOn ? "#F8D59B" : "#E6D2B8"}" stroke="#C5985A" stroke-width="1.4"/><circle cx="910" cy="374" r="1.8" fill="#FFFDF4"/><circle cx="923" cy="384" r="1.5" fill="#FFFDF4"/><circle cx="918" cy="370" r="1.4" fill="#FFFDF4"/>`
              : `<rect x="906" y="403" width="20" height="7" rx="3" fill="#B68447"/><line x1="916" y1="382" x2="916" y2="403" stroke="#B68447" stroke-width="3.2"/><path d="M 894 384 L 938 384 L 928 352 L 904 352 Z" fill="${lampOn ? "#FFF0C8" : "#F3E4CB"}" stroke="#CBA97A" stroke-width="1.5"/><line x1="907" y1="353" x2="903" y2="384" stroke="#D8BA8E" stroke-width="1"/><line x1="916" y1="352" x2="916" y2="384" stroke="#D8BA8E" stroke-width="1"/><line x1="925" y1="353" x2="929" y2="384" stroke="#D8BA8E" stroke-width="1"/>`;

      // Sky Stars or Clouds
      const skyStars = isNight
        ? `<g fill="#FFF7DE" opacity="0.82">
             <circle cx="452" cy="96" r="1.6"/><circle cx="496" cy="118" r="1.2"/><circle cx="548" cy="88" r="1.8"/>
             <circle cx="646" cy="92" r="1.5"/><circle cx="712" cy="112" r="1.8"/><circle cx="748" cy="86" r="1.3"/>
             <path d="M 728 96 A 12 12 0 1 1 716 84 A 9.5 9.5 0 1 0 728 96 Z" fill="#FFE9B5"/>
           </g>`
        : `<g fill="rgba(255, 252, 245, 0.72)">
             <ellipse cx="478" cy="118" rx="34" ry="12"/><ellipse cx="496" cy="114" rx="22" ry="10"/>
             <ellipse cx="704" cy="126" rx="32" ry="11"/><ellipse cx="684" cy="122" rx="20" ry="9"/>
             ${phase === "day" || phase === "dawn" ? `<circle cx="468" cy="96" r="16" fill="#FFF3C8" opacity="0.88"/>` : `<circle cx="718" cy="186" r="18" fill="#FFD39B" opacity="0.85"/>`}
           </g>`;

      const herSnow = String(herW.label || "").includes("雪") || Number(herW.tempC) <= 2;

      return `
        <svg class="wn-room-svg" viewBox="0 0 1200 610" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <linearGradient id="wnWallGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${wp.wallTop}"/>
              <stop offset="100%" stop-color="${wp.wallBot}"/>
            </linearGradient>
            <linearGradient id="wnFloorGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${wp.floorTop}"/>
              <stop offset="100%" stop-color="${wp.floorBot}"/>
            </linearGradient>
            <linearGradient id="wnSkyLeft" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${leftSky.top}"/>
              <stop offset="56%" stop-color="${leftSky.mid}"/>
              <stop offset="100%" stop-color="${leftSky.bot}"/>
            </linearGradient>
            <linearGradient id="wnSkyRight" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${rightSky.top}"/>
              <stop offset="56%" stop-color="${rightSky.mid}"/>
              <stop offset="100%" stop-color="${rightSky.bot}"/>
            </linearGradient>
            <linearGradient id="wnSunShaft" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="rgba(255, 240, 198, 0.44)"/>
              <stop offset="100%" stop-color="rgba(255, 240, 198, 0)"/>
            </linearGradient>
            <radialGradient id="wnLampGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="rgba(255, 214, 134, 0.65)"/>
              <stop offset="55%" stop-color="rgba(255, 196, 108, 0.2)"/>
              <stop offset="100%" stop-color="rgba(255, 196, 108, 0)"/>
            </radialGradient>
            <clipPath id="wnWinClipL"><path d="M 426 278 L 426 112 C 426 70 596 58 596 58 L 596 278 Z"/></clipPath>
            <clipPath id="wnWinClipR"><path d="M 604 278 L 604 58 C 604 58 774 70 774 112 L 774 278 Z"/></clipPath>
          </defs>

          <!-- Architectural Wall & Wainscoting -->
          <rect x="0" y="0" width="1200" height="424" fill="url(#wnWallGrad)"/>
          <rect x="0" y="298" width="1200" height="126" fill="${wp.wainscot}"/>
          <line x1="0" y1="298" x2="1200" y2="298" stroke="${wp.trim}" stroke-width="3"/>
          <g stroke="${wp.trim}" stroke-width="1.2" opacity="0.55" fill="none">
            <rect x="24" y="314" width="120" height="90" rx="3"/>
            <rect x="330" y="314" width="140" height="90" rx="3"/>
            <rect x="500" y="314" width="200" height="90" rx="3"/>
            <rect x="730" y="314" width="140" height="90" rx="3"/>
            <rect x="1030" y="314" width="140" height="90" rx="3"/>
          </g>
          <rect x="0" y="416" width="1200" height="12" fill="${wp.trim}"/>

          <!-- Warm Oak Floorboards -->
          <rect x="0" y="428" width="1200" height="182" fill="url(#wnFloorGrad)"/>
          <g stroke="${wp.floorLine}" stroke-width="1.2">
            <line x1="0" y1="454" x2="1200" y2="454"/>
            <line x1="0" y1="486" x2="1200" y2="486"/>
            <line x1="0" y1="524" x2="1200" y2="524"/>
            <line x1="0" y1="566" x2="1200" y2="566"/>
            <line x1="180" y1="428" x2="90" y2="610"/>
            <line x1="420" y1="428" x2="360" y2="610"/>
            <line x1="600" y1="428" x2="600" y2="610"/>
            <line x1="780" y1="428" x2="840" y2="610"/>
            <line x1="1020" y1="428" x2="1110" y2="610"/>
          </g>

          <!-- Arched Twin-City Panoramic Window (Left: Shanghai | Right: Taiyuan) -->
          <g class="wn-window-group">
            <path d="M 412 288 L 412 110 C 412 48 600 40 600 40 C 600 40 788 48 788 110 L 788 288 Z" fill="#EADBC6" stroke="#C7AE8E" stroke-width="3"/>
            <!-- Left Pane: Shanghai -->
            <g clip-path="url(#wnWinClipL)">
              <rect x="424" y="54" width="174" height="226" fill="url(#wnSkyLeft)"/>
              ${skyStars}
              <!-- Distant Shanghai Skyline & Wutong Trees -->
              <path d="M 424 246 L 448 246 L 448 226 L 460 226 L 460 246 L 484 246 L 489 194 L 494 246 L 512 246 L 512 214 L 526 214 L 526 246 L 598 246 L 598 282 L 424 282 Z"
                    fill="${isNight ? "#1E283B" : "#7F94A6"}" opacity="0.62"/>
              <circle cx="491.5" cy="218" r="5" fill="${isNight ? "#F2C679" : "#97ACBD"}" opacity="0.82"/>
              <path d="M 424 268 Q 468 246 518 264 Q 560 250 598 268 L 598 284 L 424 284 Z" fill="${isNight ? "#1D2C28" : "#6D8A73"}" opacity="0.8"/>
            </g>
            <!-- Right Pane: Taiyuan -->
            <g clip-path="url(#wnWinClipR)">
              <rect x="602" y="54" width="174" height="226" fill="url(#wnSkyRight)"/>
              ${skyStars}
              <!-- Distant Taiyuan Hills & Twin Pagoda Silhouette -->
              <path d="M 602 252 Q 656 226 706 244 Q 748 228 776 248 L 776 282 L 602 282 Z" fill="${isNight ? "#222938" : "#8E939D"}" opacity="0.65"/>
              <path d="M 678 244 L 682 210 L 686 244 Z M 694 246 L 698 214 L 702 246 Z" fill="${isNight ? "#333A4C" : "#777B84"}" opacity="0.75"/>
              <path d="M 602 268 Q 660 254 720 266 Q 752 258 776 268 L 776 284 L 602 284 Z" fill="${herSnow ? "#E9EEF2" : isNight ? "#1F2925" : "#7C8F78"}" opacity="0.88"/>
            </g>
            <!-- Mullion Crossbars & Sill -->
            <line x1="600" y1="54" x2="600" y2="282" stroke="#DFCBB0" stroke-width="6"/>
            <line x1="424" y1="184" x2="776" y2="184" stroke="#DFCBB0" stroke-width="4"/>
            <rect x="398" y="278" width="404" height="15" rx="6" fill="#E3CEB4" stroke="#BE9F7A" stroke-width="1.8"/>
            <!-- Subtle City Glass Labels -->
            <rect x="436" y="250" width="92" height="20" rx="10" fill="rgba(26, 20, 16, 0.42)"/>
            <text x="482" y="264" text-anchor="middle" font-size="10.5" fill="#FFF8EE" font-family="'Noto Serif SC', serif">${esc(profile?.him?.city || "上海")} · ${typeof himW.tempC === "number" ? `${himW.tempC}°C` : esc(himW.label)}</text>
            <rect x="672" y="250" width="92" height="20" rx="10" fill="rgba(26, 20, 16, 0.42)"/>
            <text x="718" y="264" text-anchor="middle" font-size="10.5" fill="#FFF8EE" font-family="'Noto Serif SC', serif">${esc(profile?.her?.city || "太原")} · ${typeof herW.tempC === "number" ? `${herW.tempC}°C` : esc(herW.label)}</text>
          </g>

          <!-- Volumetric Sunlight Beams across Floor -->
          ${sunAlpha > 0.05 ? `<polygon points="434,278 766,278 886,580 314,580" fill="url(#wnSunShaft)" opacity="${sunAlpha}"/>` : ""}

          <!-- Garland -->
          ${garlandSvg}

          <!-- Left Wing: Fireplace + City Souvenirs on Mantel -->
          ${fireplaceSvg}
          <g transform="translate(86, 252)">${souvenirArt}</g>

          <!-- Left-Mid: Vintage Vinyl Turntable Stand -->
          <g>
            <rect x="296" y="388" width="96" height="68" rx="7" fill="#AE7C50" stroke="#7D5432" stroke-width="1.8"/>
            <line x1="308" y1="456" x2="304" y2="474" stroke="#7D5432" stroke-width="4" stroke-linecap="round"/>
            <line x1="380" y1="456" x2="384" y2="474" stroke="#7D5432" stroke-width="4" stroke-linecap="round"/>
            <rect x="304" y="362" width="80" height="26" rx="5" fill="#D2A779" stroke="#8C6038" stroke-width="1.5"/>
            <ellipse cx="338" cy="364" rx="22" ry="7.2" fill="#25211E"/>
            <ellipse cx="338" cy="364" rx="15" ry="4.8" fill="none" stroke="rgba(255,235,205,0.22)" stroke-width="0.9"/>
            <ellipse cx="338" cy="364" rx="7.5" ry="2.7" fill="#C96D59"/>
            <path d="M 372 362 L 351 366" stroke="#E5D1B3" stroke-width="2" stroke-linecap="round"/>
            <text class="wn-vinyl-note" x="348" y="346" font-size="14" fill="#E3A85E" font-family="Georgia, serif">♪</text>
          </g>

          <!-- Mid-Right: Slender Mid-Century Oak Plant Stand -->
          <g>
            <ellipse cx="832" cy="456" rx="34" ry="7" fill="rgba(54, 34, 18, 0.14)"/>
            <line x1="812" y1="396" x2="804" y2="454" stroke="#8C6038" stroke-width="4" stroke-linecap="round"/>
            <line x1="852" y1="396" x2="860" y2="454" stroke="#8C6038" stroke-width="4" stroke-linecap="round"/>
            <line x1="808" y1="430" x2="856" y2="430" stroke="#A6764A" stroke-width="2.6" stroke-linecap="round"/>
            <rect x="794" y="388" width="76" height="10" rx="4" fill="#C29263" stroke="#855B36" stroke-width="1.5"/>
          </g>

          <!-- Centerpiece: Woven Circular Rug + Selected Twin-Pet Warm Nest + Ceramic Bowls -->
          <g>
            <ellipse cx="600" cy="526" rx="242" ry="58" fill="${wp.rugOuter}" stroke="${wp.rugStripe}" stroke-width="3"/>
            <ellipse cx="600" cy="526" rx="206" ry="47" fill="${wp.rugInner}" stroke="${wp.rugStripe}" stroke-width="1.6" stroke-dasharray="8 6"/>
            ${CD.buildNestSvg(home?.decor?.nest)}
            <!-- Twin Pet Food & Water Ceramic Bowls -->
            <g transform="translate(414, 524)">
              <ellipse cx="18" cy="14" rx="18" ry="6.5" fill="#E6D2BC" stroke="#B69777" stroke-width="1.3"/>
              <ellipse cx="18" cy="12" rx="12" ry="4" fill="#A66D42"/>
              <ellipse cx="52" cy="18" rx="15" ry="5.5" fill="#E6D2BC" stroke="#B69777" stroke-width="1.3"/>
              <ellipse cx="52" cy="16" rx="10" ry="3.4" fill="#9BC3D6"/>
            </g>
          </g>

          <!-- Right Wing: Oak Coffee Table (Night Lamp + Ticket Tray + Brass Fortune Canister) -->
          <g>
            <rect x="858" y="408" width="212" height="16" rx="6" fill="#BA895B" stroke="#855B36" stroke-width="1.8"/>
            <rect x="874" y="424" width="180" height="58" rx="4" fill="#A57449" stroke="#7A5230" stroke-width="1.5"/>
            <line x1="882" y1="482" x2="878" y2="504" stroke="#7A5230" stroke-width="4.5" stroke-linecap="round"/>
            <line x1="1046" y1="482" x2="1050" y2="504" stroke="#7A5230" stroke-width="4.5" stroke-linecap="round"/>
            ${lampGlow}
            ${lampArt}
            <!-- Brass Boarding Pass Ticket Tray -->
            <g transform="translate(966, 396)">
              <ellipse cx="24" cy="12" rx="26" ry="6" fill="#C99B58" stroke="#9A7036" stroke-width="1.2"/>
              <rect x="8" y="3" width="32" height="13" rx="2.5" transform="rotate(-7 24 9)" fill="#FFF8EB" stroke="#B68243" stroke-width="1"/>
              <line x1="14" y1="9" x2="32" y2="7" stroke="#C45D4E" stroke-width="1.5"/>
            </g>
            <!-- Brass Fortune Slip Canister -->
            <g transform="translate(1030, 368)">
              <line x1="11" y1="6" x2="14" y2="20" stroke="#DFC092" stroke-width="2.4" stroke-linecap="round"/>
              <line x1="18" y1="3" x2="18" y2="20" stroke="#E8C99A" stroke-width="2.4" stroke-linecap="round"/>
              <line x1="25" y1="7" x2="22" y2="20" stroke="#C45D4E" stroke-width="2.4" stroke-linecap="round"/>
              <rect x="7" y="16" width="22" height="26" rx="5" fill="#B68243" stroke="#855A28" stroke-width="1.4"/>
              <text x="18" y="33" text-anchor="middle" font-size="9.5" fill="#FFF7E6" font-family="'Noto Serif SC', serif">签</text>
            </g>
          </g>

          <!-- Right Entry: Brass Wall Mailbox -->
          <g transform="translate(1094, 304)">
            <rect x="4" y="18" width="58" height="44" rx="10" fill="#B87654" stroke="#804B30" stroke-width="1.8"/>
            <path d="M 10 26 L 33 40 L 56 26" fill="none" stroke="#F6DEC4" stroke-width="1.6"/>
            <rect x="18" y="48" width="30" height="6" rx="3" fill="#E6C38E"/>
            <circle cx="52" cy="14" r="6" fill="#C85343"/>
            <line x1="52" y1="14" x2="52" y2="26" stroke="#804B30" stroke-width="2"/>
          </g>
        </svg>`;
    }

    render() {
      if (!this.container) return;
      const st = this.host.getState();
      const home = st.home;
      const profile = st.profile;
      const pets = st.pets || [];
      const cat = pets.find((p) => p.species === "cat") || { id: "pet_cat", species: "cat", name: "糯米", breed: "orange", accessory: "none", mood: "cozy", level: 1 };
      const dog = pets.find((p) => p.species === "dog") || { id: "pet_dog", species: "dog", name: "豆包", breed: "shiba", accessory: "none", mood: "cozy", level: 1 };
      const weather = st.twinWeather || null;
      const souvenirs = st.souvenirs || [];

      const forceNight = document.body.classList.contains("is-candlelight") || Boolean(home?.goodnight?.active);
      const phase = CD.getSkyPhase(forceNight);
      const herTemp = Number(weather?.her?.tempC);
      const himTemp = Number(weather?.him?.tempC);
      const isCold = (Number.isFinite(herTemp) && herTemp <= 10) || (Number.isFinite(himTemp) && himTemp <= 10);
      const isNightOrCold = phase === "night" || isCold;

      // Linked Gallery Photos for the 3 Wall Frames
      const visiblePhotos = (st.photos || []).filter((p) => !p.isSealed);
      const starredFirst = [...visiblePhotos.filter((p) => p.isStarred), ...visiblePhotos.filter((p) => !p.isStarred)];
      const framePhotos = [starredFirst[0] || null, starredFirst[1] || null, starredFirst[2] || null];

      // Linked Unread Letters / Waiting Blind Q&A -> Mailbox Glow + Dog Mail Carrier!
      const myRole = st.viewer?.role || "him";
      const unreadLetters = (st.letters || []).filter((l) => !l.isOpened && !l.isLocked && l.author !== myRole);
      const waitingPrompts = (st.prompts || []).filter(
        (q) => !q.bothAnswered && ((myRole === "him" && q.herAnswered) || (myRole === "her" && q.himAnswered))
      );
      const mailCount = unreadLetters.length + waitingPrompts.length;

      // Linked Next Reunion Countdown -> Dog Suitcase when <= 3 days!
      const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
      const planned = (st.reunions || [])
        .filter((r) => r.status === "planned" && r.startDate >= today)
        .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
      let daysToReunion = null;
      if (planned) {
        daysToReunion = Math.round((new Date(planned.startDate + "T00:00:00Z") - new Date(today + "T00:00:00Z")) / 86400000);
      }
      const reunionSoon = daysToReunion !== null && daysToReunion <= 3;

      // Pending Incoming Cross-City Pet Visit!
      const incomingVisitPet = pets.find((p) => p.visit?.active && p.visit.toRole === myRole);
      const outgoingVisitPet = pets.find((p) => p.visit?.active && p.visit.fromRole === myRole);

      // Partner Focus Presence or Goodnight Lamp
      const otherRole = myRole === "him" ? "her" : "him";
      const otherName = otherRole === "him" ? profile?.him?.name || "振国" : profile?.her?.name || "娜娜";
      const otherFocus = home?.focus?.[otherRole];
      const myFocus = home?.focus?.[myRole];
      const gn = home?.goodnight;

      const shellClasses = [
        "wn-cottage-shell",
        phase === "night" ? "is-night-glow" : "",
        gn?.active ? "is-goodnight" : "",
        this.vinylPlaying ? "is-vinyl-playing" : ""
      ]
        .filter(Boolean)
        .join(" ");

      const catPos = this.petPositions.pet_cat;
      const dogPos = this.petPositions.pet_dog;
      const effectiveCatPose = gn?.active ? "sleepy" : catPos.pose || cat.mood;
      const effectiveDogPose = gn?.active ? "sleepy" : dogPos.pose || dog.mood;

      const buildWallFrame = (ph, cls, idx) => {
        if (!ph) {
          return `<button type="button" class="wn-wall-frame ${cls}" data-cottage-frame-empty="${idx}" title="点击冲印照片挂上客厅画框">
            <div class="wn-wall-frame-mat"><div class="wn-wall-frame-empty">+ 挂上合影</div></div>
          </button>`;
        }
        const lutCls = ph.filterStyle && ph.filterStyle !== "original" ? `lut-${esc(ph.filterStyle)}` : "";
        return `<button type="button" class="wn-wall-frame ${cls}" data-cottage-frame-photo="${esc(ph.id)}" title="${esc(ph.caption || ph.city || "点击 3D 翻看背面手记")}">
          <div class="wn-wall-frame-mat"><img class="${lutCls}" src="${ph.thumbData}" alt="${esc(ph.caption || "客厅合影")}"></div>
        </button>`;
      };

      const hudRightPills = [];
      if (incomingVisitPet) {
        hudRightPills.push(
          `<button type="button" class="wn-hud-pill is-accent" data-cottage-action="receive-visit" data-pet-id="${esc(incomingVisitPet.id)}">🎒 ${esc(incomingVisitPet.name)}从${esc(incomingVisitPet.visit.fromCity)}串门来啦 · 点此迎进屋</button>`
        );
      } else if (outgoingVisitPet) {
        hudRightPills.push(
          `<button type="button" class="wn-hud-pill" data-cottage-action="pets">🚄 ${esc(outgoingVisitPet.name)}正在去${esc(outgoingVisitPet.visit.toCity)}串门…</button>`
        );
      }
      if (otherFocus?.active) {
        hudRightPills.push(
          `<button type="button" class="wn-hud-pill is-night" data-cottage-action="lamp">📖 ${esc(otherName)}正在台灯下：${esc(otherFocus.label)}</button>`
        );
      } else if (myFocus?.active) {
        hudRightPills.push(
          `<button type="button" class="wn-hud-pill is-night" data-cottage-action="lamp">🕯 云自习进行中 · ${esc(myFocus.label)}</button>`
        );
      }
      if (gn?.active) {
        const gnBy = gn.by === "him" ? profile?.him?.name || "振国" : profile?.her?.name || "娜娜";
        hudRightPills.push(
          `<button type="button" class="wn-hud-pill is-night" data-cottage-action="lamp">🌙 ${esc(gnBy)}留了晚安灯</button>`
        );
      }

      const coCare = home?.coCareToday;
      const coCareBadgeHtml = coCare?.doubleWarmthActive
        ? `<span class="wn-cocare-badge is-double">✦ 今日双人接力达成 · 双倍暖意</span>`
        : coCare?.him || coCare?.her
          ? `<span class="wn-cocare-badge">✧ 今日已照料 1/2 · 另一半互动触发双倍暖意</span>`
          : `<span class="wn-cocare-badge">🐾 双宠零焦虑暖窝 · 随时撸猫摸狗</span>`;

      const prevVp = this.container.querySelector("#wn-cottage-viewport");
      if (prevVp && this.userPannedMobile) {
        this.savedScrollLeft = prevVp.scrollLeft;
      }

      this.container.innerHTML = `
        <div class="${shellClasses}" id="wn-cottage-shell">
          <div class="wn-cottage-stage-wrap">
            <!-- Top Floating Minimal HUD (Pinned cleanly over viewport on Desktop & Mobile!) -->
            <div class="wn-cottage-hud">
              <div class="wn-hud-left">
                <button type="button" class="wn-hud-pill is-warmth" data-cottage-action="decor" title="点击进入软装布置小屋">
                  <span>✦ 暖意 ${Number(home?.warmth || 0)}</span>
                </button>
                <button type="button" class="wn-hud-pill" data-cottage-action="pets" title="查看糯米与豆包的档案">
                  <span>🐾 ${esc(cat.name)} Lv.${cat.level || 1} · ${esc(dog.name)} Lv.${dog.level || 1}</span>
                </button>
              </div>
              <div class="wn-hud-right">${hudRightPills.join("")}</div>
            </div>

            <div class="wn-cottage-viewport" id="wn-cottage-viewport">
              <div class="wn-cottage-scene" id="wn-cottage-scene">
                ${this.buildRoomSvg({ home, profile, weather, souvenirs, isNightOrCold, phase })}

                <!-- 3 Live Photo Frames Linked to Gallery -->
                ${buildWallFrame(framePhotos[0], "wn-wf-1", 1)}
                ${buildWallFrame(framePhotos[1], "wn-wf-2", 2)}
                ${buildWallFrame(framePhotos[2], "wn-wf-3", 3)}

                <!-- Interactive Room Hotspots -->
                <button type="button" class="wn-hotspot wn-hs-fireplace" data-cottage-action="decor-fireplace" aria-label="壁炉与城市纪念摆件">
                  <span class="wn-hotspot-tip">🔥 暖炉与城市纪念架（已藏 ${souvenirs.length} 件）</span>
                </button>
                <button type="button" class="wn-hotspot wn-hs-vinyl" data-cottage-action="vinyl" aria-label="黑胶留声机">
                  <span class="wn-hotspot-tip">♫ ${this.vinylPlaying ? "声景播放中" : "轻触开启白噪音"} · ${esc(home?.vinyl?.trackTitle || "留声机")}</span>
                </button>
                <button type="button" class="wn-hotspot wn-hs-plant" data-cottage-action="plant" aria-label="窗台共同绿植">
                  ${CD.buildPlantSvg(home?.decor?.plant, home?.plantStage?.stage || 2)}
                  <span class="wn-hotspot-tip">🌱 ${esc(home?.plantStage?.name || "舒展双叶")} · 羁绊成长 ${home?.plantExp || 0}</span>
                </button>
                <button type="button" class="wn-hotspot wn-hs-lamp" data-cottage-action="lamp" aria-label="晚安灯与台灯云自习">
                  <span class="wn-hotspot-tip">🕯 晚安留灯 / 台灯云自习陪伴</span>
                </button>
                <button type="button" class="wn-hotspot wn-hs-ticket" data-cottage-action="ticket" aria-label="茶几相聚票根">
                  <span class="wn-hotspot-tip">🎫 ${planned ? `距重逢还有 ${daysToReunion} 天 · 点开卷宗` : "添一张上海⇄太原相聚车票"}</span>
                </button>
                <button type="button" class="wn-hotspot wn-hs-fortune" data-cottage-action="fortune" aria-label="黄铜幸运签筒">
                  <span class="wn-hotspot-tip">🎋 摇一摇 · 今日约会幸运签</span>
                </button>
                <button type="button" class="wn-hotspot wn-hs-mailbox" data-cottage-action="mailbox" aria-label="玄关火漆信箱">
                  ${mailCount > 0 ? `<span class="wn-hotspot-badge">${mailCount}</span>` : ""}
                  <span class="wn-hotspot-tip">✉ ${mailCount > 0 ? `有 ${mailCount} 份新信件/盲盒待拆` : "火漆信箱与盲盒慢问答"}</span>
                </button>

                <!-- Living Cat & Dog Actors (Positioned synchronously in pixels via applyPetTransforms) -->
                <button type="button" class="wn-pet-actor${catPos.facingLeft ? " is-facing-left" : ""}" id="wn-pet-actor-cat"
                        data-pet-tap="${esc(cat.id)}" aria-label="抚摸${esc(cat.name)}">
                  ${CD.buildCatSvg(cat, { pose: effectiveCatPose })}
                  <span class="wn-pet-name-tag">${esc(cat.name)}</span>
                </button>

                <button type="button" class="wn-pet-actor${dogPos.facingLeft ? " is-facing-left" : ""}" id="wn-pet-actor-dog"
                        data-pet-tap="${esc(dog.id)}" aria-label="抚摸${esc(dog.name)}">
                  ${CD.buildDogSvg(dog, { pose: effectiveDogPose, holdingMail: mailCount > 0, reunionSoon })}
                  <span class="wn-pet-name-tag">${esc(dog.name)}</span>
                </button>

                <!-- Ambient Night Lighting & Canvas Weather/Dust Layer -->
                <div class="wn-cottage-night-veil"></div>
                <canvas class="wn-cottage-fx" id="wn-cottage-fx"></canvas>
              </div>
            </div>

            <!-- Mobile Panoramic Quick Pan Hints (Pinned cleanly to frame edges) -->
            <button type="button" class="wn-pan-hint is-left" id="wn-pan-left-btn">← 壁炉与留声机</button>
            <button type="button" class="wn-pan-hint is-right" id="wn-pan-right-btn">台灯与信箱 →</button>
          </div>

          <!-- Cozy Interaction Dock -->
          <div class="wn-cottage-dock">
            <div class="wn-dock-actions">
              <button type="button" class="wn-dock-btn" data-pet-quick="pet" data-pet-id="${esc(cat.id)}">🐱 撸${esc(cat.name)}</button>
              <button type="button" class="wn-dock-btn" data-pet-quick="pet" data-pet-id="${esc(dog.id)}">🐶 摸${esc(dog.name)}</button>
              <button type="button" class="wn-dock-btn" data-pet-quick="feed" data-pet-id="${esc(cat.id)}">🐟 喂小鱼干</button>
              <button type="button" class="wn-dock-btn" data-pet-quick="play" data-pet-id="${esc(dog.id)}">🎾 抛球逗玩</button>
              <button type="button" class="wn-dock-btn is-warm" data-cottage-action="visit">🚄 派宠串门</button>
              <button type="button" class="wn-dock-btn" data-cottage-action="decor">🏡 装扮小屋</button>
              <button type="button" class="wn-dock-btn" data-cottage-action="lamp">🕯 晚安/自习</button>
              <button type="button" class="wn-dock-btn" data-cottage-action="fortune">🎋 幸运签</button>
              <button type="button" class="wn-dock-btn" data-cottage-action="vinyl">♫ ${this.vinylPlaying ? "声景开" : "留声机"}</button>
              <button type="button" class="wn-dock-btn" data-cottage-action="diary">📜 小屋手账</button>
            </div>
            <div class="wn-dock-meta">${coCareBadgeHtml}</div>
          </div>
        </div>
      `;

      this.applyPetTransforms(true);
      requestAnimationFrame(() => this.applyPetTransforms(false));
      this.bindSceneEvents();
      this.resizeFxCanvas();

      // Always keep mobile viewport centered on Twin-City Window + Cat/Dog Nest until user manually pans!
      if (window.innerWidth <= 720) {
        const vp = this.container.querySelector("#wn-cottage-viewport");
        if (vp) {
          const applyCenter = () => {
            const target =
              this.userPannedMobile && this.savedScrollLeft !== null
                ? this.savedScrollLeft
                : Math.max(0, Math.round((vp.scrollWidth - vp.clientWidth) / 2));
            vp.scrollLeft = target;
          };
          applyCenter();
          requestAnimationFrame(() => requestAnimationFrame(applyCenter));
        }
      }
    }

    applyPetTransforms(instant = false) {
      const scene = this.container?.querySelector("#wn-cottage-scene");
      if (!scene) return;
      const w = scene.clientWidth || 1000;
      const h = scene.clientHeight || 508;
      ["pet_cat", "pet_dog"].forEach((pid) => {
        const el = scene.querySelector(pid === "pet_cat" ? "#wn-pet-actor-cat" : "#wn-pet-actor-dog");
        const pos = this.petPositions[pid];
        if (!el || !pos) return;
        const clampedX = Math.max(38, Math.min(62, pos.x));
        const clampedY = Math.max(82.5, Math.min(89.2, pos.y));
        const ew = el.offsetWidth || 96;
        const eh = el.offsetHeight || 92;
        const px = (clampedX / 100) * w - ew / 2;
        const py = (clampedY / 100) * h - eh;
        if (instant) el.style.transition = "none";
        el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
        if (instant) {
          void el.offsetWidth;
          el.style.transition = "";
        }
        el.classList.toggle("is-facing-left", Boolean(pos.facingLeft));
      });
    }

    bindSceneEvents() {
      const root = this.container;
      if (!root) return;

      // Mobile pan hint buttons & manual pan tracking
      const vp = root.querySelector("#wn-cottage-viewport");
      vp?.addEventListener(
        "touchstart",
        () => {
          this.userPannedMobile = true;
        },
        { passive: true }
      );
      root.querySelector("#wn-pan-left-btn")?.addEventListener("click", () => {
        this.userPannedMobile = true;
        vp?.scrollTo({ left: 0, behavior: "smooth" });
      });
      root.querySelector("#wn-pan-right-btn")?.addEventListener("click", () => {
        this.userPannedMobile = true;
        if (vp) vp.scrollTo({ left: vp.scrollWidth, behavior: "smooth" });
      });

      // Wall gallery photo frames
      root.querySelectorAll("[data-cottage-frame-photo]").forEach((btn) => {
        btn.addEventListener("click", () => this.host.openLightboxById(btn.dataset.cottageFramePhoto));
      });
      root.querySelectorAll("[data-cottage-frame-empty]").forEach((btn) => {
        btn.addEventListener("click", () => this.host.openUploadModal());
      });

      // Direct pet taps
      root.querySelectorAll("[data-pet-tap]").forEach((btn) => {
        btn.addEventListener("click", () => this.interactWithPet(btn.dataset.petTap, "pet"));
      });

      // Quick dock pet actions
      root.querySelectorAll("[data-pet-quick]").forEach((btn) => {
        btn.addEventListener("click", () => this.interactWithPet(btn.dataset.petId, btn.dataset.petQuick));
      });

      // Room hotspot & dock modals
      root.querySelectorAll("[data-cottage-action]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const act = btn.dataset.cottageAction;
          if (act === "decor") this.openDecorModal("wallpaper");
          else if (act === "decor-fireplace") this.openDecorModal("fireplace");
          else if (act === "pets") this.openPetsModal("profile");
          else if (act === "visit") this.openPetsModal("visit");
          else if (act === "receive-visit") this.receivePetVisit(btn.dataset.petId);
          else if (act === "lamp") this.openLampModal();
          else if (act === "vinyl") this.openVinylModal();
          else if (act === "fortune") this.openFortuneModal();
          else if (act === "diary") this.openDiaryModal();
          else if (act === "plant") this.openDecorModal("plant");
          else if (act === "mailbox") this.host.switchTab("letters");
          else if (act === "ticket") {
            const st = this.host.getState();
            const planned = (st.reunions || []).find((r) => r.status === "planned") || st.reunions?.[0];
            if (planned) this.host.openReunionDossier(planned.id);
            else this.host.openReunionModal(null);
          }
        });
      });

      if (!this._resizeBound) {
        this._resizeBound = true;
        window.addEventListener("resize", () => {
          this.applyPetTransforms();
          this.resizeFxCanvas();
        });
      }
    }

    spawnBurst(petId, symbol = "♡") {
      const scene = this.container?.querySelector("#wn-cottage-scene");
      const el = scene?.querySelector(petId === "pet_cat" ? "#wn-pet-actor-cat" : "#wn-pet-actor-dog");
      if (!scene || !el) return;
      const rect = el.getBoundingClientRect();
      const sRect = scene.getBoundingClientRect();
      const cx = rect.left - sRect.left + rect.width * 0.5;
      const cy = rect.top - sRect.top + rect.height * 0.25;
      for (let i = 0; i < 4; i++) {
        const span = document.createElement("span");
        span.className = "wn-float-burst";
        span.textContent = i % 2 === 0 ? symbol : "✦";
        span.style.left = `${cx + (Math.random() - 0.5) * 32}px`;
        span.style.top = `${cy + (Math.random() - 0.5) * 14}px`;
        span.style.setProperty("--dx", `${(Math.random() - 0.5) * 36}px`);
        span.style.animationDelay = `${i * 75}ms`;
        scene.appendChild(span);
        setTimeout(() => span.remove(), 1200);
      }
    }

    showPetBubble(petId, text, duration = 3400) {
      const scene = this.container?.querySelector("#wn-cottage-scene");
      const el = scene?.querySelector(petId === "pet_cat" ? "#wn-pet-actor-cat" : "#wn-pet-actor-dog");
      if (!el) return;
      el.querySelector(".wn-pet-bubble")?.remove();
      const b = document.createElement("div");
      b.className = "wn-pet-bubble";
      b.textContent = text;
      el.appendChild(b);
      clearTimeout(this.bubbleTimers[petId]);
      this.bubbleTimers[petId] = setTimeout(() => b.remove(), duration);
    }

    playToyAnimation(petId) {
      const scene = this.container?.querySelector("#wn-cottage-scene");
      if (!scene) return;
      const w = scene.clientWidth || 1000;
      const h = scene.clientHeight || 508;
      const targetX = petId === "pet_dog" ? 56 + Math.random() * 5.5 : 39.5 + Math.random() * 5.5;
      const targetY = 85.5 + Math.random() * 3.0;
      const toy = document.createElement("div");
      toy.className = "wn-toy-actor";
      toy.textContent = petId === "pet_dog" ? "🎾" : "🪶";
      toy.style.transform = `translate3d(${(0.5 * w).toFixed(0)}px, ${(0.52 * h).toFixed(0)}px, 0)`;
      scene.appendChild(toy);
      requestAnimationFrame(() => {
        toy.style.transform = `translate3d(${((targetX / 100) * w).toFixed(0)}px, ${((targetY / 100) * h - 18).toFixed(0)}px, 0) rotate(220deg)`;
      });

      const prevPos = { ...this.petPositions[petId] };
      this.petPositions[petId] = { x: targetX, y: targetY, facingLeft: targetX < prevPos.x, pose: "playful" };
      this.applyPetTransforms();
      setTimeout(() => {
        toy.style.opacity = "0";
        setTimeout(() => toy.remove(), 260);
        this.petPositions[petId] = { x: petId === "pet_dog" ? 53.8 : 46.2, y: 86.0, facingLeft: petId === "pet_dog", pose: "cozy" };
        this.applyPetTransforms();
      }, 1500);
    }

    async interactWithPet(petId, action) {
      if (navigator.vibrate) {
        try { navigator.vibrate(action === "play" ? [14, 24, 14] : 14); } catch {}
      }
      CD.CottageAudio.playFoley(action === "pet" ? "purr" : "chime");

      const el = this.container?.querySelector(petId === "pet_cat" ? "#wn-pet-actor-cat" : "#wn-pet-actor-dog");
      if (el) {
        el.classList.remove("is-jumping");
        void el.offsetWidth;
        el.classList.add("is-jumping");
      }
      this.spawnBurst(petId, action === "feed" ? "🐟" : action === "play" ? "✦" : "♡");
      if (action === "play") this.playToyAnimation(petId);

      const res = await this.host.apiFetch(`/pets/${encodeURIComponent(petId)}/interact`, {
        method: "POST",
        body: JSON.stringify({ action })
      });
      if (!res.ok || !res.data?.pet) {
        this.host.showToast(res.data?.error || "互动稍后再试哦");
        return;
      }

      const st = this.host.getState();
      const idx = (st.pets || []).findIndex((p) => p.id === petId);
      if (idx !== -1) st.pets[idx] = res.data.pet;
      if (res.data.home) st.home = res.data.home;
      if (res.data.petLogs) st.petLogs = res.data.petLogs;

      const sp = res.data.pet.species;
      const pool = CD.PET_WHISPERS[sp]?.[action === "pet" ? "purring" : action === "play" ? "playful" : "excited"] || ["开心 ✦"];
      const line = pool[Math.floor(Math.random() * pool.length)];
      this.petPositions[petId].pose = action === "pet" ? "purring" : action === "play" ? "playful" : "excited";
      this.render();
      this.showPetBubble(petId, line);

      if (res.data.bonusTriggered) {
        this.host.showToast(`✦ 双人接力达成「双倍暖意时刻」！暖意 +${res.data.warmthEarned}`, 3200);
      } else {
        this.host.showToast(`${res.data.pet.name}很开心！暖意 +${res.data.warmthEarned} ✦`, 2100);
      }
    }

    /* ==================== AUTONOMOUS TWIN-PET COZY AI ==================== */
    startAiLoop() {
      if (this.aiTimer) clearInterval(this.aiTimer);
      this.aiTimer = window.setInterval(() => {
        if (document.hidden || !this.mounted || !this.container) return;
        const st = this.host.getState();
        if (st.home?.goodnight?.active) {
          // Tuck both gently inside the shared circular warm nest!
          this.petPositions.pet_cat = { x: 46.4, y: 85.8, facingLeft: false, pose: "sleepy" };
          this.petPositions.pet_dog = { x: 53.6, y: 86.2, facingLeft: true, pose: "sleepy" };
          this.applyPetTransforms();
          return;
        }
        const roll = Math.random();
        if (roll < 0.45) {
          // Snuggle side-by-side inside the shared circular warm nest!
          this.petPositions.pet_cat = { x: 46.2, y: 86.0, facingLeft: false, pose: "cozy" };
          this.petPositions.pet_dog = { x: 53.8, y: 86.2, facingLeft: true, pose: "cozy" };
        } else if (roll < 0.74) {
          // Stroll gently strictly within the plush circular rug bounds (never overlapping furniture!)
          const nextCatX = 41 + Math.random() * 7.5;
          const nextDogX = 51.5 + Math.random() * 8;
          this.petPositions.pet_cat = {
            x: nextCatX,
            y: 84.5 + Math.random() * 3.8,
            facingLeft: nextCatX < this.petPositions.pet_cat.x,
            pose: "cozy"
          };
          this.petPositions.pet_dog = {
            x: nextDogX,
            y: 84.8 + Math.random() * 3.8,
            facingLeft: nextDogX < this.petPositions.pet_dog.x,
            pose: "cozy"
          };
        } else {
          // Cozy mutual interaction whisper
          const pid = Math.random() < 0.5 ? "pet_cat" : "pet_dog";
          const sp = pid === "pet_cat" ? "cat" : "dog";
          const pool = CD.PET_WHISPERS[sp].cozy;
          this.showPetBubble(pid, pool[Math.floor(Math.random() * pool.length)], 3200);
        }
        this.applyPetTransforms();
      }, 6800);
    }

    /* ==================== LIGHTWEIGHT CANVAS WEATHER & DUST FX ==================== */
    resizeFxCanvas() {
      const cv = this.container?.querySelector("#wn-cottage-fx");
      const scene = this.container?.querySelector("#wn-cottage-scene");
      if (!cv || !scene) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.max(300, Math.round(scene.clientWidth * dpr));
      cv.height = Math.max(200, Math.round(scene.clientHeight * dpr));
      if (!this.particles.length) {
        for (let i = 0; i < 34; i++) {
          this.particles.push({
            x: Math.random(),
            y: Math.random(),
            r: 1 + Math.random() * 2.2,
            vx: (Math.random() - 0.5) * 0.00018,
            vy: -0.00008 - Math.random() * 0.00015,
            a: 0.25 + Math.random() * 0.55,
            kind: i < 16 ? "dust" : i < 26 ? "snow" : "rain"
          });
        }
      }
    }

    startFxLoop() {
      if (this.fxRaf) cancelAnimationFrame(this.fxRaf);
      const tick = () => {
        if (!this.mounted || document.hidden) {
          this.fxRaf = 0;
          return;
        }
        const cv = this.container?.querySelector("#wn-cottage-fx");
        if (cv && cv.width > 0) {
          const ctx = cv.getContext("2d");
          const w = cv.width;
          const h = cv.height;
          ctx.clearRect(0, 0, w, h);

          const st = this.host.getState();
          const himLabel = String(st.twinWeather?.him?.label || "");
          const herLabel = String(st.twinWeather?.her?.label || "");
          const herTemp = Number(st.twinWeather?.her?.tempC);
          const showRainLeft = himLabel.includes("雨");
          const showSnowRight = herLabel.includes("雪") || (Number.isFinite(herTemp) && herTemp <= 2);

          for (const p of this.particles) {
            if (p.kind === "dust") {
              p.x += p.vx;
              p.y += p.vy;
              if (p.y < 0.14) p.y = 0.88;
              if (p.x < 0.15) p.x = 0.85;
              if (p.x > 0.85) p.x = 0.15;
              ctx.fillStyle = `rgba(255, 232, 178, ${(p.a * 0.65).toFixed(2)})`;
              ctx.beginPath();
              ctx.arc(p.x * w, p.y * h, p.r, 0, Math.PI * 2);
              ctx.fill();
            } else if (p.kind === "snow" && showSnowRight) {
              // Confined cleanly inside Right Taiyuan windowpane (x: 50.4%..64.2%, y: 12%..44%)
              if (p.x < 0.505 || p.x > 0.642) p.x = 0.506 + Math.random() * 0.135;
              if (p.y < 0.12 || p.y > 0.44) p.y = 0.12 + Math.random() * 0.04;
              p.y += 0.0012;
              p.x += Math.sin(p.y * 28) * 0.00035;
              ctx.fillStyle = `rgba(255, 255, 255, ${(p.a * 0.92).toFixed(2)})`;
              ctx.beginPath();
              ctx.arc(p.x * w, p.y * h, p.r * 0.95, 0, Math.PI * 2);
              ctx.fill();
            } else if (p.kind === "rain" && showRainLeft) {
              // Confined cleanly inside Left Shanghai windowpane (x: 35.6%..49.4%, y: 12%..44%)
              if (p.x < 0.356 || p.x > 0.494) p.x = 0.357 + Math.random() * 0.135;
              if (p.y < 0.12 || p.y > 0.44) p.y = 0.12 + Math.random() * 0.05;
              p.y += 0.006;
              p.x -= 0.001;
              ctx.strokeStyle = "rgba(218, 236, 252, 0.55)";
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(p.x * w, p.y * h);
              ctx.lineTo((p.x - 0.004) * w, (p.y + 0.022) * h);
              ctx.stroke();
            }
          }
        }
        this.fxRaf = requestAnimationFrame(tick);
      };
      this.fxRaf = requestAnimationFrame(tick);
    }

    /* ==================== MODAL 1: COZY DECOR STUDIO ==================== */
    openDecorModal(initialSlot = "wallpaper") {
      this.decorActiveSlot = initialSlot;
      const renderBody = () => {
        const st = this.host.getState();
        const home = st.home;
        const unlocked = new Set(home?.unlocked || []);
        const curSlot = CD.DECOR_SLOTS.find((s) => s.key === this.decorActiveSlot) || CD.DECOR_SLOTS[0];
        const equippedId = home?.decor?.[curSlot.key];

        const body = document.getElementById("wn-simple-body");
        document.getElementById("wn-simple-title").textContent = `装扮我们的小屋 · 当前暖意 ✦ ${home?.warmth || 0}`;
        body.innerHTML = `
          <div class="wn-form-stack">
            <div class="wn-decor-tabs">
              ${CD.DECOR_SLOTS.map(
                (s) => `<button type="button" class="wn-mini-tab${s.key === curSlot.key ? " is-active" : ""}" data-dec-slot="${s.key}">${esc(s.label)}</button>`
              ).join("")}
            </div>
            <div class="wn-decor-grid">
              ${curSlot.items
                .map((it) => {
                  const isEquipped = equippedId === it.id;
                  const isUnlocked = it.cost === 0 || unlocked.has(`${curSlot.key}:${it.id}`);
                  return `
                    <button type="button" class="wn-decor-card${isEquipped ? " is-equipped" : ""}" data-dec-pick="${it.id}">
                      <span class="wn-decor-swatch" style="background:${it.swatch};"></span>
                      <span class="wn-decor-info">
                        <strong>${esc(it.label)}</strong>
                        <small>${esc(it.desc)}</small>
                      </span>
                      <span class="wn-decor-price">${isEquipped ? "已布置" : isUnlocked ? "换上" : `✦ ${it.cost}`}</span>
                    </button>`;
                })
                .join("")}
            </div>
            <p class="wn-auth-hint" style="text-align:left;margin:0.2rem 0 0;">
              💡 暖意值完全由你们的真实生活自然累积：传合影 +25、记相聚 +40、写背面手记 +12、盲盒问答 +15~25、双人接力撸宠再送 +25！
            </p>
          </div>
        `;
        body.querySelectorAll("[data-dec-slot]").forEach((b) => {
          b.addEventListener("click", () => {
            this.decorActiveSlot = b.dataset.decSlot;
            renderBody();
          });
        });
        body.querySelectorAll("[data-dec-pick]").forEach((b) => {
          b.addEventListener("click", async () => {
            const res = await this.host.apiFetch("/home/decor", {
              method: "PUT",
              body: JSON.stringify({ slot: curSlot.key, itemId: b.dataset.decPick })
            });
            if (!res.ok) {
              this.host.showToast(res.data?.error || "切换失败");
              return;
            }
            const state = this.host.getState();
            state.home = res.data.home;
            if (res.data.petLogs) state.petLogs = res.data.petLogs;
            CD.CottageAudio.playFoley("chime");
            this.render();
            renderBody();
            this.host.showToast(res.data.newlyUnlocked ? "✦ 新软装已解锁并布置进小屋！" : "✦ 小屋已换上新装扮！");
          });
        });
      };
      renderBody();
      this.host.openModal("wn-simple-modal");
    }

    /* ==================== MODAL 2: TWIN-PET SANCTUARY & CROSS-CITY VISIT ==================== */
    openPetsModal(tab = "profile") {
      let curTab = tab;
      const renderBody = () => {
        const st = this.host.getState();
        const pets = st.pets || [];
        const home = st.home;
        const unlocked = new Set(home?.unlocked || []);
        const myRole = st.viewer?.role || "him";
        const otherCity = myRole === "him" ? st.profile?.her?.city || "太原" : st.profile?.him?.city || "上海";
        const otherName = myRole === "him" ? st.profile?.her?.name || "娜娜" : st.profile?.him?.name || "振国";

        document.getElementById("wn-simple-title").textContent = "猫狗暖窝 · 养成与跨城串门";
        const body = document.getElementById("wn-simple-body");

        const allPostcards = pets.flatMap((p) => p.postcards || []).sort((a, b) => (b.receivedAt || "").localeCompare(a.receivedAt || ""));

        let innerHtml = "";
        if (curTab === "profile") {
          innerHtml = `
            <div class="wn-pet-cards-grid">
              ${pets
                .map((pet) => {
                  const breedsObj = pet.species === "cat" ? CD.CAT_BREEDS : CD.DOG_BREEDS;
                  const avatar = pet.species === "cat" ? CD.buildCatSvg(pet) : CD.buildDogSvg(pet);
                  return `
                    <div class="wn-pet-panel-card" data-pet-card="${esc(pet.id)}">
                      <div class="wn-pet-panel-head">
                        <div class="wn-pet-avatar-box">${avatar}</div>
                        <div style="flex:1;min-width:0;">
                          <strong style="font-family:var(--font-serif);font-size:1rem;">${esc(pet.name)}</strong>
                          <div style="font-size:0.73rem;color:var(--gold);margin-top:2px;">Lv.${pet.level} · ${esc(pet.stage)}</div>
                        </div>
                      </div>
                      <div class="wn-pet-bars">
                        <div class="wn-pet-bar-row"><span>亲密度</span><div class="wn-pet-track"><div class="wn-pet-fill" style="width:${pet.affection}%;"></div></div><span>${pet.affection}</span></div>
                        <div class="wn-pet-bar-row"><span>暖饱度</span><div class="wn-pet-track"><div class="wn-pet-fill" style="width:${pet.satiety}%;"></div></div><span>${pet.satiety}</span></div>
                        <div class="wn-pet-bar-row"><span>成长值</span><div class="wn-pet-track"><div class="wn-pet-fill" style="width:${pet.progressPct}%;"></div></div><span>${pet.progressPct}%</span></div>
                      </div>
                      <label class="wn-field">
                        <span>昵称</span>
                        <input type="text" maxlength="16" value="${esc(pet.name)}" data-pet-name-in="${esc(pet.id)}">
                      </label>
                      <label class="wn-field">
                        <span>品种</span>
                        <select data-pet-breed-in="${esc(pet.id)}">
                          ${Object.values(breedsObj)
                            .map((b) => `<option value="${b.id}" ${b.id === pet.breed ? "selected" : ""}>${esc(b.label)} · ${esc(b.desc)}</option>`)
                            .join("")}
                        </select>
                      </label>
                      <label class="wn-field">
                        <span>小配饰（当前暖意 ✦ ${home?.warmth || 0}）</span>
                        <select data-pet-acc-in="${esc(pet.id)}">
                          ${CD.PET_ACCESSORIES.map((a) => {
                            const owned = a.cost === 0 || unlocked.has(`acc:${a.id}`);
                            return `<option value="${a.id}" ${a.id === pet.accessory ? "selected" : ""}>${esc(a.label)}${owned ? "" : ` (✦ ${a.cost} 解锁)`}</option>`;
                          }).join("")}
                        </select>
                      </label>
                      <button type="button" class="wn-btn-primary wn-btn-sm" data-pet-save="${esc(pet.id)}">保存${esc(pet.name)}装扮</button>
                    </div>`;
                })
                .join("")}
            </div>
          `;
        } else if (curTab === "visit") {
          const giftPresets = CD.VISIT_GIFTS[myRole] || CD.VISIT_GIFTS.him;
          const activeIncoming = pets.find((p) => p.visit?.active && p.visit.toRole === myRole);
          innerHtml = `
            <div class="wn-form-stack">
              ${
                activeIncoming
                  ? `<div class="wn-visit-banner">
                       <div>
                         <strong style="font-family:var(--font-serif);color:var(--rose);">🎒 ${esc(activeIncoming.name)}从${esc(activeIncoming.visit.fromCity)}带来「${esc(activeIncoming.visit.gift)}」！</strong>
                         <p style="margin:0.25rem 0 0;font-size:0.82rem;color:var(--text);">“${esc(activeIncoming.visit.message)}”</p>
                       </div>
                       <button type="button" class="wn-btn-primary wn-btn-sm" data-recv-btn="${esc(activeIncoming.id)}">迎进屋收下 ✦</button>
                     </div>`
                  : ""
              }
              <form id="wn-visit-form" class="wn-form-stack">
                <label class="wn-field">
                  <span>派哪只小家伙去${esc(otherCity)}看${esc(otherName)}？</span>
                  <select id="wn-visit-pet">
                    ${pets.map((p) => `<option value="${esc(p.id)}">${p.species === "cat" ? "🐱" : "🐶"} ${esc(p.name)}（Lv.${p.level}）</option>`).join("")}
                  </select>
                </label>
                <label class="wn-field">
                  <span>往小书包里塞一份城市伴手礼</span>
                  <input id="wn-visit-gift" type="text" maxlength="40" value="${esc(giftPresets[0])}" placeholder="比如：上海蝴蝶酥 / 太原老陈醋糖">
                  <div class="wn-pill-choices" style="margin-top:0.35rem;">
                    ${giftPresets.map((g) => `<button type="button" data-gift-pick="${esc(g)}">${esc(g)}</button>`).join("")}
                  </div>
                </label>
                <label class="wn-field">
                  <span>给${esc(otherName)}带一句悄悄话</span>
                  <textarea id="wn-visit-msg" rows="2" maxlength="160" placeholder="让小家伙替你跨越千里送去拥抱…"></textarea>
                </label>
                <button type="submit" class="wn-btn-primary wn-btn-full">背上小书包，出发去${esc(otherCity)} ✦</button>
              </form>
            </div>
          `;
        } else {
          innerHtml = allPostcards.length
            ? `<div class="wn-form-stack">
                ${allPostcards
                  .map(
                    (c) => `
                  <div class="wn-log-item" style="display:grid;gap:0.3rem;padding:0.75rem 0.9rem;">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <strong style="color:var(--gold);">${c.species === "cat" ? "🐱" : "🐶"} ${esc(c.petName)} · ${esc(c.fromCity)} → ${esc(c.toCity)}</strong>
                      <small>${esc(c.date || "")}</small>
                    </div>
                    <div style="font-size:0.84rem;color:var(--text-strong);">伴手礼：${esc(c.gift)}</div>
                    <div style="font-size:0.8rem;color:var(--muted);">“${esc(c.message)}”</div>
                  </div>`
                  )
                  .join("")}
               </div>`
            : `<div class="wn-empty" style="padding:1.6rem;"><p>派糯米或豆包坐高铁去对方城市串门一次，就能收集第一张双城旅行手绘明信片 ✦</p></div>`;
        }

        body.innerHTML = `
          <div class="wn-form-stack">
            <div class="wn-decor-tabs">
              <button type="button" class="wn-mini-tab${curTab === "profile" ? " is-active" : ""}" data-ptab="profile">双宠档案与换装</button>
              <button type="button" class="wn-mini-tab${curTab === "visit" ? " is-active" : ""}" data-ptab="visit">🚄 派宠跨城串门</button>
              <button type="button" class="wn-mini-tab${curTab === "postcards" ? " is-active" : ""}" data-ptab="postcards">📮 旅行明信片 (${allPostcards.length})</button>
            </div>
            ${innerHtml}
          </div>
        `;

        body.querySelectorAll("[data-ptab]").forEach((b) => {
          b.addEventListener("click", () => {
            curTab = b.dataset.ptab;
            renderBody();
          });
        });

        body.querySelectorAll("[data-pet-save]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const pid = btn.dataset.petSave;
            const name = body.querySelector(`[data-pet-name-in="${pid}"]`)?.value?.trim();
            const breed = body.querySelector(`[data-pet-breed-in="${pid}"]`)?.value;
            const accessory = body.querySelector(`[data-pet-acc-in="${pid}"]`)?.value;
            const res = await this.host.apiFetch(`/pets/${encodeURIComponent(pid)}`, {
              method: "PUT",
              body: JSON.stringify({ name, breed, accessory })
            });
            if (!res.ok) {
              this.host.showToast(res.data?.error || "保存失败");
              return;
            }
            const state = this.host.getState();
            const idx = state.pets.findIndex((p) => p.id === pid);
            if (idx !== -1) state.pets[idx] = res.data.pet;
            if (res.data.home) state.home = res.data.home;
            this.render();
            renderBody();
            this.host.showToast(`✦ ${res.data.pet.name}的新造型已经更新啦！`);
          });
        });

        body.querySelectorAll("[data-gift-pick]").forEach((b) => {
          b.addEventListener("click", () => {
            const inp = body.querySelector("#wn-visit-gift");
            if (inp) inp.value = b.dataset.giftPick;
          });
        });

        body.querySelector("[data-recv-btn]")?.addEventListener("click", async (ev) => {
          await this.receivePetVisit(ev.currentTarget.dataset.recvBtn);
          curTab = "postcards";
          renderBody();
        });

        body.querySelector("#wn-visit-form")?.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          const pid = body.querySelector("#wn-visit-pet").value;
          const gift = body.querySelector("#wn-visit-gift").value.trim();
          const message = body.querySelector("#wn-visit-msg").value.trim();
          const res = await this.host.apiFetch(`/pets/${encodeURIComponent(pid)}/visit`, {
            method: "POST",
            body: JSON.stringify({ gift, message })
          });
          if (!res.ok) {
            this.host.showToast(res.data?.error || "出发失败");
            return;
          }
          const state = this.host.getState();
          const idx = state.pets.findIndex((p) => p.id === pid);
          if (idx !== -1) state.pets[idx] = res.data.pet;
          if (res.data.home) state.home = res.data.home;
          if (res.data.petLogs) state.petLogs = res.data.petLogs;
          this.host.closeModal("wn-simple-modal");
          this.render();
          this.host.showToast(`🚄 ${res.data.pet.name}已背上小书包踏上去${otherCity}的旅途，等${otherName}拆礼物啦！`, 3000);
        });
      };
      renderBody();
      this.host.openModal("wn-simple-modal");
    }

    async receivePetVisit(petId) {
      const res = await this.host.apiFetch(`/pets/${encodeURIComponent(petId)}/visit/receive`, { method: "POST" });
      if (!res.ok) {
        this.host.showToast(res.data?.error || "签收失败");
        return;
      }
      const st = this.host.getState();
      const idx = (st.pets || []).findIndex((p) => p.id === petId);
      if (idx !== -1) st.pets[idx] = res.data.pet;
      if (res.data.home) st.home = res.data.home;
      if (res.data.petLogs) st.petLogs = res.data.petLogs;
      CD.CottageAudio.playFoley("chime");
      this.render();
      this.spawnBurst(petId, "🎁");
      this.showPetBubble(petId, `把「${res.data.postcard.gift}」平安送到啦！`, 4200);
      this.host.showToast(`✦ 收到来自${res.data.postcard.fromCity}的「${res.data.postcard.gift}」与旅行明信片！暖意 +25`, 3200);
    }

    /* ==================== MODAL 3: GOODNIGHT LAMP & CLOUD FOCUS ==================== */
    openLampModal() {
      const st = this.host.getState();
      const home = st.home;
      const gn = home?.goodnight || {};
      const myRole = st.viewer?.role || "him";
      const myFocus = home?.focus?.[myRole] || {};
      const gnByName = gn.by === "him" ? st.profile?.him?.name || "振国" : st.profile?.her?.name || "娜娜";

      document.getElementById("wn-simple-title").textContent = "晚安留灯 & 台灯云自习";
      const body = document.getElementById("wn-simple-body");
      body.innerHTML = `
        <div class="wn-form-stack">
          <div class="wn-security-card" style="margin-top:0;">
            <div class="wn-sec-head">
              <strong>🌙 为彼此留一盏晚安小夜灯</strong>
              <small>${gn.active ? `${esc(gnByName)}已留灯：“${esc(gn.note)}”` : "点亮后小屋渐入温柔夜光，猫狗双双钻进暖窝安心入睡"}</small>
            </div>
            <input id="wn-gn-note" type="text" maxlength="100" value="${esc(gn.note || "")}" placeholder="写一句晚安悄悄话（如：太原降温啦，盖好被子早点睡）">
            <div style="display:flex;gap:0.5rem;">
              <button type="button" class="wn-btn-primary wn-btn-sm" id="wn-gn-on-btn">${gn.active ? "更新晚安留灯 ✦" : "点亮晚安小夜灯 ✦"}</button>
              ${gn.active ? `<button type="button" class="wn-ghost-btn" id="wn-gn-off-btn">早安 · 熄灭夜灯</button>` : ""}
            </div>
          </div>

          <div class="wn-pet-panel-card">
            <div class="wn-sec-head">
              <strong>📖 台灯云自习 / 专注陪伴</strong>
              <small>点亮后另一半打开小屋就能看见你在认真忙事情，小猫会安静趴在手边陪你</small>
            </div>
            <div class="wn-field-row-2">
              <input id="wn-focus-label" type="text" maxlength="40" value="${esc(myFocus.label || (myRole === "him" ? "在书房推进科研" : "安静专注手头的事"))}" placeholder="正在专注什么？">
              <select id="wn-focus-min">
                <option value="25">25 分钟番茄钟</option>
                <option value="45" selected>45 分钟深度陪伴</option>
                <option value="90">90 分钟深潜模式</option>
              </select>
            </div>
            <div style="display:flex;gap:0.5rem;">
              <button type="button" class="wn-btn-primary wn-btn-sm" id="wn-focus-start-btn">${myFocus.active ? "更新陪伴状态" : "开启台灯陪伴 ✦"}</button>
              ${myFocus.active ? `<button type="button" class="wn-ghost-btn" id="wn-focus-stop-btn">结束本次专注</button>` : ""}
            </div>
          </div>
        </div>
      `;

      body.querySelector("#wn-gn-on-btn")?.addEventListener("click", async () => {
        const note = body.querySelector("#wn-gn-note").value.trim();
        const res = await this.host.apiFetch("/home/goodnight", { method: "POST", body: JSON.stringify({ active: true, note }) });
        if (res.ok && res.data?.home) {
          st.home = res.data.home;
          if (res.data.petLogs) st.petLogs = res.data.petLogs;
          CD.CottageAudio.playFoley("lamp");
          this.host.closeModal("wn-simple-modal");
          this.render();
          this.host.showToast("🌙 已为彼此留下一盏温柔晚安灯，糯米和豆包也回暖窝睡啦", 2800);
        }
      });
      body.querySelector("#wn-gn-off-btn")?.addEventListener("click", async () => {
        const res = await this.host.apiFetch("/home/goodnight", { method: "POST", body: JSON.stringify({ active: false }) });
        if (res.ok && res.data?.home) {
          st.home = res.data.home;
          CD.CottageAudio.playFoley("lamp");
          this.host.closeModal("wn-simple-modal");
          this.render();
          this.host.showToast("☀ 早安！小屋重新洒进阳光啦");
        }
      });
      body.querySelector("#wn-focus-start-btn")?.addEventListener("click", async () => {
        const label = body.querySelector("#wn-focus-label").value.trim();
        const minutes = Number(body.querySelector("#wn-focus-min").value) || 45;
        const res = await this.host.apiFetch("/home/focus", { method: "POST", body: JSON.stringify({ active: true, label, minutes }) });
        if (res.ok && res.data?.home) {
          st.home = res.data.home;
          if (res.data.petLogs) st.petLogs = res.data.petLogs;
          CD.CottageAudio.playFoley("lamp");
          this.host.closeModal("wn-simple-modal");
          this.render();
          this.host.showToast(`📖 已点亮台灯陪伴（${minutes} 分钟），糯米正安静陪着你 ✦`);
        }
      });
      body.querySelector("#wn-focus-stop-btn")?.addEventListener("click", async () => {
        const res = await this.host.apiFetch("/home/focus", { method: "POST", body: JSON.stringify({ active: false }) });
        if (res.ok && res.data?.home) {
          st.home = res.data.home;
          this.host.closeModal("wn-simple-modal");
          this.render();
          this.host.showToast("✦ 辛苦啦，起来喝口水摸摸糯米和豆包吧");
        }
      });
      this.host.openModal("wn-simple-modal");
    }

    /* ==================== MODAL 4: VINYL TURNTABLE SOUNDSCAPE ==================== */
    openVinylModal() {
      const st = this.host.getState();
      const vinyl = st.home?.vinyl || { sound: "fireplace", trackTitle: "坂本龙一 · Aqua" };
      const modes = [
        { id: "fireplace", label: "🔥 壁炉柴火噼啪" },
        { id: "rain", label: "🌧 江南窗外细雨" },
        { id: "vinyl", label: "♫ 复古黑胶暖弦" },
        { id: "purr", label: "🐱 小猫呼噜白噪" },
        { id: "off", label: "🔇 关闭声景" }
      ];
      document.getElementById("wn-simple-title").textContent = "角落黑胶留声机 · 治愈声景";
      const body = document.getElementById("wn-simple-body");
      body.innerHTML = `
        <div class="wn-form-stack">
          <div class="wn-ctrl-row">
            <span>选择小屋白噪音（浏览器本地即时合成，轻柔零流量）</span>
            <div class="wn-pill-choices">
              ${modes
                .map(
                  (m) => `<button type="button" class="${(this.vinylPlaying ? CD.CottageAudio.activeMode : "off") === m.id ? "is-active" : ""}" data-snd-pick="${m.id}">${m.label}</button>`
                )
                .join("")}
            </div>
          </div>
          <label class="wn-field">
            <span>贴在黑胶封套上的「此刻想分享给你的歌」</span>
            <input id="wn-vinyl-track" type="text" maxlength="60" value="${esc(vinyl.trackTitle || "")}" placeholder="如：坂本龙一 - Aqua / 周杰伦 - 晴天">
          </label>
          <button type="button" class="wn-btn-primary wn-btn-full" id="wn-vinyl-save-btn">保存共享唱片封套 ✦</button>
        </div>
      `;

      body.querySelectorAll("[data-snd-pick]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const mode = btn.dataset.sndPick;
          const active = CD.CottageAudio.start(mode);
          this.vinylPlaying = active !== "off";
          body.querySelectorAll("[data-snd-pick]").forEach((x) => x.classList.toggle("is-active", x === btn));
          this.render();
          await this.host.apiFetch("/home/vinyl", { method: "PUT", body: JSON.stringify({ sound: mode }) });
          this.host.showToast(this.vinylPlaying ? `♫ 已开启小屋声景：${btn.textContent}` : "🔇 已静音小屋声景");
        });
      });

      body.querySelector("#wn-vinyl-save-btn")?.addEventListener("click", async () => {
        const trackTitle = body.querySelector("#wn-vinyl-track").value.trim();
        const res = await this.host.apiFetch("/home/vinyl", {
          method: "PUT",
          body: JSON.stringify({ trackTitle, sound: CD.CottageAudio.activeMode || vinyl.sound })
        });
        if (res.ok && res.data?.home) {
          st.home = res.data.home;
          this.host.closeModal("wn-simple-modal");
          this.render();
          this.host.showToast(`♫ 唱片封套已更新为「${trackTitle}」`);
        }
      });
      this.host.openModal("wn-simple-modal");
    }

    /* ==================== MODAL 5: BRASS FORTUNE CANISTER ==================== */
    openFortuneModal() {
      const renderBody = () => {
        const st = this.host.getState();
        const fortune = st.home?.fortune || { customSlips: [], lastDrawn: null };
        document.getElementById("wn-simple-title").textContent = "茶几黄铜幸运签筒 · 今日约会灵感";
        const body = document.getElementById("wn-simple-body");
        body.innerHTML = `
          <div class="wn-form-stack">
            <div class="wn-fortune-card" id="wn-fortune-display">
              ${fortune.lastDrawn ? `“${esc(fortune.lastDrawn.text)}”` : "轻摇茶几上的黄铜签筒，抽一支属于今天的小确幸 ✦"}
            </div>
            <button type="button" class="wn-btn-primary wn-btn-full" id="wn-fortune-draw-btn">🎋 摇一摇 · 抽一支幸运签</button>
            <form id="wn-fortune-add-form" class="wn-prompt-form" style="margin-top:0.2rem;">
              <input id="wn-fortune-new-in" type="text" maxlength="80" placeholder="往签筒里塞一个你们专属的约会小点子…">
              <button type="submit" class="wn-ghost-btn">放进签筒</button>
            </form>
          </div>
        `;
        body.querySelector("#wn-fortune-draw-btn")?.addEventListener("click", async () => {
          CD.CottageAudio.playFoley("shake");
          const res = await this.host.apiFetch("/home/fortune/draw", { method: "POST" });
          if (res.ok && res.data?.home) {
            st.home = res.data.home;
            renderBody();
            this.host.showToast("🎋 抽中一支今日幸运签 ✦");
          }
        });
        body.querySelector("#wn-fortune-add-form")?.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          const text = body.querySelector("#wn-fortune-new-in").value.trim();
          if (!text) return;
          const res = await this.host.apiFetch("/home/fortune/add", { method: "POST", body: JSON.stringify({ text }) });
          if (res.ok && res.data?.home) {
            st.home = res.data.home;
            body.querySelector("#wn-fortune-new-in").value = "";
            this.host.showToast("✦ 已把你们的专属点子悄悄塞进签筒！");
          }
        });
      };
      renderBody();
      this.host.openModal("wn-simple-modal");
    }

    /* ==================== MODAL 6: COTTAGE DIARY & SOUVENIRS ==================== */
    openDiaryModal() {
      const st = this.host.getState();
      const logs = st.petLogs || [];
      const souvenirs = st.souvenirs || [];
      document.getElementById("wn-simple-title").textContent = "温馨小屋手账 & 城市纪念架";
      const body = document.getElementById("wn-simple-body");
      body.innerHTML = `
        <div class="wn-form-stack">
          <div>
            <span class="wn-kicker">MANTEL SOUVENIRS · 相聚解锁的城市纪念摆件（${souvenirs.length}）</span>
            <div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-top:0.5rem;">
              ${
                souvenirs.length
                  ? souvenirs.map((s) => `<span class="wn-city-pill" title="${esc(s.desc)}">✦ ${esc(s.city)} · ${esc(s.name)}</span>`).join("")
                  : `<span style="font-size:0.8rem;color:var(--muted);">完成一次相聚记录后，壁炉架会自动添置对应城市的专属纪念摆件 ✦</span>`
              }
            </div>
          </div>
          <div>
            <span class="wn-kicker">COZY LOGS · 小屋暖心日常动态</span>
            <div class="wn-log-feed" style="margin-top:0.5rem;">
              ${logs
                .map(
                  (l) => `
                <div class="wn-log-item">
                  <span>${esc(l.message)}</span>
                  <small>${esc((l.createdAt || "").slice(5, 16).replace("T", " "))}</small>
                </div>`
                )
                .join("")}
            </div>
          </div>
        </div>
      `;
      this.host.openModal("wn-simple-modal");
    }
  }

  window.WithNanaCottageController = LivingCottageController;
})();
