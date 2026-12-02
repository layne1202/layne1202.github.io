/* ============================================================================
   SANCTUARY BIRDS v2 — 书房生态观鸟系统 · 栖息互动 · 撒米招鸟 · 飞羽图鉴
   - 8 ecologically matched watercolor species (燕/绣眼/白鸠/金翅/蓝鸲/翠鸟/戴胜/雪鸮)
   - Authentic 8-state avian FSM: flyby / entering / cruising / landing / perched /
     pecking / hopping / exiting_window / escape_bottom_left
   - Real DOM physical perches: walnut windowsill, brass desk lamp, writing card edge,
     and beside the celadon teacup
   - Interactive cursor curiosity, direct click greeting + poetic feather letter,
     windowsill millet feeding (boosts rare species), collectible watercolor feathers,
     and persistent 《书房观鸟志》 field journal
   ============================================================================ */
(function () {
  "use strict";

  const JOURNAL_STORAGE_KEY = "study-bird-journal-v1";
  const REDUCED_MOTION = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || false;

  /* -------------------- 1. EIGHT WATERCOLOR ECOLOGICAL SPECIES -------------------- */
  const SPECIES_CATALOG = [
    {
      id: "swallow",
      name: "江南春燕",
      latin: "Hirundo rustica",
      rarity: "common",
      rarityLabel: "常客",
      back: "#2B3C56",
      backDark: "#192436",
      belly: "#F6EFE2",
      throat: "#B8573B",
      wing: "#24344B",
      wingFar: "#182334",
      wingBar: null,
      beak: "#3B3430",
      featherColor: "#2B3C56",
      featherAccent: "#C26A4A",
      forkedTail: true,
      wingSpan: 1.18,
      sizeMul: 1.04,
      clue: "春夏晴昼推窗，常自江南、校园与西湖畔掠影而入。",
      fieldNote: "身姿轻捷，双尾如剪。喜衔春风入室盘旋，栖于案边静观落墨。",
      whispers: [
        "「檐外微风起，捎来远树青意」",
        "「穿帘掠影过，案上墨香初暖」",
        "「春风不待人，落笔且趁清昼」"
      ],
      scenes: ["campus_jiangwan", "courtyard_hills", "westlake_leifeng", "guilin_lijiang"],
      seasons: ["spring", "summer"],
      weathers: ["clear", "cloudy"],
      phases: ["morning", "afternoon", "dusk"]
    },
    {
      id: "whiteeye",
      name: "青雀绣眼",
      latin: "Zosterops japonicus",
      rarity: "common",
      rarityLabel: "常客",
      back: "#6C904E",
      backDark: "#4B6934",
      belly: "#F4F0E0",
      throat: "#E9DC88",
      wing: "#5B7D41",
      wingFar: "#425C2E",
      wingBar: "#D8E2B4",
      beak: "#4E4337",
      featherColor: "#7A9E5A",
      featherAccent: "#E9DC88",
      eyeRing: true,
      wingSpan: 0.96,
      sizeMul: 0.95,
      clue: "晴雾晨午推窗，常于京都五重塔、江南庭院与校园树影间翩然造访。",
      fieldNote: "青绿如宋瓷春釉，眼周描一圈素白细环。性喜清鸣，最爱停驻茶盏之畔。",
      whispers: [
        "「枝头露未晞，青羽映茶烟」",
        "「一声清脆鸣，涤尽眉间倦意」",
        "「慢品手中茶，闲看云影移」"
      ],
      scenes: ["campus_jiangwan", "kyoto_pagoda", "courtyard_hills", "westlake_leifeng"],
      seasons: ["spring", "summer", "autumn"],
      weathers: ["clear", "cloudy"],
      phases: ["morning", "afternoon"]
    },
    {
      id: "dove",
      name: "素羽白鸠",
      latin: "Columba livia alba",
      rarity: "common",
      rarityLabel: "常客",
      back: "#F5F0E6",
      backDark: "#D4CDC0",
      belly: "#FDFBF7",
      throat: "#ECE5D9",
      wing: "#EBE5DA",
      wingFar: "#C8C1B4",
      wingBar: "#B4BFC9",
      beak: "#C68D6A",
      featherColor: "#F2EDE3",
      featherAccent: "#B6C2CC",
      wingSpan: 1.14,
      sizeMul: 1.1,
      clue: "四季晴雨皆可能自塞纳河、圣托里尼、海岸灯塔或窗外长空飞来。",
      fieldNote: "通体如宣纸素雪，翼梢微染淡银灰。飞姿从容不迫，雨天偶入书房避雨小憩。",
      whispers: [
        "「素羽衔安宁，伴君一室从容」",
        "「细雨湿檐角，且借暖灯片刻」",
        "「万事缓缓来，心定自有清风」"
      ],
      scenes: ["paris_seine", "santorini_aegean", "ocean_lighthouse", "campus_jiangwan"],
      seasons: ["spring", "summer", "autumn", "winter"],
      weathers: ["clear", "cloudy", "rain"],
      phases: ["morning", "afternoon", "dusk", "night"]
    },
    {
      id: "finch",
      name: "金翅小雀",
      latin: "Chloris sinica",
      rarity: "uncommon",
      rarityLabel: "雅客",
      back: "#AA7949",
      backDark: "#7C542F",
      belly: "#F2E7D5",
      throat: "#CF9F68",
      wing: "#3C3631",
      wingFar: "#2B2724",
      wingBar: "#E7BA4E",
      beak: "#B58A5C",
      featherColor: "#3D3732",
      featherAccent: "#E7BA4E",
      wingSpan: 1.0,
      sizeMul: 0.98,
      clue: "秋暮晴日，或在窗台撒一撮谷米，常引阿尔卑斯与山林金翅来啄。",
      fieldNote: "墨褐飞羽间闪耀一抹灿金翼斑，活泼喜食窗台谷米，振翅时如洒落碎金。",
      whispers: [
        "「金羽掠秋光，谷香满胡桃窗台」",
        "「今日微光好，不妨多记两行」",
        "「远山已染霜，室内灯火正温」"
      ],
      scenes: ["swiss_alps", "guilin_lijiang", "dunhuang_desert", "fuji_kawaguchi", "courtyard_hills"],
      seasons: ["autumn", "spring", "winter"],
      weathers: ["clear", "cloudy"],
      phases: ["morning", "afternoon", "dusk"]
    },
    {
      id: "bluebird",
      name: "林间蓝鸲",
      latin: "Tarsiger cyanurus",
      rarity: "uncommon",
      rarityLabel: "雅客",
      back: "#497A9E",
      backDark: "#315774",
      belly: "#F3ECE2",
      throat: "#D5885B",
      wing: "#396484",
      wingFar: "#274760",
      wingBar: "#8FB9D6",
      beak: "#3C3734",
      featherColor: "#497A9E",
      featherAccent: "#D5885B",
      wingSpan: 1.04,
      sizeMul: 1.02,
      clue: "秋冬微寒或雪映河口湖富士山、阿尔卑斯与挪威峡湾时推窗偶遇。",
      fieldNote: "背覆远山钴蓝，胸染炉火橘暖。冬雪天最爱栖于复古台灯旁听风小憩。",
      whispers: [
        "「山雪初霁时，携来一抹远空蓝」",
        "「寒窗外松声，炉暖笔耕迟」",
        "「念念不忘处，终有青鸟相逢」"
      ],
      scenes: ["swiss_alps", "norway_aurora", "fuji_kawaguchi", "kyoto_pagoda"],
      seasons: ["autumn", "winter"],
      weathers: ["clear", "snow", "cloudy"],
      phases: ["morning", "afternoon", "dusk", "night"]
    },
    {
      id: "kingfisher",
      name: "碧羽翠鸟",
      latin: "Alcedo atthis",
      rarity: "rare",
      rarityLabel: "稀客",
      back: "#1E8FA8",
      backDark: "#10596E",
      belly: "#E68A45",
      throat: "#FAF2E3",
      wing: "#197A94",
      wingFar: "#105468",
      wingBar: "#6CE0EE",
      beak: "#2D2A29",
      featherColor: "#1F96B0",
      featherAccent: "#E68A45",
      longBeak: true,
      wingSpan: 0.96,
      sizeMul: 1.0,
      clue: "临水名胜（漓江、西湖、海岸灯塔、江南庭院）晴日或雨后初霁，撒米可增缘遇。",
      fieldNote: "背如点翠琉璃，腹若晚霞琥珀，长喙利落。偶离水岸掠窗而入，转瞬生辉。",
      whispers: [
        "「漓江水色碧，点翠入轩窗」",
        "「骤雨初歇处，碧影破烟波」",
        "「灵光如翠影，恰落一念之间」"
      ],
      scenes: ["guilin_lijiang", "westlake_leifeng", "ocean_lighthouse", "courtyard_hills"],
      seasons: ["spring", "summer", "autumn"],
      weathers: ["clear", "rain"],
      phases: ["morning", "afternoon", "dusk"]
    },
    {
      id: "hoopoe",
      name: "沙原戴胜",
      latin: "Upupa epops",
      rarity: "rare",
      rarityLabel: "稀客",
      back: "#D18D54",
      backDark: "#9A6133",
      belly: "#F2E2CC",
      throat: "#D99862",
      wing: "#262321",
      wingFar: "#1B1817",
      wingBar: "#F6EFE4",
      beak: "#3B312B",
      featherColor: "#D18D54",
      featherAccent: "#262321",
      crest: true,
      longBeak: true,
      stripedWing: true,
      wingSpan: 1.12,
      sizeMul: 1.08,
      clue: "敦煌月牙泉或爱琴海晴暮推窗，或在窗台撒米静候远方奇客。",
      fieldNote: "头戴黑白羽冠如折扇开合，双翅缀宣纸墨条斑纹，为古丝路与沙原间最具诗意的行者。",
      whispers: [
        "「鸣沙驼铃远，羽冠携暮云来」",
        "「大漠孤烟处，尚有泉月相照」",
        "「行万里风沙，暂歇书案一隅」"
      ],
      scenes: ["dunhuang_desert", "santorini_aegean", "paris_seine"],
      seasons: ["spring", "summer", "autumn"],
      weathers: ["clear", "cloudy"],
      phases: ["afternoon", "dusk", "morning"]
    },
    {
      id: "snowy_owl",
      name: "雪林白鸮",
      latin: "Bubo scandiacus",
      rarity: "rare",
      rarityLabel: "稀客",
      back: "#F2EFE9",
      backDark: "#C8C2B8",
      belly: "#FCFBF8",
      throat: "#F5F2EC",
      wing: "#EAE5DC",
      wingFar: "#C4BEB4",
      wingBar: "#6D655E",
      beak: "#3A3634",
      featherColor: "#F5F2EC",
      featherAccent: "#6E655D",
      owlStyle: true,
      wingSpan: 1.24,
      sizeMul: 1.14,
      clue: "深夜台灯亮起后推窗，或雪映挪威极光峡湾、阿尔卑斯时悄然降临。",
      fieldNote: "羽衣如初雪缀细墨斑，双眸金珀清澈。夜半无声滑翔入室，静守案头读书人。",
      whispers: [
        "「夜深星斗静，无声伴君读完此卷」",
        "「极光映松雪，一灯如豆亦温暖」",
        "「万籁俱寂时，思绪最澄明」"
      ],
      scenes: ["norway_aurora", "swiss_alps", "fuji_kawaguchi", "campus_jiangwan"],
      seasons: ["winter", "autumn", "spring", "summer"],
      weathers: ["clear", "snow", "cloudy"],
      phases: ["night", "dusk"]
    }
  ];

  const SPECIES_MAP = Object.fromEntries(SPECIES_CATALOG.map((s) => [s.id, s]));

  /* -------------------- 2. PERSISTENT BIRDING FIELD JOURNAL -------------------- */
  function loadJournal() {
    try {
      const raw = JSON.parse(localStorage.getItem(JOURNAL_STORAGE_KEY) || "null");
      if (raw && typeof raw === "object" && raw.species && typeof raw.species === "object") {
        return {
          totalVisits: Number(raw.totalVisits) || 0,
          totalFeathers: Number(raw.totalFeathers) || 0,
          totalFed: Number(raw.totalFed) || 0,
          unseenDiscovery: Boolean(raw.unseenDiscovery),
          species: raw.species
        };
      }
    } catch {}
    return { totalVisits: 0, totalFeathers: 0, totalFed: 0, unseenDiscovery: false, species: {} };
  }

  function saveJournal(j) {
    try {
      localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(j));
    } catch {}
  }

  /* -------------------- 3. WATERCOLOR ART RENDERER (FLYING + PERCHED + PORTRAIT) -------------------- */
  function drawWingShape(ctx, sp, lift, tipLag, isFar, isDark) {
    const span = 21 * sp.wingSpan;
    const baseLift = lift * 15.8;
    const tipY = baseLift + tipLag * 5.8 - 2.4;
    const midY = baseLift * 0.62 - 3.6;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(4.2, -1.5);
    ctx.bezierCurveTo(-span * 0.14, midY - 3.6, -span * 0.56, tipY - 3.2, -span * 0.96, tipY);
    ctx.quadraticCurveTo(-span * 0.72, tipY + 4.4, -span * 0.58, midY + 4.9);
    ctx.quadraticCurveTo(-span * 0.34, midY + 6.5, -span * 0.18, 2.2);
    ctx.quadraticCurveTo(0.8, 3.4, 4.2, -1.5);
    ctx.closePath();

    const wg = ctx.createLinearGradient(4, -2, -span * 0.9, tipY);
    if (isFar) {
      wg.addColorStop(0, sp.wingFar);
      wg.addColorStop(1, sp.backDark);
      ctx.globalAlpha = 0.84;
    } else {
      wg.addColorStop(0, sp.back);
      wg.addColorStop(0.55, sp.wing);
      wg.addColorStop(1, sp.backDark);
      ctx.globalAlpha = 0.97;
    }
    ctx.fillStyle = wg;
    ctx.fill();

    // Signature zebra stripes for Hoopoe (沙原戴胜)
    if (!isFar && sp.stripedWing) {
      ctx.strokeStyle = "#F7F1E6";
      ctx.lineWidth = 2.0;
      ctx.lineCap = "round";
      ctx.globalAlpha = 0.9;
      for (const frac of [0.28, 0.5, 0.72]) {
        ctx.beginPath();
        ctx.moveTo(-span * frac + 2, midY * frac + 0.5);
        ctx.lineTo(-span * frac - 1.5, midY * frac + 4.4);
        ctx.stroke();
      }
    } else if (!isFar && sp.owlStyle) {
      // Delicate dark snowy-owl flecks across white wings
      ctx.fillStyle = "rgba(86, 78, 70, 0.55)";
      for (const [fx, fy] of [
        [-span * 0.26, midY * 0.4 + 1.2],
        [-span * 0.48, tipY * 0.55 + 1.6],
        [-span * 0.68, tipY * 0.75 + 1.2]
      ]) {
        ctx.beginPath();
        ctx.ellipse(fx, fy, 1.9, 0.85, -0.25, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (!isFar && sp.wingBar) {
      ctx.beginPath();
      ctx.moveTo(1.2, -0.4);
      ctx.quadraticCurveTo(-span * 0.34, midY + 1.2, -span * 0.54, midY + 2.5);
      ctx.strokeStyle = sp.wingBar;
      ctx.lineWidth = 2.1;
      ctx.lineCap = "round";
      ctx.globalAlpha = 0.88;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(3.8, -1.6);
    ctx.bezierCurveTo(-span * 0.14, midY - 3.4, -span * 0.56, tipY - 3.0, -span * 0.92, tipY);
    ctx.strokeStyle = isDark ? "rgba(226, 240, 255, 0.42)" : "rgba(255, 250, 238, 0.46)";
    ctx.lineWidth = 0.85;
    ctx.stroke();
    ctx.restore();
  }

  function drawHoopoeCrest(ctx, fanOpen = 0.75) {
    ctx.save();
    ctx.translate(6.8, -5.2);
    const plumes = 5;
    for (let i = 0; i < plumes; i++) {
      const ang = -0.25 - i * (0.22 + fanOpen * 0.14);
      const len = 7.4 - Math.abs(i - 2) * 0.9;
      ctx.save();
      ctx.rotate(ang);
      ctx.strokeStyle = "#D49056";
      ctx.lineWidth = 1.65;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -len);
      ctx.stroke();
      // Signature black & ivory tip
      ctx.fillStyle = "#221E1C";
      ctx.beginPath();
      ctx.arc(0, -len, 1.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawBirdHeadAndBeak(ctx, sp, blinkClosed, isOwl) {
    // Beak
    ctx.fillStyle = sp.beak;
    ctx.beginPath();
    if (sp.longBeak) {
      // Kingfisher / Hoopoe slender long poetic beak
      ctx.moveTo(10.6, -2.0);
      ctx.quadraticCurveTo(15.2, -1.6, 19.6, -0.3);
      ctx.lineTo(10.5, 0.5);
    } else if (isOwl) {
      // Short curved owl beak
      ctx.moveTo(10.2, -1.6);
      ctx.quadraticCurveTo(13.6, -1.2, 12.6, 1.0);
      ctx.lineTo(9.8, 0.2);
    } else {
      ctx.moveTo(10.8, -2.0);
      ctx.lineTo(15.6, -0.6);
      ctx.lineTo(10.7, 0.6);
    }
    ctx.closePath();
    ctx.fill();

    // Eye (with white eye-ring for White-eye, luminous amber eye for Snowy Owl!)
    const ex = isOwl ? 8.2 : 8.6;
    const ey = isOwl ? -2.4 : -1.9;
    if (blinkClosed) {
      ctx.strokeStyle = "#2A2420";
      ctx.lineWidth = 1.05;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(ex, ey + 0.3, 1.35, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      return;
    }
    if (sp.eyeRing) {
      ctx.fillStyle = "#FCFBF6";
      ctx.beginPath();
      ctx.arc(ex, ey, 1.85, 0, Math.PI * 2);
      ctx.fill();
    }
    if (isOwl) {
      ctx.fillStyle = "#F3B63D";
      ctx.beginPath();
      ctx.arc(ex, ey, 2.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#181412";
      ctx.beginPath();
      ctx.arc(ex, ey, 1.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
      ctx.beginPath();
      ctx.arc(ex + 0.45, ey - 0.45, 0.42, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#161412";
      ctx.beginPath();
      ctx.arc(ex, ey, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
      ctx.beginPath();
      ctx.arc(ex + 0.35, ey - 0.35, 0.38, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFlyingBird(ctx, b, isDark, isInsideRoom) {
    const sp = b.species;
    const sc = b.scale * sp.sizeMul * 1.36;

    let flapAmp;
    let wingOffset;
    if (b.phase === "landing") {
      // Dramatic braking flare: wings swept upward and wide as bird slows to alight
      flapAmp = 0.65;
      wingOffset = -0.58;
    } else if (b.urgentFlap) {
      flapAmp = 1.18;
      wingOffset = -0.06;
    } else {
      const cycle = (Math.sin(b.glideClock * 1.65) + 1) * 0.5;
      flapAmp = 0.24 + 0.76 * Math.pow(cycle, 0.65);
      wingOffset = (1 - flapAmp) * -0.44;
    }
    const lift = Math.sin(b.flapPhase) * flapAmp + wingOffset;
    const tipLag = Math.sin(b.flapPhase - 0.55) * flapAmp;

    const facingLeft = b.vx < 0;
    const horizSpeed = Math.max(26, Math.abs(b.vx));
    let pitch = Math.max(-0.56, Math.min(0.56, Math.atan2(b.vy, horizSpeed)));
    if (b.phase === "landing") pitch = -0.26; // Body pitches gently upright when flaring to perch!

    // 1. Soft Aerial Cast Shadow over the Study room
    if (isInsideRoom && sc > 0.5) {
      ctx.save();
      ctx.translate(b.x + 15 * sc, b.y + 25 * sc);
      if (facingLeft) ctx.scale(-1, 1);
      ctx.rotate(pitch * 0.6);
      ctx.scale(sc * 0.9, sc * 0.4);
      const sg = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
      sg.addColorStop(0, isDark ? "rgba(0, 0, 0, 0.30)" : "rgba(48, 34, 20, 0.15)");
      sg.addColorStop(1, "rgba(48, 34, 20, 0)");
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(-2, 0, 22 + Math.abs(lift) * 4, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Articulated Watercolor Bird
    ctx.save();
    ctx.translate(b.x, b.y);
    if (facingLeft) ctx.scale(-1, 1);
    ctx.rotate(pitch);
    ctx.scale(sc, sc);

    // Far wing
    ctx.save();
    ctx.translate(1.5, -1.2);
    drawWingShape(ctx, sp, lift * 0.88 - 0.12, tipLag * 0.82, true, isDark);
    ctx.restore();

    // Extended dainty landing feet during braking flare
    if (b.phase === "landing") {
      ctx.strokeStyle = "#5B4A3C";
      ctx.lineWidth = 1.0;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(1.2, 4.2);
      ctx.lineTo(3.4, 9.2);
      ctx.moveTo(-1.2, 4.4);
      ctx.lineTo(0.8, 9.4);
      ctx.stroke();
    }

    // Tail
    ctx.save();
    ctx.fillStyle = sp.backDark;
    if (sp.forkedTail) {
      ctx.beginPath();
      ctx.moveTo(-7.5, -0.5);
      ctx.quadraticCurveTo(-15.5, -2.8, -22.8, -5.2);
      ctx.quadraticCurveTo(-15.5, -0.4, -12.5, 0.6);
      ctx.quadraticCurveTo(-15.8, 2.2, -21.8, 5.4);
      ctx.quadraticCurveTo(-14.5, 2.6, -7.2, 2.0);
      ctx.closePath();
      ctx.fill();
    } else {
      const fanSpread = b.phase === "landing" ? 1.42 : 1.0;
      ctx.beginPath();
      ctx.moveTo(-7.2, -1.0);
      ctx.lineTo(-18.4, -3.8 * fanSpread);
      ctx.quadraticCurveTo(-19.8, 0.5, -17.8, 4.0 * fanSpread);
      ctx.lineTo(-6.8, 2.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Body
    const bodyGrad = ctx.createLinearGradient(0, -6.5, 0, 6.2);
    bodyGrad.addColorStop(0, sp.back);
    bodyGrad.addColorStop(0.54, sp.back);
    bodyGrad.addColorStop(0.68, sp.belly);
    bodyGrad.addColorStop(1, sp.belly);
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    if (sp.owlStyle) {
      // Plump rounded snowy owl silhouette
      ctx.moveTo(11.4, -1.8);
      ctx.bezierCurveTo(10.6, -7.2, 3.2, -7.0, -2.2, -4.4);
      ctx.bezierCurveTo(-6.8, -2.4, -9.6, -0.8, -10.2, 1.2);
      ctx.bezierCurveTo(-7.2, 5.8, -0.6, 6.6, 5.4, 5.2);
      ctx.bezierCurveTo(9.4, 4.0, 11.6, 1.4, 11.4, -1.8);
    } else {
      ctx.moveTo(11.6, -1.4);
      ctx.bezierCurveTo(9.8, -5.8, 3.4, -5.8, -1.6, -3.6);
      ctx.bezierCurveTo(-5.8, -2.0, -8.8, -1.2, -9.8, 0.5);
      ctx.bezierCurveTo(-7.2, 4.4, -1.4, 5.6, 4.4, 4.4);
      ctx.bezierCurveTo(8.4, 3.5, 11.2, 1.4, 11.6, -1.4);
    }
    ctx.closePath();
    ctx.fill();

    if (sp.throat) {
      ctx.save();
      ctx.fillStyle = sp.throat;
      ctx.globalAlpha = 0.84;
      ctx.beginPath();
      ctx.ellipse(6.8, 1.4, 4.6, 2.6, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (sp.crest) drawHoopoeCrest(ctx, b.phase === "landing" ? 1.0 : 0.45);

    ctx.strokeStyle = isDark ? "rgba(226, 240, 255, 0.44)" : "rgba(255, 252, 244, 0.36)";
    ctx.lineWidth = 0.78;
    ctx.beginPath();
    ctx.moveTo(10.8, -2.0);
    ctx.bezierCurveTo(8.5, -5.4, 2.4, -5.4, -3.2, -3.0);
    ctx.stroke();

    drawBirdHeadAndBeak(ctx, sp, false, sp.owlStyle);

    // Near wing
    ctx.save();
    ctx.translate(0.4, -0.4);
    drawWingShape(ctx, sp, lift, tipLag, false, isDark);
    ctx.restore();

    ctx.restore();
  }

  // Expressive Standing/Perched Watercolor Songbird (With Folded Wing, Dainty Claws, Head Tilt, Pecking & Rain-Shake!)
  function drawPerchedBird(ctx, b, isDark, nowSec) {
    const sp = b.species;
    const sc = b.scale * sp.sizeMul * 1.44;
    const breathe = Math.sin(nowSec * 3.1 + b.id) * 0.45;
    const shakeX = b.shakeTimer > 0 ? Math.sin(nowSec * 52) * 2.2 : 0;
    const happyLift = b.happyTimer > 0 ? Math.abs(Math.sin(b.happyTimer * 18)) * 5.2 : 0;
    const peckPitch = b.peckPitch || 0;
    const headTilt = (b.headTilt || 0) + peckPitch;
    const tailBob = Math.sin(nowSec * 2.2 + b.id * 1.7) * 0.06 + (b.happyTimer > 0 ? Math.sin(nowSec * 24) * 0.14 : 0);
    const blinkClosed = b.blinkTimer > 0;

    // Soft grounded contact shadow right beneath perched feet
    ctx.save();
    const shGrad = ctx.createRadialGradient(b.x, b.y + 1, 1, b.x, b.y + 1, 13 * sc);
    shGrad.addColorStop(0, isDark ? "rgba(0, 0, 0, 0.46)" : "rgba(42, 28, 16, 0.24)");
    shGrad.addColorStop(1, "rgba(42, 28, 16, 0)");
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 1, 12.5 * sc, 3.2 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(b.x + shakeX, b.y - happyLift);
    if (b.facingLeft) ctx.scale(-1, 1);
    ctx.scale(sc, sc);

    // Dainty perched legs & toes gripping the perch surface (y = 0 is the exact perch line!)
    ctx.strokeStyle = sp.owlStyle ? "#C8BFA8" : "#5D4B3D";
    ctx.lineWidth = 1.15;
    ctx.lineCap = "round";
    ctx.beginPath();
    // Back leg
    ctx.moveTo(-1.2, -6.2);
    ctx.lineTo(-2.4, -0.8);
    ctx.lineTo(0.4, -0.3);
    // Front leg
    ctx.moveTo(2.2, -6.2);
    ctx.lineTo(1.6, -0.5);
    ctx.lineTo(4.6, -0.2);
    ctx.moveTo(1.6, -0.5);
    ctx.lineTo(-0.4, -0.2);
    ctx.stroke();

    // Pivot whole upper body gently when pecking seeds!
    ctx.translate(0, -10.2 + breathe * 0.45);
    ctx.rotate(peckPitch * 0.62);

    // Perched Tail (angles neatly downward-back)
    ctx.save();
    ctx.translate(-6.2, 2.2);
    ctx.rotate(0.42 + tailBob);
    ctx.fillStyle = sp.backDark;
    if (sp.forkedTail) {
      ctx.beginPath();
      ctx.moveTo(0, -1.2);
      ctx.lineTo(-14.2, -2.6);
      ctx.lineTo(-9.2, 0.2);
      ctx.lineTo(-13.8, 3.2);
      ctx.lineTo(0, 1.8);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(0, -1.4);
      ctx.lineTo(-12.2, -1.6);
      ctx.quadraticCurveTo(-13.2, 0.8, -11.4, 2.8);
      ctx.lineTo(0, 2.0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Plump Standing Watercolor Torso
    const torsoGrad = ctx.createLinearGradient(-4, -8, 6, 7);
    torsoGrad.addColorStop(0, sp.back);
    torsoGrad.addColorStop(0.52, sp.back);
    torsoGrad.addColorStop(0.68, sp.belly);
    torsoGrad.addColorStop(1, sp.belly);
    ctx.fillStyle = torsoGrad;
    ctx.beginPath();
    if (sp.owlStyle) {
      ctx.ellipse(0.5, -1.2, 7.6, 8.8, -0.15, 0, Math.PI * 2);
    } else {
      ctx.moveTo(5.6, -6.4);
      ctx.bezierCurveTo(1.2, -6.2, -5.2, -3.2, -7.8, 2.4);
      ctx.bezierCurveTo(-6.2, 6.2, 0.8, 7.0, 5.4, 4.4);
      ctx.bezierCurveTo(8.6, 2.4, 8.8, -2.4, 5.6, -6.4);
    }
    ctx.closePath();
    ctx.fill();

    // Soft Breast/Throat Pigment Wash
    if (sp.throat) {
      ctx.save();
      ctx.fillStyle = sp.throat;
      ctx.globalAlpha = 0.84;
      ctx.beginPath();
      ctx.ellipse(4.4, -0.8, 3.8, 4.4, 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Folded Near Wing (flutters joyfully when greeted or rain-shaking!)
    ctx.save();
    if (b.happyTimer > 0 || b.shakeTimer > 0) {
      const flut = Math.sin(nowSec * 36) * 0.52 - 0.35;
      ctx.translate(-0.5, -2.2);
      drawWingShape(ctx, sp, flut, flut * 0.6, false, isDark);
    } else {
      ctx.fillStyle = sp.wing;
      ctx.beginPath();
      ctx.moveTo(2.4, -3.6);
      ctx.bezierCurveTo(-3.4, -3.4, -8.8, 0.6, -10.8, 5.4);
      ctx.quadraticCurveTo(-5.8, 5.6, -1.2, 3.4);
      ctx.bezierCurveTo(2.2, 1.8, 3.8, -1.2, 2.4, -3.6);
      ctx.closePath();
      ctx.fill();

      if (sp.stripedWing) {
        ctx.strokeStyle = "#F6EFE4";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-2.2, -1.0);
        ctx.lineTo(-4.8, 2.6);
        ctx.moveTo(-5.4, 0.6);
        ctx.lineTo(-7.6, 3.8);
        ctx.stroke();
      } else if (sp.wingBar) {
        ctx.strokeStyle = sp.wingBar;
        ctx.lineWidth = 1.85;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(0.8, -1.4);
        ctx.quadraticCurveTo(-3.2, 0.4, -6.4, 2.6);
        ctx.stroke();
      } else if (sp.owlStyle) {
        ctx.fillStyle = "rgba(86, 78, 70, 0.5)";
        ctx.beginPath();
        ctx.ellipse(-2.5, 0.2, 1.4, 0.6, 0.2, 0, Math.PI * 2);
        ctx.ellipse(-5.2, 2.0, 1.5, 0.6, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Expressive Articulated Head (tilts curiously toward cursor or nods to peck!)
    ctx.save();
    ctx.translate(4.6, -6.4);
    ctx.rotate(headTilt * 0.48);

    ctx.fillStyle = sp.back;
    ctx.beginPath();
    ctx.arc(0, 0, sp.owlStyle ? 5.6 : 4.6, 0, Math.PI * 2);
    ctx.fill();

    // Subtle sunlit/moonlit crown rim
    ctx.strokeStyle = isDark ? "rgba(226, 240, 255, 0.44)" : "rgba(255, 252, 244, 0.42)";
    ctx.lineWidth = 0.72;
    ctx.beginPath();
    ctx.arc(0, 0, sp.owlStyle ? 5.4 : 4.4, -Math.PI * 0.92, -Math.PI * 0.1);
    ctx.stroke();

    if (sp.crest) {
      ctx.save();
      ctx.translate(-6.8, 3.6);
      drawHoopoeCrest(ctx, b.happyTimer > 0 ? 1.0 : 0.72 + Math.sin(nowSec * 1.4) * 0.14);
      ctx.restore();
    }

    // Offset head-local coordinates to reuse shared beak & eye drawer
    ctx.save();
    ctx.translate(-6.8, 1.5);
    drawBirdHeadAndBeak(ctx, sp, blinkClosed, sp.owlStyle);
    ctx.restore();

    ctx.restore(); // end head
    ctx.restore(); // end bird
  }

  // Render a crisp miniature watercolor portrait onto any Birding Journal card canvas
  function renderSpeciesPortrait(canvasEl, sp, discovered, isDark) {
    if (!canvasEl) return;
    const ctx = canvasEl.getContext("2d");
    if (!ctx) return;
    const cw = 84;
    const ch = 66;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvasEl.width = Math.round(cw * dpr);
    canvasEl.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    // Delicate circular Xuan-paper / ink-wash halo backdrop
    const bg = ctx.createRadialGradient(cw * 0.5, ch * 0.5, 4, cw * 0.5, ch * 0.5, 34);
    if (discovered) {
      bg.addColorStop(0, isDark ? "rgba(226, 200, 152, 0.14)" : "rgba(176, 146, 108, 0.14)");
      bg.addColorStop(1, "rgba(176, 146, 108, 0)");
    } else {
      bg.addColorStop(0, isDark ? "rgba(180, 190, 200, 0.07)" : "rgba(86, 76, 66, 0.08)");
      bg.addColorStop(1, "rgba(86, 76, 66, 0)");
    }
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cw * 0.5, ch * 0.5, 34, 0, Math.PI * 2);
    ctx.fill();

    // Subtle perched twig
    ctx.strokeStyle = isDark ? "rgba(188, 162, 130, 0.32)" : "rgba(124, 96, 68, 0.34)";
    ctx.lineWidth = 1.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(14, 52);
    ctx.quadraticCurveTo(42, 48, 70, 51);
    ctx.stroke();

    const mockBird = {
      id: 0,
      species: sp,
      x: 42,
      y: 49,
      scale: 1.05,
      facingLeft: false,
      shakeTimer: 0,
      happyTimer: 0,
      peckPitch: 0,
      headTilt: -0.08,
      blinkTimer: 0
    };

    if (!discovered) {
      ctx.save();
      ctx.filter = isDark ? "brightness(0.18) saturate(0) opacity(0.55)" : "brightness(0.28) saturate(0) opacity(0.32)";
      drawPerchedBird(ctx, mockBird, isDark, 1.2);
      ctx.restore();
    } else {
      drawPerchedBird(ctx, mockBird, isDark, 1.2);
    }
  }

  /* -------------------- 4. MAIN INTERACTIVE AVIAN ECOSYSTEM CONTROLLER -------------------- */
  function init(opts = {}) {
    const canvas = document.getElementById("study-bird-canvas");
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const getBridge = () => (typeof opts.getBridge === "function" ? opts.getBridge() : null);
    const getWeather = () => (typeof opts.getWeather === "function" ? opts.getWeather() : "clear");
    const isWindowOpenFn = () => (typeof opts.isWindowOpen === "function" ? opts.isWindowOpen() : false);

    const hoverPill = document.getElementById("bird-hover-pill");
    const hoverNameEl = document.getElementById("bird-hover-name");
    const hoverHintEl = document.getElementById("bird-hover-hint");
    const journalBtn = document.getElementById("bird-journal-btn");
    const journalCountEl = document.getElementById("bird-journal-count");
    const scatterBtn = document.getElementById("bird-scatter-seed-btn");
    const journalModal = document.getElementById("bird-journal-modal");
    const journalGrid = document.getElementById("bird-journal-grid");
    const journalSummary = document.getElementById("bird-journal-summary");

    let journal = loadJournal();
    let vw = window.innerWidth || 1440;
    let vh = window.innerHeight || 900;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = null;
    let lastTs = 0;
    let spawnTimer = null;
    let nextBirdId = 1;
    let isFirstVisitForOpen = true;
    let cursorX = -999;
    let cursorY = -999;
    let prevCursorX = -999;
    let prevCursorY = -999;
    let prevCursorTs = 0;
    let cursorSpeed = 0;
    let hoveredBirdId = null;
    let hoveredFeatherId = null;

    const birds = [];
    const motes = [];
    const notes = []; // Floating ♪ musical notes & poetic whisper lines
    const droplets = []; // Raindrop shake splashes
    const seeds = []; // Golden millet grains resting on the walnut windowsill!
    const feathers = []; // Collectible floating watercolor feathers!

    function resize() {
      vw = window.innerWidth || 1440;
      vh = window.innerHeight || 900;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);

    function syncJournalBadgeUi() {
      const discoveredCount = Object.keys(journal.species || {}).length;
      if (journalCountEl) {
        journalCountEl.textContent = `${discoveredCount}/${SPECIES_CATALOG.length}`;
      }
      if (journalBtn) {
        journalBtn.classList.toggle("has-new-discovery", Boolean(journal.unseenDiscovery));
      }
      if (scatterBtn) {
        scatterBtn.classList.toggle("is-seeded", seeds.length > 0);
        const lbl = scatterBtn.querySelector("span");
        if (lbl) lbl.textContent = seeds.length > 0 ? `窗台余米 (${seeds.length})` : "撒米招鸟";
      }
      canvas.dataset.discoveredSpecies = String(discoveredCount);
      canvas.dataset.seedsCount = String(seeds.length);
      canvas.dataset.feathersCount = String(feathers.length);
    }

    function recordSpeciesEncounter(sp) {
      const isNew = !journal.species[sp.id];
      const activeScene = window.StudyWindowScenes?.getActiveScene?.();
      const sceneName = activeScene?.name || "书房窗外";
      const nowDate = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);

      journal.totalVisits = (journal.totalVisits || 0) + 1;
      if (isNew) {
        journal.species[sp.id] = {
          visits: 1,
          feathers: 0,
          firstDate: nowDate,
          firstScene: sceneName
        };
        journal.unseenDiscovery = true;
      } else {
        journal.species[sp.id].visits = (journal.species[sp.id].visits || 0) + 1;
      }
      saveJournal(journal);
      syncJournalBadgeUi();

      if (isNew) {
        getBridge()?.showToast?.(
          `✦ 新客入室：「${sp.name}」（${sp.rarityLabel}）已记入《书房观鸟志》`,
          2800
        );
      }
    }

    function recordCollectedFeather(sp) {
      if (!journal.species[sp.id]) recordSpeciesEncounter(sp);
      journal.species[sp.id].feathers = (journal.species[sp.id].feathers || 0) + 1;
      journal.totalFeathers = (journal.totalFeathers || 0) + 1;
      saveJournal(journal);
      syncJournalBadgeUi();
    }

    function renderBirdJournalModal() {
      if (!journalGrid) return;
      journal.unseenDiscovery = false;
      saveJournal(journal);
      syncJournalBadgeUi();

      const isDark =
        document.body.classList.contains("dark-mode") ||
        document.body.getAttribute("data-time-phase") === "night";
      const discoveredCount = Object.keys(journal.species || {}).length;

      if (journalSummary) {
        journalSummary.innerHTML =
          `<span>已邂逅 <strong>${discoveredCount} / ${SPECIES_CATALOG.length}</strong> 种飞羽</span>` +
          `<span>入室共 <strong>${journal.totalVisits || 0}</strong> 访</span>` +
          `<span>拾羽 <strong>${journal.totalFeathers || 0}</strong> 枚</span>` +
          `<span>投喂 <strong>${journal.totalFed || 0}</strong> 粒</span>`;
      }

      journalGrid.innerHTML = "";
      for (const sp of SPECIES_CATALOG) {
        const rec = journal.species[sp.id] || null;
        const discovered = Boolean(rec);
        const card = document.createElement("article");
        card.className = `bird-guide-card${discovered ? " is-discovered" : " is-locked"} is-rarity-${sp.rarity}`;
        card.innerHTML = `
          <div class="bird-guide-portrait-wrap">
            <canvas class="bird-guide-portrait" width="84" height="66" aria-hidden="true"></canvas>
            <span class="bird-rarity-pill is-${sp.rarity}">${sp.rarityLabel}</span>
          </div>
          <div class="bird-guide-body">
            <div class="bird-guide-head">
              <h4>${discovered ? sp.name : "未识之羽"}</h4>
              ${discovered ? `<button type="button" class="bird-chirp-btn" data-bird-chirp="${sp.id}" title="聆听${sp.name}啼声">♪</button>` : ""}
            </div>
            ${
              discovered
                ? `<small class="bird-guide-latin">${sp.latin}</small>
                   <p class="bird-guide-desc">${sp.fieldNote}</p>
                   <div class="bird-guide-meta">
                     <span>来访 ${rec.visits || 1} 次</span>
                     <span>拾羽 ${rec.feathers || 0} 枚</span>
                     <span>初遇 · ${rec.firstScene || "窗外"}</span>
                   </div>`
                : `<p class="bird-guide-clue">寻踪线索：${sp.clue}</p>`
            }
          </div>
        `;
        journalGrid.appendChild(card);
        renderSpeciesPortrait(card.querySelector("canvas"), sp, discovered, isDark);
      }

      journalGrid.querySelectorAll("[data-bird-chirp]").forEach((btn) => {
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          getBridge()?.studySoundscape?.playBirdSong?.(btn.dataset.birdChirp);
        });
      });
    }

    function openBirdJournal() {
      renderBirdJournalModal();
      getBridge()?.openModal?.("bird-journal-modal");
    }

    function getArchRect() {
      const frame = document.querySelector(".study-arch-window .arch-window-frame");
      if (frame) {
        const r = frame.getBoundingClientRect();
        if (r.width > 40 && r.height > 40) {
          return { x: r.left + 4.5, y: r.top + 4.5, w: r.width - 9, h: r.height - 9 };
        }
      }
      return { x: vw - 270, y: 88, w: 224, h: 360 };
    }

    function getSillRect() {
      const sill = document.querySelector(".study-arch-window .arch-window-sill");
      if (sill) {
        const r = sill.getBoundingClientRect();
        if (r.width > 40) return r;
      }
      const a = getArchRect();
      return { left: a.x - 6, top: a.y + a.h + 2, width: a.w + 12, height: 12, right: a.x + a.w + 6, bottom: a.y + a.h + 14 };
    }

    // Discover real visible physical landmarks inside the Study for intelligent avian perching!
    function getAvailablePerches() {
      const perches = [];
      const sill = getSillRect();
      perches.push({
        kind: "sill",
        label: "胡桃木窗台",
        x: sill.left + sill.width * (0.24 + Math.random() * 0.52),
        y: sill.top + 2,
        minX: sill.left + 26,
        maxX: sill.right - 26,
        facingLeft: true,
        weight: seeds.length > 0 ? 6.5 : 2.6
      });

      // Primary visible Study card top-right shoulder (clear of corner controls!)
      const activeView = document.querySelector(".workspace-view:not([hidden])");
      const heroCard =
        activeView?.querySelector(".grid-card, .diary-editor-card, .bookshelf-stage, .vault-card, .review-card") || null;
      if (heroCard) {
        const cr = heroCard.getBoundingClientRect();
        if (cr.width > 240 && cr.top > 120 && cr.top < vh - 160 && cr.right < vw - 220) {
          perches.push({
            kind: "card_edge",
            label: "案头宣纸笺边",
            x: cr.left + cr.width * (0.64 + Math.random() * 0.16),
            y: cr.top + 1,
            minX: cr.left + cr.width * 0.45,
            maxX: cr.right - 44,
            facingLeft: Math.random() < 0.65,
            weight: 2.2
          });
        }
      }

      // Standing Vintage Brass Desk Lamp shade top (cozy in night / dusk / rain!)
      if (document.body.dataset.lampFit === "full") {
        const lampEl = document.getElementById("desk-lamp-fixture");
        if (lampEl) {
          const lr = lampEl.getBoundingClientRect();
          if (lr.width > 60 && lr.top > 180 && lr.bottom <= vh + 20) {
            const isCozy =
              document.body.classList.contains("dark-mode") ||
              getWeather() === "rain" ||
              getWeather() === "snow";
            perches.push({
              kind: "lamp",
              label: "黄铜复古台灯",
              x: lr.left + lr.width * 0.48,
              y: lr.top + lr.height * 0.25,
              minX: lr.left + lr.width * 0.42,
              maxX: lr.left + lr.width * 0.54,
              facingLeft: true,
              weight: isCozy ? 3.2 : 1.4
            });
          }
        }
      }

      // Beside the Song-Dynasty Celadon Teacup (lower-left open desk)
      if (document.body.dataset.teaFit === "full") {
        const teaEl = document.getElementById("desk-tea-dock");
        if (teaEl) {
          const tr = teaEl.getBoundingClientRect();
          if (tr.width > 40 && tr.bottom <= vh) {
            perches.push({
              kind: "tea_side",
              label: "青瓷温茶之畔",
              x: tr.right + 16,
              y: tr.bottom - 10,
              minX: tr.right + 10,
              maxX: tr.right + 34,
              facingLeft: true, // faces toward the warm steaming celadon teacup!
              weight: 1.5
            });
          }
        }
      }

      return perches;
    }

    function pickPerch(preferKind = null) {
      const list = getAvailablePerches();
      if (!list.length) return null;
      if (preferKind) {
        const found = list.find((p) => p.kind === preferKind);
        if (found) return found;
      }
      // Avoid crowding a perch already occupied by another bird
      const free = list.filter((p) => !birds.some((b) => b.perch?.kind === p.kind && b.phase === "perched"));
      const pool = free.length ? free : list;
      const totalW = pool.reduce((sum, p) => sum + p.weight, 0);
      let r = Math.random() * totalW;
      for (const p of pool) {
        r -= p.weight;
        if (r <= 0) return p;
      }
      return pool[0];
    }

    function pickEcologicalSpecies(explicitId = null) {
      if (explicitId && SPECIES_MAP[explicitId]) return SPECIES_MAP[explicitId];
      const activeScene = window.StudyWindowScenes?.getActiveScene?.();
      const sceneId = activeScene?.id || "campus_jiangwan";
      const phase = document.body.getAttribute("data-time-phase") || "afternoon";
      const weather = getWeather();
      const clk = getBridge()?.getStudyClockNow?.();
      const month = clk?.month || new Date().getMonth() + 1;
      const season =
        window.StudyWindowScenes?.resolveEffectiveSeason?.(month) ||
        (month >= 3 && month <= 5 ? "spring" : month >= 6 && month <= 8 ? "summer" : month >= 9 && month <= 11 ? "autumn" : "winter");
      const hasSeeds = seeds.length > 0;

      const weighted = SPECIES_CATALOG.map((sp) => {
        let w = sp.rarity === "common" ? 3.2 : sp.rarity === "uncommon" ? 1.8 : 0.85;
        if (sp.scenes.includes(sceneId)) w *= 2.4;
        if (sp.seasons.includes(season)) w *= 1.45;
        if (sp.weathers.includes(weather)) w *= 1.4;
        if (sp.phases.includes(phase)) w *= 1.5;
        // Snowy owl is iconic at night & snowy fjords, rare in sunny midday
        if (sp.id === "snowy_owl") {
          if (phase === "night") w *= 3.8;
          else if (weather !== "snow") w *= 0.12;
        }
        // Scattering millet grains increases chances of attracting rare & uncommon guests!
        if (hasSeeds && sp.rarity !== "common") w *= 2.4;
        // Slight boost for undiscovered species so Birding Journal progression feels gratifying!
        if (!journal.species[sp.id]) w *= 1.35;
        return { sp, w };
      });

      const sum = weighted.reduce((a, b) => a + b.w, 0);
      let r = Math.random() * sum;
      for (const item of weighted) {
        r -= item.w;
        if (r <= 0) return item.sp;
      }
      return SPECIES_CATALOG[0];
    }

    function clipToArch(rect) {
      const r = Math.min(rect.w / 2, rect.h / 2);
      const x1 = rect.x;
      const x2 = rect.x + rect.w;
      const yArch = rect.y + r;
      const yBot = rect.y + rect.h;
      ctx.beginPath();
      ctx.moveTo(x1, yArch);
      ctx.arc(x1 + r, yArch, r, Math.PI, 0, false);
      ctx.lineTo(x2, yBot);
      ctx.lineTo(x1, yBot);
      ctx.closePath();
      ctx.clip();
    }

    function isCanvasSuppressed() {
      return (
        document.hidden ||
        document.body.classList.contains("is-auth-visible") ||
        document.body.classList.contains("is-printing-diary-book") ||
        document.body.classList.contains("is-book-launching") ||
        document.body.classList.contains("is-reader-open") ||
        document.body.classList.contains("is-privacy-veiled") ||
        document.body.dataset.windowFit !== "full"
      );
    }

    function ensureLoop() {
      if (rafId) return;
      if (!birds.length && !motes.length && !notes.length && !droplets.length && !seeds.length && !feathers.length) return;
      lastTs = performance.now();
      rafId = requestAnimationFrame(tick);
    }

    function evalCubicBezier(p0, p1, p2, p3, t) {
      const omt = 1 - t;
      const omt2 = omt * omt;
      const t2 = t * t;
      const x = omt2 * omt * p0.x + 3 * omt2 * t * p1.x + 3 * omt * t2 * p2.x + t2 * t * p3.x;
      const y = omt2 * omt * p0.y + 3 * omt2 * t * p1.y + 3 * omt * t2 * p2.y + t2 * t * p3.y;
      const dx = 3 * omt2 * (p1.x - p0.x) + 6 * omt * t * (p2.x - p1.x) + 3 * t2 * (p3.x - p2.x);
      const dy = 3 * omt2 * (p1.y - p0.y) + 6 * omt * t * (p2.y - p1.y) + 3 * t2 * (p3.y - p2.y);
      return { x, y, dx, dy };
    }

    function spawnMotes(x, y, sp, count = 2, burst = false) {
      for (let i = 0; i < count; i++) {
        motes.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * (burst ? 62 : 20) - (burst ? 16 : 0),
          vy: (Math.random() - 0.35) * (burst ? 40 : 12) + 12,
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 3.6,
          len: 3.2 + Math.random() * 2.8,
          age: 0,
          maxAge: 1.0 + Math.random() * 0.65,
          color: i % 2 === 0 ? sp.belly : sp.featherAccent || sp.back
        });
      }
      if (motes.length > 36) motes.splice(0, motes.length - 36);
    }

    function spawnFloatingNote(x, y, text, isWhisper = false) {
      notes.push({
        x: Math.max(120, Math.min(vw - 120, x)),
        y,
        text,
        isWhisper,
        age: 0,
        maxAge: isWhisper ? 3.2 : 1.7
      });
      ensureLoop();
    }

    function spawnRainDroplets(x, y) {
      for (let i = 0; i < 7; i++) {
        const ang = -Math.PI * (0.15 + Math.random() * 0.7);
        const spd = 48 + Math.random() * 58;
        droplets.push({
          x,
          y: y - 10,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 12,
          r: 1.3 + Math.random() * 1.1,
          age: 0,
          maxAge: 0.62 + Math.random() * 0.25
        });
      }
    }

    function dropCollectibleFeather(x, y, sp, fromSill = false) {
      if (feathers.length >= 3) feathers.shift();
      const arch = getArchRect();
      // Keep feathers dropped from the windowsill cleanly clear of #window-sill-dock & #window-bird-bar!
      const dropX = fromSill
        ? Math.max(120, arch.x - (34 + Math.random() * 38))
        : Math.max(96, Math.min(vw - 64, x + (Math.random() - 0.5) * 26));
      const targetY = Math.min(vh - 46, y + (fromSill ? 24 + Math.random() * 32 : 48 + Math.random() * 44));
      feathers.push({
        id: nextBirdId++,
        species: sp,
        x: dropX,
        y: y - 4,
        startY: y - 4,
        targetY,
        swayPhase: Math.random() * Math.PI * 2,
        rot: -0.4 + Math.random() * 0.8,
        age: 0,
        maxAge: 18,
        settled: false
      });
      syncJournalBadgeUi();
      ensureLoop();
    }

    function assignFlightSegment(b, targetX, targetY, targetScale, dur, nextPhase, optsSeg = {}) {
      const p0 = { x: b.x, y: b.y };
      const p3 = { x: targetX, y: targetY };
      const dx = p3.x - p0.x;
      const dy = p3.y - p0.y;
      const arcLift = optsSeg.arcLift !== undefined ? optsSeg.arcLift : Math.min(120, Math.max(36, Math.abs(dx) * 0.22));
      const p1 = optsSeg.p1 || {
        x: p0.x + dx * 0.34,
        y: p0.y + dy * 0.24 - arcLift
      };
      const p2 = optsSeg.p2 || {
        x: p0.x + dx * 0.72,
        y: p0.y + dy * 0.68 - arcLift * 0.55
      };
      b.flight = {
        p0,
        p1,
        p2,
        p3,
        startScale: b.scale,
        endScale: targetScale,
        elapsed: optsSeg.delay ? -optsSeg.delay : 0,
        dur: Math.max(0.45, dur),
        easeMode: optsSeg.easeMode || "smooth",
        nextPhase
      };
    }

    function buildFlybyBird(sp, delaySec = 0, scaleMul = 1) {
      const arch = getArchRect();
      const leftToRight = Math.random() < 0.52;
      const yBase = arch.y + arch.h * (0.16 + Math.random() * 0.36);
      const xStart = leftToRight ? arch.x - 34 : arch.x + arch.w + 34;
      const xEnd = leftToRight ? arch.x + arch.w + 34 : arch.x - 34;
      const sc = (0.52 + Math.random() * 0.14) * scaleMul;
      const b = {
        id: nextBirdId++,
        species: sp,
        mode: "flyby",
        phase: "flyby",
        x: xStart,
        y: yBase,
        vx: leftToRight ? 90 : -90,
        vy: 0,
        scale: sc,
        facingLeft: !leftToRight,
        flapPhase: Math.random() * Math.PI * 2,
        glideClock: Math.random() * 6,
        urgentFlap: false,
        perch: null,
        perchTimer: 0,
        hopsDone: 0,
        visitsDone: 0,
        giftedFeather: false,
        greeted: false,
        isWet: false,
        shakeTimer: 0,
        happyTimer: 0,
        blinkTimer: 0,
        nextBlinkAt: 2.2,
        headTilt: 0,
        peckPitch: 0,
        peckState: null,
        flight: null,
        moteCooldown: 0.9
      };
      assignFlightSegment(b, xEnd, yBase + (Math.random() - 0.5) * 32, sc, 3.0 + Math.random() * 1.2, "done", {
        delay: delaySec,
        arcLift: 24 + Math.random() * 24,
        easeMode: "linear"
      });
      return b;
    }

    function buildIndoorVisitor(sp, preferPerchKind = null) {
      const arch = getArchRect();
      const startX = arch.x + arch.w * (0.36 + Math.random() * 0.28);
      const startY = arch.y + arch.h * (0.24 + Math.random() * 0.2);
      const isRainy = getWeather() === "rain";
      const targetPerch = pickPerch(preferPerchKind || (seeds.length > 0 ? "sill" : null));

      const b = {
        id: nextBirdId++,
        species: sp,
        mode: "visit",
        phase: "entering",
        x: startX,
        y: startY,
        vx: -140,
        vy: 28,
        scale: 0.4,
        facingLeft: true,
        flapPhase: Math.random() * Math.PI * 2,
        glideClock: Math.random() * 6,
        urgentFlap: false,
        perch: targetPerch,
        perchTimer: 0,
        hopsDone: 0,
        visitsDone: 0,
        giftedFeather: false,
        greeted: false,
        isWet: isRainy,
        shakeTimer: 0,
        happyTimer: 0,
        blinkTimer: 0,
        nextBlinkAt: 1.8 + Math.random() * 2.2,
        headTilt: 0,
        peckPitch: 0,
        peckState: null,
        flight: null,
        moteCooldown: 0.65
      };

      // First swoop gracefully out from the open window into the airy center-right of the Study
      const entryMidX =
        targetPerch?.kind === "sill" && seeds.length > 0
          ? Math.max(vw * 0.64, arch.x - 86)
          : vw * (0.44 + Math.random() * 0.16);
      const entryMidY =
        targetPerch?.kind === "sill" && seeds.length > 0
          ? arch.y + arch.h * 0.62
          : vh * (0.26 + Math.random() * 0.22);

      assignFlightSegment(b, entryMidX, entryMidY, 1.0, 1.45, "cruising", {
        arcLift: 34,
        easeMode: "smooth"
      });
      recordSpeciesEncounter(sp);
      getBridge()?.studySoundscape?.playBirdSong?.(sp.id);
      return b;
    }

    function sendBirdToLandOnPerch(b, perch) {
      b.perch = perch;
      b.phase = "landing";
      const dist = Math.hypot(perch.x - b.x, perch.y - b.y);
      const dur = Math.max(0.75, Math.min(1.45, dist / 340));
      // Curved swooping approach dipping slightly above the perch so wings flare cleanly on touchdown!
      assignFlightSegment(b, perch.x, perch.y, 1.02, dur, "perched", {
        p1: { x: b.x + (perch.x - b.x) * 0.4, y: Math.min(b.y, perch.y) - 48 },
        p2: { x: perch.x + (b.x > perch.x ? 26 : -26), y: perch.y - 30 },
        easeMode: "decel"
      });
    }

    function sendBirdOutOpenWindow(b) {
      const arch = getArchRect();
      b.phase = "exiting_window";
      b.perch = null;
      b.peckState = null;
      const exitX = arch.x + arch.w * 0.5;
      const exitY = arch.y + arch.h * 0.28;
      const dist = Math.hypot(exitX - b.x, exitY - b.y);
      const dur = Math.max(1.05, Math.min(1.75, dist / 420));
      assignFlightSegment(b, exitX, exitY, 0.34, dur, "done", {
        arcLift: 64,
        easeMode: "accel"
      });
    }

    function spawn(forcedMode = null, forcedSpeciesId = null, preferPerchKind = null) {
      if (REDUCED_MOTION && !forcedMode) return null;
      if (isCanvasSuppressed() && !forcedMode) return null;
      if (!forcedMode && birds.length >= 2) return null;

      const sp = pickEcologicalSpecies(forcedSpeciesId);
      const mode =
        forcedMode === "flyby" || forcedMode === "visit"
          ? forcedMode
          : seeds.length > 0
            ? "visit"
            : isFirstVisitForOpen
              ? Math.random() < 0.86
                ? "visit"
                : "flyby"
              : Math.random() < 0.68
                ? "visit"
                : "flyby";
      if (!forcedMode) isFirstVisitForOpen = false;

      if (mode === "flyby") {
        const b1 = buildFlybyBird(sp, 0, 1);
        birds.push(b1);
        if (!forcedMode && Math.random() < 0.35 && birds.length < 2) {
          birds.push(buildFlybyBird(sp, 0.34, 0.84));
        }
        ensureLoop();
        return b1;
      }

      const visitor = buildIndoorVisitor(sp, preferPerchKind);
      birds.push(visitor);
      ensureLoop();
      return visitor;
    }

    // Scatter golden millet grains onto the walnut windowsill to attract birds (boosts rare species!)
    function scatterSeedsOnSill() {
      if (!isWindowOpenFn()) {
        getBridge()?.showToast?.("请先左键推开书房拱窗，再往窗台撒米招鸟 ✦", 1800);
        return false;
      }
      const sill = getSillRect();
      seeds.length = 0;
      const count = 6;
      for (let i = 0; i < count; i++) {
        seeds.push({
          id: nextBirdId++,
          x: sill.left + sill.width * (0.2 + (i / (count - 1)) * 0.6 + (Math.random() - 0.5) * 0.04),
          y: sill.top + 2 + (Math.random() - 0.5) * 1.4,
          r: 1.9 + Math.random() * 0.7,
          rot: Math.random() * Math.PI
        });
      }
      getBridge()?.studySoundscape?.playSeedScatter?.();
      syncJournalBadgeUi();
      ensureLoop();

      // If a bird is already perched elsewhere indoors, invite it immediately over to the windowsill!
      const indoorBird = birds.find((b) => b.mode === "visit" && b.phase === "perched" && b.perch?.kind !== "sill");
      if (indoorBird) {
        const sillPerch = pickPerch("sill");
        if (sillPerch) sendBirdToLandOnPerch(indoorBird, sillPerch);
      } else if (birds.length < 2) {
        clearSpawnTimer();
        spawnTimer = window.setTimeout(() => {
          spawnTimer = null;
          if (isWindowOpenFn() && !isCanvasSuppressed() && birds.length < 2) {
            spawn("visit", null, "sill");
          }
          scheduleNextSpawn(false);
        }, 950 + Math.random() * 650);
      }
      getBridge()?.showToast?.("已在胡桃木窗台撒下一撮谷米 · 静候飞羽来啄 ✦", 2000);
      return true;
    }

    // Greet / interact with a visiting bird!
    function greetBird(b) {
      if (!b || b.mode !== "visit") return;
      const sp = b.species;
      b.happyTimer = 1.25;
      b.greeted = true;
      if (b.phase === "perched") {
        b.perchTimer = Math.max(b.perchTimer, 4.2); // stays happily a bit longer!
      }
      getBridge()?.studySoundscape?.playBirdSong?.(sp.id);
      spawnMotes(b.x, b.y - 10, sp, 4, true);
      spawnFloatingNote(b.x + 12, b.y - 24, "♪", false);

      const whisper = sp.whispers[Math.floor(Math.random() * sp.whispers.length)];
      hideHoverPill();
      spawnFloatingNote(b.x, b.y - 54, `${sp.name} ${whisper}`, true);

      if (!b.giftedFeather) {
        b.giftedFeather = true;
        dropCollectibleFeather(b.x, b.y, sp, b.perch?.kind === "sill");
        getBridge()?.showToast?.(`「${sp.name}」欣然回啼，落下一枚水彩飞羽（点羽可收）✦`, 2400);
      }
      ensureLoop();
    }

    // SIGNATURE BEHAVIOR: If window closes while ANY bird is indoors (flying, landing, perched, pecking, hopping),
    // IMMEDIATELY launch & swoop along a C1-continuous diagonal flight straight out the BOTTOM-LEFT corner!
    function redirectIndoorBirdsToBottomLeft() {
      const arch = getArchRect();
      let redirected = 0;

      for (const b of birds) {
        if (b.mode !== "visit") continue;
        const wasPerched = b.phase === "perched" || b.phase === "pecking" || b.phase === "hopping";
        const p0 = { x: b.x, y: wasPerched ? b.y - 12 : b.y };
        const p3 = { x: -125, y: vh + 96 };
        const safeRightBound = arch.x - 24;

        let p1x;
        let p1y;
        if (wasPerched) {
          // Crisp startled upward-left takeoff off the windowsill / lamp / card edge!
          p1x = Math.min(safeRightBound, p0.x - 95);
          p1y = Math.max(68, p0.y - 78);
        } else if (b.vx > 10) {
          p1x = Math.min(safeRightBound, p0.x - 32);
          p1y = Math.max(72, p0.y + (p0.y > vh * 0.56 ? -44 : 46));
        } else {
          p1x = p0.x + Math.max(-175, Math.min(-45, b.vx * 0.24)) - 34;
          p1y = p0.y + Math.max(-44, Math.min(96, b.vy * 0.2)) + 30;
        }

        const p2 = {
          x: Math.min(p0.x * 0.36, vw * 0.2) - 26,
          y: Math.max(p0.y + 88, vh * 0.78)
        };
        const dist = Math.hypot(p3.x - p0.x, p3.y - p0.y);
        const dur = Math.max(1.15, Math.min(1.9, dist / 520));

        b.mode = "escape_bottom_left";
        b.phase = "escape_bottom_left";
        b.perch = null;
        b.peckState = null;
        b.urgentFlap = true;
        b.escapeCurve = {
          p0,
          p1: { x: p1x, y: p1y },
          p2,
          p3,
          startScale: Math.max(0.9, b.scale),
          endScale: 1.0,
          elapsed: 0,
          dur
        };
        spawnMotes(p0.x, p0.y, b.species, 5, true);
        redirected++;
      }

      if (redirected > 0) {
        getBridge()?.studySoundscape?.playBirdChirp?.(true);
        hideHoverPill();
        ensureLoop();
      }
      return redirected;
    }

    function clearSpawnTimer() {
      if (spawnTimer) {
        window.clearTimeout(spawnTimer);
        spawnTimer = null;
      }
    }

    function scheduleNextSpawn(initial = false) {
      clearSpawnTimer();
      if (!isWindowOpenFn() || REDUCED_MOTION) return;
      const delayMs = initial
        ? 950 + Math.random() * 650
        : seeds.length > 0
          ? 3800 + Math.random() * 3200
          : 8200 + Math.random() * 8800;
      spawnTimer = window.setTimeout(() => {
        spawnTimer = null;
        if (!isWindowOpenFn()) return;
        if (!isCanvasSuppressed() && birds.length < 2) {
          spawn();
        }
        scheduleNextSpawn(false);
      }, delayMs);
    }

    function hideHoverPill() {
      if (hoverPill) {
        hoverPill.hidden = true;
        hoverPill.classList.remove("is-visible");
      }
      document.body.classList.remove("is-bird-hover");
    }

    function syncHoverPill(target, isFeather = false) {
      if (!hoverPill) return;
      if (!target) {
        hideHoverPill();
        return;
      }
      const sp = target.species;
      const x = Math.max(94, Math.min(vw - 94, target.x));
      const y = Math.max(54, target.y - (isFeather ? 26 : 44));
      hoverPill.style.left = `${Math.round(x)}px`;
      hoverPill.style.top = `${Math.round(y)}px`;
      if (hoverNameEl) hoverNameEl.textContent = isFeather ? `${sp.name} · 飞羽` : `${sp.name} · ${sp.rarityLabel}`;
      if (hoverHintEl) hoverHintEl.textContent = isFeather ? "点击拾取收入观鸟志" : "轻触问候";
      hoverPill.hidden = false;
      hoverPill.classList.add("is-visible");
      document.body.classList.add("is-bird-hover");
    }

    function handleInteractiveHit(cx, cy) {
      const hitF = findHitFeather(cx, cy);
      if (hitF) {
        const idx = feathers.indexOf(hitF);
        if (idx >= 0) feathers.splice(idx, 1);
        recordCollectedFeather(hitF.species);
        getBridge()?.studySoundscape?.playFeatherChime?.();
        spawnMotes(hitF.x, hitF.y, hitF.species, 6, true);
        spawnFloatingNote(hitF.x, hitF.y - 14, `✦ 拾得「${hitF.species.name}」飞羽`, true);
        getBridge()?.showToast?.(`已拾取「${hitF.species.name}」飞羽并收藏至《书房观鸟志》✦`, 2200);
        hideHoverPill();
        return true;
      }

      const hitB = findHitBird(cx, cy);
      if (hitB) {
        greetBird(hitB);
        return true;
      }
      return false;
    }

    function findHitFeather(cx, cy) {
      for (let i = feathers.length - 1; i >= 0; i--) {
        const f = feathers[i];
        if (Math.hypot(cx - f.x, cy - f.y) <= 24) return f;
      }
      return null;
    }

    function findHitBird(cx, cy) {
      for (let i = birds.length - 1; i >= 0; i--) {
        const b = birds[i];
        if (b.mode !== "visit") continue;
        const centerY = b.phase === "perched" || b.phase === "pecking" || b.phase === "hopping" ? b.y - 12 : b.y;
        if (Math.hypot(cx - b.x, cy - centerY) <= 32) return b;
      }
      return null;
    }

    // Passive cursor tracking (ZERO interference with typing or clicks on Study UI!)
    document.addEventListener(
      "mousemove",
      (ev) => {
        const now = performance.now();
        const dtMs = Math.max(12, now - prevCursorTs);
        cursorSpeed = (Math.hypot(ev.clientX - prevCursorX, ev.clientY - prevCursorY) / dtMs) * 1000;
        prevCursorX = cursorX;
        prevCursorY = cursorY;
        prevCursorTs = now;
        cursorX = ev.clientX;
        cursorY = ev.clientY;

        if (!birds.length && !feathers.length) {
          hideHoverPill();
          return;
        }

        const hitF = findHitFeather(cursorX, cursorY);
        if (hitF) {
          hoveredFeatherId = hitF.id;
          hoveredBirdId = null;
          syncHoverPill(hitF, true);
          return;
        }
        hoveredFeatherId = null;

        const hitB = findHitBird(cursorX, cursorY);
        if (hitB) {
          hoveredBirdId = hitB.id;
          syncHoverPill(hitB, false);
          // Rapid sudden swipe startles a perched bird into fluttering playfully to another perch!
          if (cursorSpeed > 1450 && hitB.phase === "perched" && !hitB.happyTimer) {
            const altPerch = pickPerch();
            if (altPerch && altPerch.kind !== hitB.perch?.kind) {
              spawnMotes(hitB.x, hitB.y - 10, hitB.species, 2, false);
              sendBirdToLandOnPerch(hitB, altPerch);
            }
          }
        } else {
          hoveredBirdId = null;
          hideHoverPill();
        }
      },
      { passive: true }
    );

    // Direct click interaction with visiting birds & collectible feathers (yields to inputs/buttons/modals!)
    document.addEventListener("click", (ev) => {
      if (!birds.length && !feathers.length) return;
      const targetEl = ev.target;
      if (
        targetEl instanceof Element &&
        targetEl.closest("button, a, input, textarea, select, [role='button'], .modal-dialog, .window-scene-popover, .vinyl-mixer-popover")
      ) {
        return;
      }

      handleInteractiveHit(ev.clientX, ev.clientY);
    });

    // Subtle celebration when user saves an entry while a companion bird is perched in the Study!
    window.addEventListener("study:entry-saved", () => {
      const companion = birds.find((b) => b.mode === "visit" && b.phase === "perched");
      if (companion) {
        companion.happyTimer = 0.9;
        spawnFloatingNote(companion.x + 8, companion.y - 26, "♪", false);
        getBridge()?.studySoundscape?.playBirdChirp?.(false);
      }
    });

    function drawCollectibleFeather(f, isDark, nowSec) {
      const sp = f.species;
      const alpha = f.age < 0.35 ? f.age / 0.35 : f.age > f.maxAge - 1.5 ? Math.max(0, (f.maxAge - f.age) / 1.5) : 1;
      const glow = 0.38 + 0.25 * Math.sin(nowSec * 3.8 + f.swayPhase);
      const isHover = hoveredFeatherId === f.id;

      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot + (f.settled ? 0 : Math.sin(nowSec * 2.4 + f.swayPhase) * 0.28));
      ctx.scale(isHover ? 1.24 : 1.05, isHover ? 1.24 : 1.05);
      ctx.globalAlpha = alpha;

      // Soft warm golden collection aura
      const ag = ctx.createRadialGradient(0, 0, 1, 0, 0, 16);
      ag.addColorStop(0, isDark ? `rgba(244, 212, 148, ${glow})` : `rgba(218, 168, 92, ${glow * 0.85})`);
      ag.addColorStop(1, "rgba(218, 168, 92, 0)");
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();

      // Painted watercolor quill vane
      const fg = ctx.createLinearGradient(-11, -3, 11, 3);
      fg.addColorStop(0, sp.featherColor);
      fg.addColorStop(0.62, sp.featherAccent || sp.belly);
      fg.addColorStop(1, sp.belly);
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.bezierCurveTo(-5, -5.2, 4, -4.6, 11, -0.4);
      ctx.bezierCurveTo(4, 4.4, -4, 4.2, -11, 0);
      ctx.closePath();
      ctx.fill();

      // Ivory feather rachis (central shaft)
      ctx.strokeStyle = "rgba(255, 250, 238, 0.86)";
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(-13.5, 0.4);
      ctx.quadraticCurveTo(0, -0.6, 10.5, -0.4);
      ctx.stroke();
      ctx.restore();
    }

    function updateBirdStep(b, dt, nowSec, arch, isDark) {
      b.glideClock += dt;
      b.flapPhase += dt * (b.urgentFlap ? 18.8 : b.phase === "landing" ? 14.5 : 11.4);
      if (b.happyTimer > 0) b.happyTimer = Math.max(0, b.happyTimer - dt);
      if (b.shakeTimer > 0) b.shakeTimer = Math.max(0, b.shakeTimer - dt);

      // Blink timer
      if (b.blinkTimer > 0) {
        b.blinkTimer = Math.max(0, b.blinkTimer - dt);
      } else {
        b.nextBlinkAt -= dt;
        if (b.nextBlinkAt <= 0) {
          b.blinkTimer = 0.13;
          b.nextBlinkAt = 2.4 + Math.random() * 3.8;
        }
      }

      // 1. Mid-visit window-close bottom-left escape!
      if (b.mode === "escape_bottom_left" && b.escapeCurve) {
        const ec = b.escapeCurve;
        ec.elapsed += dt;
        const rawU = Math.min(1, ec.elapsed / ec.dur);
        const u = 0.28 * rawU + 0.72 * (rawU * rawU * (3 - 2 * rawU));
        const du = (0.28 + 0.72 * (6 * rawU - 6 * rawU * rawU)) / ec.dur;
        const pos = evalCubicBezier(ec.p0, ec.p1, ec.p2, ec.p3, u);
        b.x = pos.x;
        b.y = pos.y;
        b.vx = pos.dx * du;
        b.vy = pos.dy * du;
        b.scale = ec.startScale + (ec.endScale - ec.startScale) * rawU;
        b.moteCooldown -= dt;
        if (b.moteCooldown <= 0 && rawU < 0.75) {
          b.moteCooldown = 0.22;
          spawnMotes(b.x, b.y, b.species, 1, false);
        }
        drawFlyingBird(ctx, b, isDark, true);
        return rawU >= 1 || b.x < -100 || b.y > vh + 76;
      }

      // 2. Perched / Pecking / Hopping state (alive on walnut sill, lamp shade, writing card edge, or tea side!)
      if (b.phase === "perched" || b.phase === "pecking" || b.phase === "hopping") {
        // Gentle head curiosity toward nearby cursor!
        const distCursor = Math.hypot(cursorX - b.x, cursorY - (b.y - 12));
        if (distCursor < 185 && b.phase === "perched") {
          b.facingLeft = cursorX < b.x;
          const targetTilt = Math.max(-0.34, Math.min(0.34, (cursorY - (b.y - 12)) / 180));
          b.headTilt += (targetTilt - b.headTilt) * Math.min(1, dt * 8);
        } else {
          const idleTilt = Math.sin(nowSec * 1.4 + b.id * 2.1) * 0.14;
          b.headTilt += (idleTilt - b.headTilt) * Math.min(1, dt * 4);
        }

        // If bird just arrived from outdoor rain, shake off sparkling water droplets once!
        if (b.isWet && b.phase === "perched" && b.perchTimer < 7.8) {
          b.isWet = false;
          b.shakeTimer = 0.42;
          spawnRainDroplets(b.x, b.y);
        }

        // Handle short parabolic hop along perch edge
        if (b.phase === "hopping" && b.hopData) {
          b.hopData.elapsed += dt;
          const u = Math.min(1, b.hopData.elapsed / b.hopData.dur);
          b.x = b.hopData.x0 + (b.hopData.x1 - b.hopData.x0) * u;
          b.y = b.hopData.y0 - Math.sin(u * Math.PI) * 14;
          b.facingLeft = b.hopData.x1 < b.hopData.x0;
          if (u >= 1) {
            b.x = b.hopData.x1;
            b.y = b.hopData.y0;
            b.hopData = null;
            b.phase = "perched";
          }
          drawPerchedBird(ctx, b, isDark, nowSec);
          return false;
        }

        // Handle windowsill millet seed pecking!
        if (b.perch?.kind === "sill" && seeds.length > 0 && b.phase !== "hopping") {
          // Pick closest millet grain on the sill
          let nearest = seeds[0];
          let minD = Math.abs(nearest.x - b.x);
          for (const s of seeds) {
            const d = Math.abs(s.x - b.x);
            if (d < minD) {
              minD = d;
              nearest = s;
            }
          }
          if (minD > 16) {
            // Hop right next to the millet grain!
            b.phase = "hopping";
            b.peckPitch = 0;
            b.hopData = { x0: b.x, y0: b.y, x1: nearest.x + (nearest.x > b.x ? -9 : 9), dur: 0.26, elapsed: 0 };
            drawPerchedBird(ctx, b, isDark, nowSec);
            return false;
          }
          b.phase = "pecking";
          b.facingLeft = nearest.x < b.x;
          if (!b.peckState) {
            b.peckState = { elapsed: 0, dur: 0.46, pecked: false };
          }
          b.peckState.elapsed += dt;
          const pu = Math.min(1, b.peckState.elapsed / b.peckState.dur);
          b.peckPitch = Math.sin(pu * Math.PI) * 0.85;
          if (pu >= 0.48 && !b.peckState.pecked) {
            b.peckState.pecked = true;
            const sIdx = seeds.indexOf(nearest);
            if (sIdx >= 0) seeds.splice(sIdx, 1);
            journal.totalFed = (journal.totalFed || 0) + 1;
            saveJournal(journal);
            syncJournalBadgeUi();
            getBridge()?.studySoundscape?.playBirdPeck?.();
            spawnMotes(nearest.x, nearest.y - 2, b.species, 2, false);
          }
          if (pu >= 1) {
            b.peckState = null;
            b.peckPitch = 0;
            if (seeds.length === 0) {
              // Ate the final grain -> joyful celebration + gift feather!
              b.phase = "perched";
              b.happyTimer = 1.1;
              b.perchTimer = Math.max(b.perchTimer, 3.2);
              getBridge()?.studySoundscape?.playBirdSong?.(b.species.id);
              spawnFloatingNote(b.x, b.y - 28, "♪", false);
              if (!b.giftedFeather) {
                b.giftedFeather = true;
                dropCollectibleFeather(b.x - 16, b.y + 8, b.species, true);
              }
            }
          }
          drawPerchedBird(ctx, b, isDark, nowSec);
          return false;
        }

        // Standard peaceful perching countdown & occasional playful hop or song
        b.phase = "perched";
        b.peckPitch = 0;
        b.perchTimer -= dt;

        // Occasional spontaneous tiny side hop or gentle song note
        if (b.perch && b.hopsDone < 2 && b.perchTimer > 2.2 && Math.random() < dt * 0.24) {
          const span = b.perch.maxX - b.perch.minX;
          if (span > 28) {
            const hopTargetX = Math.max(b.perch.minX, Math.min(b.perch.maxX, b.x + (Math.random() < 0.5 ? -22 : 22)));
            b.hopsDone++;
            b.phase = "hopping";
            b.hopData = { x0: b.x, y0: b.y, x1: hopTargetX, dur: 0.24, elapsed: 0 };
          }
        } else if (Math.random() < dt * 0.14 && b.perchTimer > 1.8) {
          spawnFloatingNote(b.x + (b.facingLeft ? -10 : 10), b.y - 24, "♪", false);
          getBridge()?.studySoundscape?.playBirdChirp?.(false);
        }

        if (b.perchTimer <= 0) {
          b.visitsDone++;
          // 45% chance to hop/fly to a second Study perch (e.g. from windowsill to writing card or desk lamp!) before leaving
          if (b.visitsDone < 2 && Math.random() < 0.48) {
            const nextP = pickPerch();
            if (nextP && nextP.kind !== b.perch?.kind) {
              sendBirdToLandOnPerch(b, nextP);
              drawFlyingBird(ctx, b, isDark, true);
              return false;
            }
          }
          sendBirdOutOpenWindow(b);
          drawFlyingBird(ctx, b, isDark, true);
          return false;
        }

        drawPerchedBird(ctx, b, isDark, nowSec);
        return false;
      }

      // 3. Spline/Bézier Airborne Segment (`flyby`, `entering`, `cruising`, `landing`, `exiting_window`)
      if (b.flight) {
        const fl = b.flight;
        fl.elapsed += dt;
        if (fl.elapsed < 0) return false;
        const rawU = Math.min(1, fl.elapsed / fl.dur);
        let u = rawU;
        let du = 1 / fl.dur;
        if (fl.easeMode === "smooth") {
          u = rawU * rawU * (3 - 2 * rawU);
          du = (6 * rawU - 6 * rawU * rawU) / fl.dur;
        } else if (fl.easeMode === "decel") {
          u = 1 - Math.pow(1 - rawU, 2.2);
          du = (2.2 * Math.pow(1 - rawU, 1.2)) / fl.dur;
        } else if (fl.easeMode === "accel") {
          u = 0.25 * rawU + 0.75 * rawU * rawU;
          du = (0.25 + 1.5 * rawU) / fl.dur;
        }

        const pos = evalCubicBezier(fl.p0, fl.p1, fl.p2, fl.p3, u);
        b.x = pos.x;
        b.y = pos.y;
        b.vx = pos.dx * Math.max(0.15, du);
        b.vy = pos.dy * Math.max(0.15, du);
        b.facingLeft = b.vx < 0;
        b.scale = fl.startScale + (fl.endScale - fl.startScale) * rawU;

        if (b.mode === "visit" && b.phase !== "exiting_window") {
          b.moteCooldown -= dt;
          if (b.moteCooldown <= 0) {
            b.moteCooldown = 1.25 + Math.random() * 0.9;
            spawnMotes(b.x, b.y, b.species, 1, false);
          }
        }

        const needsArchClip =
          b.mode === "flyby" ||
          (b.phase === "entering" && rawU < 0.24) ||
          (b.phase === "exiting_window" && rawU > 0.72);

        if (needsArchClip) {
          ctx.save();
          clipToArch(arch);
          drawFlyingBird(ctx, b, isDark, false);
          ctx.restore();
        } else {
          drawFlyingBird(ctx, b, isDark, b.mode !== "flyby");
        }

        if (rawU >= 1) {
          const next = fl.nextPhase;
          b.flight = null;
          if (next === "done") return true;
          if (next === "cruising") {
            // After emerging from the open window, either land directly on chosen perch OR do a graceful Study cruise first!
            const targetP = b.perch || pickPerch();
            if (targetP && (seeds.length > 0 || Math.random() < 0.78)) {
              sendBirdToLandOnPerch(b, targetP);
            } else {
              // Sweeping cruise loop across the left/center Study before perching
              b.phase = "cruising";
              const cx = vw * (0.26 + Math.random() * 0.24);
              const cy = vh * (0.34 + Math.random() * 0.24);
              assignFlightSegment(b, cx, cy, 1.08, 1.65, "after_cruise", { arcLift: 58, easeMode: "smooth" });
            }
          } else if (next === "after_cruise") {
            const p = pickPerch();
            if (p) sendBirdToLandOnPerch(b, p);
            else sendBirdOutOpenWindow(b);
          } else if (next === "perched") {
            b.phase = "perched";
            b.vx = 0;
            b.vy = 0;
            if (b.perch) {
              b.x = b.perch.x;
              b.y = b.perch.y;
              b.facingLeft = b.perch.facingLeft;
            }
            b.perchTimer = 6.2 + Math.random() * 5.2;
          }
        }
      }
      return false;
    }

    function tick(now) {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      const nowSec = now * 0.001;

      ctx.clearRect(0, 0, vw, vh);

      if (isCanvasSuppressed()) {
        hideHoverPill();
        if (!birds.length && !motes.length && !notes.length && !droplets.length && !seeds.length && !feathers.length) {
          rafId = null;
          return;
        }
        rafId = requestAnimationFrame(tick);
        return;
      }

      const arch = getArchRect();
      const isDark =
        document.body.classList.contains("dark-mode") ||
        document.body.getAttribute("data-time-phase") === "night";

      // 1. Draw golden millet grains resting on the walnut windowsill
      for (const s of seeds) {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.fillStyle = isDark ? "rgba(0,0,0,0.45)" : "rgba(42, 26, 12, 0.28)";
        ctx.beginPath();
        ctx.ellipse(0.6, 1.1, s.r * 1.2, s.r * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isDark ? "#E6BE72" : "#E4B558";
        ctx.beginPath();
        ctx.ellipse(0, 0, s.r * 1.15, s.r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255, 250, 224, 0.72)";
        ctx.beginPath();
        ctx.arc(-s.r * 0.25, -s.r * 0.2, s.r * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 2. Draw & update collectible drifting watercolor feathers
      for (let i = feathers.length - 1; i >= 0; i--) {
        const f = feathers[i];
        f.age += dt;
        if (f.age >= f.maxAge) {
          feathers.splice(i, 1);
          syncJournalBadgeUi();
          continue;
        }
        if (!f.settled) {
          f.y += 28 * dt;
          f.x += Math.sin(nowSec * 2.2 + f.swayPhase) * 22 * dt;
          if (f.y >= f.targetY) {
            f.y = f.targetY;
            f.settled = true;
          }
        }
        drawCollectibleFeather(f, isDark, nowSec);
      }

      // 3. Draw & update subtle feather down-motes
      for (let i = motes.length - 1; i >= 0; i--) {
        const m = motes[i];
        m.age += dt;
        if (m.age >= m.maxAge) {
          motes.splice(i, 1);
          continue;
        }
        m.x += (m.vx + Math.sin(m.age * 4.2 + m.rot) * 14) * dt;
        m.y += m.vy * dt;
        m.vx *= 0.96;
        m.rot += m.vr * dt;
        const alpha = Math.sin((m.age / m.maxAge) * Math.PI) * (isDark ? 0.6 : 0.66);
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(m.rot);
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, m.len, m.len * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4. Draw & update sparkling raindrop shake splashes
      for (let i = droplets.length - 1; i >= 0; i--) {
        const d = droplets[i];
        d.age += dt;
        if (d.age >= d.maxAge) {
          droplets.splice(i, 1);
          continue;
        }
        d.vy += 240 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        const a = (1 - d.age / d.maxAge) * 0.78;
        ctx.fillStyle = isDark ? `rgba(202, 228, 255, ${a.toFixed(3)})` : `rgba(176, 212, 236, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Update & draw all active birds
      for (let i = birds.length - 1; i >= 0; i--) {
        const b = birds[i];
        const done = updateBirdStep(b, dt, nowSec, arch, isDark);
        if (done) {
          if (hoveredBirdId === b.id) {
            hoveredBirdId = null;
            hideHoverPill();
          }
          birds.splice(i, 1);
        } else if (hoveredBirdId === b.id) {
          syncHoverPill(b, false);
        }
      }

      // 6. Draw floating musical notes ♪ & poetic avian whispers
      for (let i = notes.length - 1; i >= 0; i--) {
        const n = notes[i];
        n.age += dt;
        if (n.age >= n.maxAge) {
          notes.splice(i, 1);
          continue;
        }
        const u = n.age / n.maxAge;
        const alpha = u < 0.16 ? u / 0.16 : u > 0.72 ? Math.max(0, (1 - u) / 0.28) : 1;
        const ny = n.y - u * (n.isWhisper ? 34 : 26);
        const nx = n.x + Math.sin(u * 4.5) * (n.isWhisper ? 3 : 6);
        ctx.save();
        ctx.globalAlpha = alpha * 0.94;
        ctx.textAlign = "center";
        if (n.isWhisper) {
          ctx.font = '500 12px "Noto Serif SC", "Songti SC", Georgia, serif';
          const tw = ctx.measureText(n.text).width;
          const padX = 11;
          const bw = tw + padX * 2;
          const bh = 24;
          const clampedX = Math.max(bw / 2 + 16, Math.min(vw - bw / 2 - 16, nx));
          ctx.fillStyle = isDark ? "rgba(28, 23, 18, 0.86)" : "rgba(252, 247, 238, 0.9)";
          ctx.strokeStyle = isDark ? "rgba(224, 188, 132, 0.34)" : "rgba(160, 126, 86, 0.32)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(clampedX - bw / 2, ny - bh / 2 - 2, bw, bh, 999);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = isDark ? "#F0D8AE" : "#5D442C";
          ctx.fillText(n.text, clampedX, ny + 2);
        } else {
          ctx.font = '600 14px Georgia, serif';
          ctx.fillStyle = isDark ? "#ECC684" : "#9E6D3B";
          ctx.fillText(n.text, nx, ny);
        }
        ctx.restore();
      }

      // Sync lightweight DOM telemetry attributes
      if (birds.length > 0) {
        canvas.dataset.activeBirds = String(birds.length);
        canvas.dataset.birdPhases = birds.map((b) => b.phase).join(",");
        canvas.dataset.birdSpecies = birds.map((b) => b.species.id).join(",");
        canvas.dataset.birdPerches = birds.map((b) => b.perch?.kind || "").join(",");
        canvas.dataset.birdCoords = birds.map((b) => `${Math.round(b.x)},${Math.round(b.y)}`).join(";");
      } else {
        canvas.dataset.activeBirds = "0";
        canvas.dataset.birdPhases = "";
        canvas.dataset.birdSpecies = "";
        canvas.dataset.birdPerches = "";
        canvas.dataset.birdCoords = "";
      }

      if (birds.length || motes.length || notes.length || droplets.length || seeds.length || feathers.length) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    }

    // Bind windowsill Bird Bar buttons & Birding Journal Modal controls
    scatterBtn?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      scatterSeedsOnSill();
    });
    journalBtn?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openBirdJournal();
    });
    document.getElementById("bird-journal-close-btn")?.addEventListener("click", () => {
      getBridge()?.closeModal?.("bird-journal-modal");
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) clearSpawnTimer();
      else if (isWindowOpenFn()) scheduleNextSpawn(false);
    });

    syncJournalBadgeUi();

    return {
      onWindowOpened() {
        isFirstVisitForOpen = true;
        syncJournalBadgeUi();
        scheduleNextSpawn(true);
      },
      onWindowClosed() {
        clearSpawnTimer();
        return redirectIndoorBirdsToBottomLeft();
      },
      spawn,
      scatterSeeds: scatterSeedsOnSill,
      openJournal: openBirdJournal,
      tryClickAt: handleInteractiveHit,
      greetActiveBird() {
        const b = birds.find((x) => x.mode === "visit");
        if (b) {
          greetBird(b);
          return true;
        }
        return false;
      },
      getSnapshot() {
        return birds.map((b) => ({
          id: b.id,
          species: b.species.id,
          name: b.species.name,
          rarity: b.species.rarity,
          mode: b.mode,
          phase: b.phase,
          perch: b.perch?.kind || null,
          x: Math.round(b.x),
          y: Math.round(b.y),
          vx: Math.round(b.vx),
          vy: Math.round(b.vy),
          scale: Number(b.scale.toFixed(2))
        }));
      },
      getJournalStats() {
        return {
          discovered: Object.keys(journal.species || {}).length,
          totalSpecies: SPECIES_CATALOG.length,
          totalVisits: journal.totalVisits || 0,
          totalFeathers: journal.totalFeathers || 0,
          totalFed: journal.totalFed || 0
        };
      }
    };
  }

  window.StudyBirds = {
    SPECIES_CATALOG,
    init,
    renderSpeciesPortrait
  };
})();
