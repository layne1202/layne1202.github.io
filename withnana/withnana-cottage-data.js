/* ==========================================================================
   With Nana (/withnana/) — Cottage 2.0 Visual Art, Multi-Pose Pet Engine,
   4-Track Independent Ambient Mixer + Generative Lo-Fi Rhodes Piano & Polaroid Snap
   Miyazaki / French Editorial Storybook Palette · Pure Vector + Web Audio
   ========================================================================== */

(function () {
  "use strict";

  const WALLPAPERS = [
    {
      id: "ivory_french",
      label: "暖象牙法式奶油木屋",
      desc: "法式石膏护墙线脚与暖橡木人字地板，如阳光晒过的亚麻",
      cost: 0,
      swatch: "linear-gradient(135deg, #FCF5E8, #E3CCA9)",
      wallTop: "#FAF2E3",
      wallMid: "#F3E6D1",
      wallBot: "#E8D5BA",
      wainscot: "#E4D0B4",
      wainscotHi: "#F6EBDA",
      trim: "#CDAF8A",
      floorTop: "#D9B68C",
      floorMid: "#C89E70",
      floorBot: "#AE7F50",
      floorLine: "rgba(96, 58, 28, 0.16)",
      rugOuter: "#E8D6BE",
      rugInner: "#DEC6A6",
      rugAccent: "rgba(184, 93, 75, 0.30)",
      curtainFill: "#FCF6EB",
      curtainShade: "#E6D5BE"
    },
    {
      id: "walnut_hearth",
      label: "深夜胡桃木复古壁炉",
      desc: "烟熏胡桃木护墙与红丝绒织毯，冬日炉火暖意感",
      cost: 45,
      swatch: "linear-gradient(135deg, #4E392C, #271B14)",
      wallTop: "#493529",
      wallMid: "#3B291F",
      wallBot: "#2D1F17",
      wainscot: "#271A13",
      wainscotHi: "#5B4233",
      trim: "#6D503C",
      floorTop: "#5F412C",
      floorMid: "#4C3220",
      floorBot: "#362215",
      floorLine: "rgba(14, 7, 3, 0.28)",
      rugOuter: "#733C38",
      rugInner: "#8B4B45",
      rugAccent: "rgba(232, 188, 120, 0.34)",
      curtainFill: "#D8C5AF",
      curtainShade: "#A79078"
    },
    {
      id: "kyoto_wood",
      label: "日式原木阳光茶室",
      desc: "浅杉原木障子格与苔绿织垫，清透和煦",
      cost: 55,
      swatch: "linear-gradient(135deg, #F5EEDC, #C5D2B8)",
      wallTop: "#F5EFDD",
      wallMid: "#ECE3CB",
      wallBot: "#DFD3B6",
      wainscot: "#D5C6A7",
      wainscotHi: "#F2EBD6",
      trim: "#B89F79",
      floorTop: "#E0C59B",
      floorMid: "#CFAF7E",
      floorBot: "#BA9460",
      floorLine: "rgba(104, 74, 38, 0.16)",
      rugOuter: "#C7D4BC",
      rugInner: "#DAE4D0",
      rugAccent: "rgba(86, 120, 92, 0.30)",
      curtainFill: "#F9F4E7",
      curtainShade: "#DFD6C0"
    },
    {
      id: "parisian_dusk",
      label: "橘粉落日画室",
      desc: "杏桃柔粉灰泥墙与奶油羊羔绒，落日余晖氛围",
      cost: 65,
      swatch: "linear-gradient(135deg, #FCE7DD, #DCAEA0)",
      wallTop: "#FCECE3",
      wallMid: "#F5DDD1",
      wallBot: "#EACAC0",
      wainscot: "#E2BCB0",
      wainscotHi: "#FBECE5",
      trim: "#CA9E8D",
      floorTop: "#DAAC8B",
      floorMid: "#C79470",
      floorBot: "#AE7956",
      floorLine: "rgba(116, 62, 38, 0.16)",
      rugOuter: "#F4E7DC",
      rugInner: "#ECDBCE",
      rugAccent: "rgba(196, 118, 94, 0.30)",
      curtainFill: "#FFF5EE",
      curtainShade: "#E7CFC3"
    }
  ];

  const NESTS = [
    { id: "knit_cloud", label: "针织云朵暖窝", desc: "软乎乎的奶油羊羔绒编织云朵大窝", cost: 0, swatch: "#F7EFE2" },
    { id: "vintage_trunk", label: "复古行李箱改暖窝", desc: "把上海⇄太原的旧皮箱铺成双宠暖床", cost: 40, swatch: "#9A6240" },
    { id: "rattan_cabin", label: "藤编小树洞窝", desc: "手工编织暖藤小窝，配柔绒格子垫", cost: 50, swatch: "#C89D6C" },
    { id: "berry_plush", label: "奶油草莓毛绒窝", desc: "淡樱粉软绒围边，贴贴睡超治愈", cost: 60, swatch: "#E5A39B" }
  ];

  const PLANTS = [
    { id: "tulip", label: "奶油郁金香", desc: "窗边的温柔郁金香，随羁绊抽芽绽放", cost: 0, swatch: "#E58B7B" },
    { id: "monstera", label: "晴日龟背竹", desc: "宽大翠绿的法式绿植", cost: 30, swatch: "#5C8A6D" },
    { id: "osmanthus", label: "秋日金桂枝", desc: "满室金桂甜香，像十月上海晚风", cost: 45, swatch: "#DDA64B" },
    { id: "sakura", label: "春樱玻璃瓶", desc: "清透玻璃瓶里的早春樱花枝", cost: 55, swatch: "#EFAFC0" }
  ];

  const LAMPS = [
    { id: "pleated_warm", label: "百褶奶油台灯", desc: "法式复古百褶灯罩与拉丝黄铜座", cost: 0, swatch: "#F5DEB3" },
    { id: "wax_warmer", label: "融蜡香薰暖灯", desc: "垂弧黄铜颈与融化中的香薰蜡烛", cost: 35, swatch: "#D9A460" },
    { id: "paper_lantern", label: "和纸月光灯笼", desc: "野口勇风格柔光和纸圆灯", cost: 45, swatch: "#F9F1E1" },
    { id: "star_globe", label: "星河玻璃夜灯", desc: "琥珀玻璃球里浮动着细碎星光", cost: 60, swatch: "#C78E53" }
  ];

  const GARLANDS = [
    { id: "fairy_lights", label: "暖金星星灯串", desc: "轻柔呼吸闪烁的暖黄萤火灯串", cost: 0, swatch: "#F2C66D" },
    { id: "ivy_vine", label: "常春藤干花串", desc: "自然垂坠的绿叶与小干花藤蔓", cost: 30, swatch: "#6B8E6E" },
    { id: "bunting_linen", label: "亚麻手工小旗", desc: "奶油与陶土红相间的手工三角旗", cost: 35, swatch: "#C97D67" },
    { id: "none", label: "留白极简墙面", desc: "干净纯粹的画廊留白", cost: 0, swatch: "#E8DFD1" }
  ];

  const FIREPLACES = [
    { id: "hearth_warm", label: "经典奶油法式壁炉", desc: "浮雕石膏壁炉架，可陈列相聚城市纪念品", cost: 0, swatch: "#E8DAC7" },
    { id: "cast_iron", label: "复古铸铁小火炉", desc: "北欧木屋铸铁炉膛，炭火跳动更炽热", cost: 50, swatch: "#3E3A37" }
  ];

  const DECOR_SLOTS = [
    { key: "wallpaper", label: "墙面风格", items: WALLPAPERS },
    { key: "nest", label: "猫狗暖窝", items: NESTS },
    { key: "plant", label: "花架绿植", items: PLANTS },
    { key: "lamp", label: "晚安台灯", items: LAMPS },
    { key: "garland", label: "墙面挂饰", items: GARLANDS },
    { key: "fireplace", label: "暖炉款式", items: FIREPLACES }
  ];

  const CAT_BREEDS = {
    orange: {
      id: "orange", label: "橘团小猫", desc: "软萌大橘，自带暖洋洋太阳味",
      bodyHi: "#F4BD7E", body: "#E49C53", bodyDark: "#B96C2B",
      belly: "#FDF2DF", earInner: "#F3B6A5", eye: "#3C291B", stripe: "#AD6020", swatch: "#E6A15C"
    },
    ragdoll: {
      id: "ragdoll", label: "海双布偶", desc: "奶油长毛与清澈宝石蓝眼眸",
      bodyHi: "#FFFDF8", body: "#F4ECE0", bodyDark: "#7D6859",
      belly: "#FFFFFF", earInner: "#E1B8B2", eye: "#447FB5", stripe: "#867060", swatch: "#E7DAC8"
    },
    calico: {
      id: "calico", label: "三花招财", desc: "白底橘黑三色斑块，灵动又贴心",
      bodyHi: "#FFFDF8", body: "#F8F0E3", bodyDark: "#D98442",
      belly: "#FFFFFF", earInner: "#F1B7AA", eye: "#4B3A26", stripe: "#3F3530", swatch: "#F1C498"
    },
    silver: {
      id: "silver", label: "银渐层", desc: "圆滚滚雾银毛团与翡翠绿眼眸",
      bodyHi: "#EFF1F4", body: "#D2D6DC", bodyDark: "#8F96A2",
      belly: "#F9FAFB", earInner: "#E9BCC0", eye: "#4C8166", stripe: "#7E8591", swatch: "#C6CAD0"
    },
    tuxedo: {
      id: "tuxedo", label: "礼服奶牛", desc: "自带小领结既视感的俏皮黑猫",
      bodyHi: "#544E4B", body: "#3A3634", bodyDark: "#211E1D",
      belly: "#FBF7F1", earInner: "#D99C9A", eye: "#DAA045", stripe: "#1E1B1A", swatch: "#3A3634"
    }
  };

  const DOG_BREEDS = {
    shiba: {
      id: "shiba", label: "微笑柴犬", desc: "经典赤柴与豆豆眉，最会迎你回家",
      bodyHi: "#ECB173", body: "#D9914C", bodyDark: "#AB6527",
      belly: "#FEF6E7", earInner: "#F0BCA8", eye: "#2A1F17", swatch: "#DB9552"
    },
    corgi: {
      id: "corgi", label: "短腿柯基", desc: "雷达大耳朵与圆滚滚吐司屁股",
      bodyHi: "#EBAE71", body: "#D88B48", bodyDark: "#A96224",
      belly: "#FFFBF2", earInner: "#F3B6A6", eye: "#2E2119", swatch: "#E4A362"
    },
    golden: {
      id: "golden", label: "暖阳金毛", desc: "垂耳大暖男，永远温柔治愈",
      bodyHi: "#F4D395", body: "#E3B66A", bodyDark: "#B9873C",
      belly: "#FDF4DF", earInner: "#DCA97B", eye: "#332418", swatch: "#E6BC73"
    },
    bichon: {
      id: "bichon", label: "棉花比熊", desc: "圆蓬蓬的白色小云朵，超爱贴贴",
      bodyHi: "#FFFFFF", body: "#F7F3EC", bodyDark: "#D6CEC3",
      belly: "#FFFFFF", earInner: "#F1C4BE", eye: "#241D18", swatch: "#F5F0E8"
    },
    border: {
      id: "border", label: "灵气边牧", desc: "黑白经典花纹，聪明到会叼火漆信",
      bodyHi: "#524E4B", body: "#373432", bodyDark: "#1F1D1B",
      belly: "#FCF9F5", earInner: "#C89D96", eye: "#3B2B20", swatch: "#43403E"
    }
  };

  const PET_ACCESSORIES = [
    { id: "none", label: "自然原貌", cost: 0 },
    { id: "backpack", label: "串门小书包", cost: 0 },
    { id: "scarf_rose", label: "暖红针织围巾", cost: 35 },
    { id: "bow_fudan", label: "复旦蓝小领结", cost: 35 },
    { id: "straw_hat", label: "假日草帽", cost: 45 },
    { id: "crown_star", label: "星光小王冠", cost: 70 }
  ];

  const VISIT_GIFTS = {
    him: ["刚出炉的上海蝴蝶酥", "复旦江湾桂花乌龙茶包", "外滩晚风拍立得小卡", "一颗热乎乎的鲜肉月饼"],
    her: ["太原老陈醋蜂蜜软糖", "汾河夕阳手绘小卡片", "热腾腾的晋式奶香小点心", "一束太原暖阳郁金香"]
  };

  const DRINK_PRESETS = [
    { drink: "桂花乌龙", emoji: "🍵", color: "#D9A95B" },
    { drink: "热美式", emoji: "☕", color: "#6E4A35" },
    { drink: "热芋泥奶茶", emoji: "🧋", color: "#C5A8C7" },
    { drink: "温热鲜牛奶", emoji: "🥛", color: "#F6F1E6" },
    { drink: "肉桂热红酒", emoji: "🍷", color: "#9C4246" },
    { drink: "手打柠檬茶", emoji: "🍋", color: "#E6C762" }
  ];

  const NOTE_COLORS = {
    butter: { label: "奶油黄", bg: "#FDF2C8", border: "#E3CD88", pin: "#C45D4E" },
    blush: { label: "蜜桃粉", bg: "#FCE3DF", border: "#E5B6AE", pin: "#B68243" },
    sage: { label: "鼠尾草绿", bg: "#E4EFE2", border: "#B7CCB5", pin: "#C45D4E" },
    sky: { label: "晴空蓝", bg: "#E3EEF7", border: "#B4CCE0", pin: "#B68243" }
  };

  const PET_WHISPERS = {
    cat: {
      cozy: ["蜷在暖窝里听柴火轻响，呼噜呼噜～", "窗外的光正好落在胡须上 ✦", "今天也要记得多喝温水呀", "替你们守着客厅画框里的合影呢"],
      purring: ["呼噜呼噜…你的手心好暖呀 ♡", "被你这样慢慢顺毛好舒服 ✦", "踩奶中，今天幸福指数满分！"],
      loaf: ["揣好小手晒太阳，变成一条暖乎乎的面包 ✦", "安安静静陪着你～"],
      playful: ["差点就扑到羽毛逗猫棒啦！", "咻——地毯短跑冠军是我！"],
      sleepy: ["盘成小毛球盖被子睡啦… zZz", "等你忙完随时回来摸我哦"],
      look_up: ["哇！窗外有一颗从另一座城飞来的流星 ✦", "快许个早日重逢的愿望吧！"],
      excited: ["冻干小鱼干太香啦！喵呜 ✦", "吃饱喝足，去蹭蹭豆包～"],
      visiting: ["背好小书包，正替你奔赴另一座城 ✦"]
    },
    dog: {
      cozy: ["摇着尾巴等你推门回家 ✦", "刚刚嗅了嗅糯米，被它轻轻拍了爪爪", "无论隔了多少公里，我都在暖窝等你", "今天也要开开心心的呀！"],
      purring: ["汪呜～挠下巴最舒服啦 ♡", "尾巴已经摇成小螺旋桨！", "好温暖呀，想一直挨着你们"],
      playful: ["网球叼回来啦！再抛一次！", "蹦蹦跳跳，暖意满满 ✦"],
      sleepy: ["靠在糯米身边团成球一起打呼噜… zZz", "替你们乖乖守着温馨小屋呢"],
      look_up: ["汪！天上有星星划过去啦 ✦", "是不是另一半在想你呀？"],
      excited: ["肉骨头真香！谢谢投喂 ✦", "汪！收到思念星啦！"],
      visiting: ["叼着伴手礼坐高铁去串门啦 ✦"]
    }
  };

  function getWallpaper(id) {
    return WALLPAPERS.find((w) => w.id === id) || WALLPAPERS[0];
  }

  function getBeijingNow() {
    return new Date(Date.now() + 8 * 3600 * 1000);
  }

  function getBeijingHour() {
    const d = getBeijingNow();
    return d.getUTCHours() + d.getUTCMinutes() / 60;
  }

  function getSkyPhase(forceNight = false) {
    if (forceNight) return "night";
    const h = getBeijingHour();
    if (h >= 6 && h < 9) return "dawn";
    if (h >= 9 && h < 16.5) return "day";
    if (h >= 16.5 && h < 19.2) return "dusk";
    return "night";
  }

  function detectCottageFestival(profile, reunions) {
    const d = getBeijingNow();
    const today = d.toISOString().slice(0, 10);
    const mmdd = today.slice(5);
    const m = d.getUTCMonth() + 1;
    const day = d.getUTCDate();

    const activeReu = (reunions || []).find(
      (r) => r.status === "active" || (r.status === "planned" && r.startDate === today)
    );
    if (activeReu) return { id: "reunion_day", label: "✦ 今日重逢日 · 小屋为你撒金花" };
    if (profile?.startDate && profile.startDate.slice(5) === mmdd) {
      return { id: "anniversary", label: "✦ 纪念日快乐 · 愿岁岁年年" };
    }
    if (m === 12 && day >= 18 && day <= 27) return { id: "winter_holiday", label: "❄ 冬日暖居季" };
    if ((m === 1 && day >= 20) || (m === 2 && day <= 18)) return { id: "spring_festival", label: "🏮 新春灯火暖居" };
    return { id: "none", label: "" };
  }

  function buildAccessorySvg(accId, species, isVisiting, pose) {
    const activeAcc = isVisiting ? "backpack" : accId || "none";
    if (activeAcc === "none" || pose === "curled_sleep") return "";
    if (activeAcc === "scarf_rose") {
      return `
        <g class="wn-pet-acc">
          <path d="M 38 68 Q 56 76 74 68 Q 76 74 72 77 Q 56 83 40 77 Q 36 74 38 68 Z" fill="#C45B4C" stroke="#8F3B2F" stroke-width="1.1"/>
          <path d="M 62 74 L 68 89 Q 64 91 59 88 L 56 76 Z" fill="#D56C5C" stroke="#8F3B2F" stroke-width="1"/>
          <line x1="60" y1="84" x2="66" y2="83" stroke="#FAE5D3" stroke-width="1.2" opacity="0.75"/>
        </g>`;
    }
    if (activeAcc === "bow_fudan") {
      return `
        <g class="wn-pet-acc" transform="translate(56, 73)">
          <path d="M 0 0 L -11 -5 L -10 6 Z" fill="#235182" stroke="#16365A" stroke-width="1"/>
          <path d="M 0 0 L 11 -5 L 10 6 Z" fill="#235182" stroke="#16365A" stroke-width="1"/>
          <circle cx="0" cy="0.5" r="3.2" fill="#3C74B0" stroke="#16365A" stroke-width="1"/>
        </g>`;
    }
    if (activeAcc === "straw_hat") {
      const y = species === "dog" ? 18 : 20;
      return `
        <g class="wn-pet-acc" transform="translate(56, ${y})">
          <ellipse cx="0" cy="7" rx="22" ry="5.5" fill="#EAD093" stroke="#B68B46" stroke-width="1.1"/>
          <path d="M -12 6 C -11 -5 11 -5 12 6 Z" fill="#F2DCA3" stroke="#B68B46" stroke-width="1.1"/>
          <path d="M -11.5 4.5 Q 0 7.5 11.5 4.5" fill="none" stroke="#C45B4C" stroke-width="2.6" stroke-linecap="round"/>
        </g>`;
    }
    if (activeAcc === "crown_star") {
      const y = species === "dog" ? 15 : 17;
      return `
        <g class="wn-pet-acc" transform="translate(56, ${y})">
          <path d="M -10 8 L -12 -2 L -4 3 L 0 -5 L 4 3 L 12 -2 L 10 8 Z" fill="#ECBF5D" stroke="#B47F2D" stroke-width="1.1" stroke-linejoin="round"/>
          <circle cx="0" cy="-5" r="2" fill="#FFF8DC"/>
          <circle cx="-12" cy="-2" r="1.5" fill="#FFF8DC"/>
          <circle cx="12" cy="-2" r="1.5" fill="#FFF8DC"/>
        </g>`;
    }
    if (activeAcc === "backpack") {
      return `
        <g class="wn-pet-acc" transform="translate(75, 67)">
          <rect x="-8" y="-7" width="16" height="17" rx="5" fill="#C97352" stroke="#87452C" stroke-width="1.1"/>
          <path d="M -7 -1 Q 0 3 7 -1" fill="none" stroke="#F8E2C8" stroke-width="1.4"/>
          <circle cx="0" cy="2" r="1.8" fill="#F6D28D"/>
        </g>`;
    }
    return "";
  }

  /* ==================== MULTI-POSE PAINTERLY CAT SVG ==================== */
  function buildCatSvg(pet, opts = {}) {
    const b = CAT_BREEDS[pet?.breed] || CAT_BREEDS.orange;
    const rawPose = opts.pose || pet?.mood || "cozy";
    const pose = rawPose === "sleepy" ? "curled_sleep" : rawPose;
    const isVisiting = Boolean(pet?.visit?.active) || pose === "visiting";
    const warmRim = Boolean(opts.warmRim);
    const gid = `cg_${b.id}_${pose}`;
    const rimStroke = warmRim ? "rgba(255, 206, 134, 0.55)" : "none";

    // Pose 1: Curled Cinnamon-Roll Sleeping Ball!
    if (pose === "curled_sleep") {
      return `
        <svg class="wn-pet-svg is-cat is-sleepy" viewBox="0 0 112 108" aria-hidden="true">
          <defs>
            <radialGradient id="${gid}" cx="42%" cy="35%" r="65%">
              <stop offset="0%" stop-color="${b.bodyHi}"/>
              <stop offset="68%" stop-color="${b.body}"/>
              <stop offset="100%" stop-color="${b.bodyDark}"/>
            </radialGradient>
          </defs>
          <ellipse cx="56" cy="95" rx="34" ry="7.5" fill="rgba(48, 28, 12, 0.16)"/>
          <g class="wn-pet-body">
            <!-- Curled Torso -->
            <ellipse cx="58" cy="79" rx="30" ry="18" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            ${warmRim ? `<path d="M 32 72 Q 56 58 84 72" fill="none" stroke="${rimStroke}" stroke-width="2" stroke-linecap="round"/>` : ""}
            <!-- Snuggled Head Resting on Paws -->
            <path d="M 32 66 L 28 52 L 42 58 Z" fill="${b.bodyDark}" stroke="${b.bodyDark}" stroke-width="1"/>
            <path d="M 55 62 L 60 50 L 46 56 Z" fill="${b.bodyDark}" stroke="${b.bodyDark}" stroke-width="1"/>
            <ellipse cx="44" cy="74" rx="18" ry="14" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.1"/>
            <path d="M 35 74 Q 38 77 41 74 M 48 74 Q 51 77 54 74" fill="none" stroke="#3B2A20" stroke-width="1.8" stroke-linecap="round"/>
            <ellipse cx="33" cy="77" rx="3.4" ry="1.9" fill="#EA9085" opacity="0.45"/>
            <ellipse cx="55" cy="77" rx="3.4" ry="1.9" fill="#EA9085" opacity="0.45"/>
            <polygon points="44.5,79 42.6,77 46.4,77" fill="#E48D88"/>
            <!-- Tail Wrapped Warmly Around Front -->
            <path d="M 85 83 C 82 94 56 96 42 90" fill="none" stroke="${b.bodyDark}" stroke-width="7.5" stroke-linecap="round"/>
          </g>
          <text x="74" y="48" font-size="11.5" fill="#C49A68" font-family="Georgia, serif" class="wn-pet-zzz">zZz</text>
        </svg>`;
    }

    const isHappy = pose === "purring" || pose === "excited" || pose === "playful";
    const isLoaf = pose === "loaf";
    const isLookUp = pose === "look_up";
    const isWalk = pose === "walk";
    const eyeDy = isLookUp ? -2.2 : 0;

    const pattern =
      b.id === "orange"
        ? `<path d="M 48 28 L 50 35 M 56 26 L 56 34 M 64 28 L 62 35" stroke="${b.stripe}" stroke-width="2" stroke-linecap="round" opacity="0.72"/>
           <path d="M 35 79 Q 42 76 47 79 M 65 79 Q 72 76 77 79" stroke="${b.stripe}" stroke-width="1.9" stroke-linecap="round" opacity="0.52"/>`
        : b.id === "ragdoll"
          ? `<path d="M 34 38 C 36 30 47 32 51 43 C 46 49 35 48 34 38 Z" fill="${b.bodyDark}" opacity="0.52"/>
             <path d="M 78 38 C 76 30 65 32 61 43 C 66 49 77 48 78 38 Z" fill="${b.bodyDark}" opacity="0.52"/>`
          : b.id === "calico"
            ? `<ellipse cx="42" cy="34" rx="11" ry="8" fill="#DF8D4A" opacity="0.88"/>
               <ellipse cx="70" cy="36" rx="9" ry="7" fill="#3D3430" opacity="0.82"/>
               <ellipse cx="72" cy="78" rx="9" ry="7" fill="#DF8D4A" opacity="0.75"/>`
            : b.id === "silver"
              ? `<path d="M 50 28 L 52 34 M 56 27 L 56 34 M 62 28 L 60 34" stroke="${b.stripe}" stroke-width="1.5" stroke-linecap="round" opacity="0.58"/>`
              : `<ellipse cx="56" cy="56" rx="13" ry="9" fill="${b.belly}"/>`;

    const eyes = isHappy
      ? `<path d="M 41 49 Q 46 43.5 51 49" fill="none" stroke="#3B2A20" stroke-width="2.2" stroke-linecap="round"/>
         <path d="M 61 49 Q 66 43.5 71 49" fill="none" stroke="#3B2A20" stroke-width="2.2" stroke-linecap="round"/>`
      : isLoaf
        ? `<path d="M 42 48 Q 46 50.5 50 48" fill="none" stroke="#3B2A20" stroke-width="2" stroke-linecap="round"/>
           <path d="M 62 48 Q 66 50.5 70 48" fill="none" stroke="#3B2A20" stroke-width="2" stroke-linecap="round"/>`
        : `<g class="wn-pet-eyes">
             <ellipse cx="46" cy="${48 + eyeDy}" rx="3.9" ry="4.5" fill="${b.eye}"/>
             <circle cx="47.3" cy="${46.2 + eyeDy}" r="1.45" fill="#FFFFFF"/>
             <circle cx="44.8" cy="${49.6 + eyeDy}" r="0.7" fill="rgba(255,255,255,0.6)"/>
             <ellipse cx="66" cy="${48 + eyeDy}" rx="3.9" ry="4.5" fill="${b.eye}"/>
             <circle cx="67.3" cy="${46.2 + eyeDy}" r="1.45" fill="#FFFFFF"/>
             <circle cx="64.8" cy="${49.6 + eyeDy}" r="0.7" fill="rgba(255,255,255,0.6)"/>
           </g>`;

    const paws = isLoaf
      ? `<ellipse cx="47" cy="91" rx="7.5" ry="3.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
         <ellipse cx="65" cy="91" rx="7.5" ry="3.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>`
      : `<ellipse class="${isWalk ? "wn-paw-l" : ""}" cx="43" cy="92" rx="6.5" ry="4.2" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
         <ellipse class="${isWalk ? "wn-paw-r" : ""}" cx="69" cy="92" rx="6.5" ry="4.2" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>`;

    return `
      <svg class="wn-pet-svg is-cat is-${pose}" viewBox="0 0 112 108" aria-hidden="true">
        <defs>
          <radialGradient id="${gid}" cx="42%" cy="32%" r="68%">
            <stop offset="0%" stop-color="${b.bodyHi}"/>
            <stop offset="68%" stop-color="${b.body}"/>
            <stop offset="100%" stop-color="${b.bodyDark}"/>
          </radialGradient>
        </defs>
        <ellipse cx="56" cy="96" rx="${isLoaf ? 31 : 27}" ry="6.5" fill="rgba(48, 28, 12, 0.16)"/>
        <path class="wn-pet-tail" d="M 78 82 C 98 80 104 61 93 52 C 88 48 84 54 88 59 C 93 65 86 73 75 74"
              fill="none" stroke="${b.bodyDark}" stroke-width="7.2" stroke-linecap="round"/>
        <g class="wn-pet-body">
          <ellipse cx="56" cy="${isLoaf ? 80 : 77}" rx="${isLoaf ? 29 : 25}" ry="${isLoaf ? 17 : 20}" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
          <ellipse cx="56" cy="80" rx="14" ry="13" fill="${b.belly}" opacity="0.92"/>
          ${paws}
          <g class="wn-pet-ears">
            <path d="M 34 38 L 30 18 L 47 28 Z" fill="${b.bodyDark}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>
            <path d="M 35 35 L 33 22 L 44 29 Z" fill="${b.earInner}"/>
            <path d="M 78 38 L 82 18 L 65 28 Z" fill="${b.bodyDark}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>
            <path d="M 77 35 L 79 22 L 68 29 Z" fill="${b.earInner}"/>
          </g>
          <!-- Fluffy Head with Cheek Tufts -->
          <path d="M 32 47 C 31 32 43 26 56 26 C 69 26 81 32 80 47 C 82 52 78 58 72 62 C 66 66 46 66 40 62 C 34 58 30 52 32 47 Z"
                fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
          ${warmRim ? `<path d="M 34 40 C 37 29 52 26 68 29" fill="none" stroke="${rimStroke}" stroke-width="1.8" stroke-linecap="round"/>` : ""}
          ${pattern}
          <ellipse cx="38" cy="53" rx="4.6" ry="2.5" fill="#EB9085" opacity="${isHappy ? "0.58" : "0.32"}"/>
          <ellipse cx="74" cy="53" rx="4.6" ry="2.5" fill="#EB9085" opacity="${isHappy ? "0.58" : "0.32"}"/>
          ${eyes}
          <polygon points="56,54.8 53.6,52.2 58.4,52.2" fill="#E48D88"/>
          <path d="M 51.5 56.5 Q 54 59 56 56.5 Q 58 59 60.5 56.5" fill="none" stroke="#4D3729" stroke-width="1.45" stroke-linecap="round"/>
          <g stroke="#7A5F49" stroke-width="1" stroke-linecap="round" opacity="0.52">
            <line x1="25" y1="50" x2="35" y2="51"/><line x1="26" y1="55" x2="35" y2="54.5"/>
            <line x1="87" y1="50" x2="77" y2="51"/><line x1="86" y1="55" x2="77" y2="54.5"/>
          </g>
          ${buildAccessorySvg(pet?.accessory, "cat", isVisiting, pose)}
        </g>
      </svg>`;
  }

  /* ==================== MULTI-POSE PAINTERLY DOG SVG ==================== */
  function buildDogSvg(pet, opts = {}) {
    const b = DOG_BREEDS[pet?.breed] || DOG_BREEDS.shiba;
    const rawPose = opts.pose || pet?.mood || "cozy";
    const pose = rawPose === "sleepy" ? "curled_sleep" : rawPose;
    const isVisiting = Boolean(pet?.visit?.active) || pose === "visiting";
    const holdingMail = Boolean(opts.holdingMail) && pose !== "curled_sleep";
    const reunionSoon = Boolean(opts.reunionSoon);
    const warmRim = Boolean(opts.warmRim);
    const gid = `dg_${b.id}_${pose}`;
    const rimStroke = warmRim ? "rgba(255, 206, 134, 0.55)" : "none";

    if (pose === "curled_sleep") {
      return `
        <svg class="wn-pet-svg is-dog is-sleepy" viewBox="0 0 112 108" aria-hidden="true">
          <defs>
            <radialGradient id="${gid}" cx="45%" cy="35%" r="65%">
              <stop offset="0%" stop-color="${b.bodyHi}"/>
              <stop offset="68%" stop-color="${b.body}"/>
              <stop offset="100%" stop-color="${b.bodyDark}"/>
            </radialGradient>
          </defs>
          <ellipse cx="56" cy="95" rx="35" ry="7.5" fill="rgba(48, 28, 12, 0.16)"/>
          <g class="wn-pet-body">
            <ellipse cx="55" cy="79" rx="31" ry="18" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            ${warmRim ? `<path d="M 30 72 Q 55 58 82 72" fill="none" stroke="${rimStroke}" stroke-width="2" stroke-linecap="round"/>` : ""}
            <path d="M 56 62 L 61 48 L 69 59 Z M 74 63 L 83 52 L 80 66 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1"/>
            <ellipse cx="69" cy="74" rx="18" ry="14" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.1"/>
            <ellipse cx="69" cy="79" rx="12" ry="7" fill="${b.belly}" opacity="0.92"/>
            <path d="M 59 73 Q 62 76 65 73 M 72 73 Q 75 76 78 73" fill="none" stroke="#2D2018" stroke-width="1.8" stroke-linecap="round"/>
            <ellipse cx="69" cy="78" rx="3.1" ry="2.2" fill="#2E221B"/>
            <path d="M 27 81 C 28 93 52 96 64 90" fill="none" stroke="${b.body}" stroke-width="8" stroke-linecap="round"/>
          </g>
          <text x="82" y="46" font-size="11.5" fill="#C49A68" font-family="Georgia, serif" class="wn-pet-zzz">zZz</text>
        </svg>`;
    }

    const isHappy = pose === "purring" || pose === "excited" || pose === "playful";
    const isLookUp = pose === "look_up";
    const isWalk = pose === "walk";
    const eyeDy = isLookUp ? -2.2 : 0;

    const ears =
      b.id === "golden" || b.id === "bichon"
        ? `<ellipse cx="31" cy="46" rx="8" ry="14" transform="rotate(14 31 46)" fill="${b.bodyDark}" stroke="${b.bodyDark}" stroke-width="1"/>
           <ellipse cx="81" cy="46" rx="8" ry="14" transform="rotate(-14 81 46)" fill="${b.bodyDark}" stroke="${b.bodyDark}" stroke-width="1"/>`
        : b.id === "corgi"
          ? `<path d="M 34 36 L 22 14 L 47 26 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.2" stroke-linejoin="round"/>
             <path d="M 34 33 L 26 19 L 44 27 Z" fill="${b.earInner}"/>
             <path d="M 78 36 L 90 14 L 65 26 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.2" stroke-linejoin="round"/>
             <path d="M 78 33 L 86 19 L 68 27 Z" fill="${b.earInner}"/>`
          : `<path d="M 35 37 L 29 17 L 48 27 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.2" stroke-linejoin="round"/>
             <path d="M 36 34 L 32 22 L 45 28 Z" fill="${b.earInner}"/>
             <path d="M 77 37 L 83 17 L 64 27 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.2" stroke-linejoin="round"/>
             <path d="M 76 34 L 80 22 L 67 28 Z" fill="${b.earInner}"/>`;

    const faceMask =
      b.id === "shiba" || b.id === "corgi"
        ? `<path d="M 34 48 C 36 42 46 42 52 47 C 54 49 58 49 60 47 C 66 42 76 42 78 48 C 78 60 68 65 56 65 C 44 65 34 60 34 48 Z" fill="${b.belly}"/>
           <ellipse cx="47" cy="39" rx="2.4" ry="1.4" fill="${b.belly}" opacity="0.92"/>
           <ellipse cx="65" cy="39" rx="2.4" ry="1.4" fill="${b.belly}" opacity="0.92"/>`
        : b.id === "border"
          ? `<path d="M 52 26 L 60 26 L 64 62 L 48 62 Z" fill="${b.belly}"/>
             <ellipse cx="56" cy="56" rx="15" ry="9" fill="${b.belly}"/>`
          : `<ellipse cx="56" cy="55" rx="14" ry="9" fill="${b.belly}" opacity="0.88"/>`;

    const eyes = isHappy
      ? `<path d="M 41 48 Q 46 42.5 51 48" fill="none" stroke="#2D2018" stroke-width="2.2" stroke-linecap="round"/>
         <path d="M 61 48 Q 66 42.5 71 48" fill="none" stroke="#2D2018" stroke-width="2.2" stroke-linecap="round"/>`
      : `<g class="wn-pet-eyes">
           <circle cx="46" cy="${47 + eyeDy}" r="3.7" fill="${b.eye}"/>
           <circle cx="47.2" cy="${45.5 + eyeDy}" r="1.35" fill="#FFFFFF"/>
           <circle cx="66" cy="${47 + eyeDy}" r="3.7" fill="${b.eye}"/>
           <circle cx="67.2" cy="${45.5 + eyeDy}" r="1.35" fill="#FFFFFF"/>
         </g>`;

    const tongue = isHappy && !holdingMail ? `<path d="M 53.5 58 Q 56 64.5 58.5 58 Z" fill="#EB8585"/>` : "";
    const mailSvg = holdingMail
      ? `<g transform="translate(56, 61) rotate(-8)">
           <rect x="-11" y="-6" width="22" height="14" rx="2.5" fill="#FFFBF2" stroke="#B68243" stroke-width="1.1"/>
           <path d="M -10 -5 L 0 2 L 10 -5" fill="none" stroke="#C59A5B" stroke-width="1"/>
           <circle cx="0" cy="2" r="2.8" fill="#B84B3E"/>
         </g>`
      : "";
    const suitcaseSvg = reunionSoon
      ? `<g transform="translate(92, 82)">
           <rect x="-9" y="-10" width="18" height="14" rx="3" fill="#A86545" stroke="#6E3D26" stroke-width="1.2"/>
           <path d="M -4 -10 L -4 -14 L 4 -14 L 4 -10" fill="none" stroke="#6E3D26" stroke-width="1.3"/>
           <line x1="-9" y1="-3" x2="9" y2="-3" stroke="#E8C27A" stroke-width="1.5"/>
         </g>`
      : "";

    return `
      <svg class="wn-pet-svg is-dog is-${pose}" viewBox="0 0 112 108" aria-hidden="true">
        <defs>
          <radialGradient id="${gid}" cx="45%" cy="32%" r="68%">
            <stop offset="0%" stop-color="${b.bodyHi}"/>
            <stop offset="68%" stop-color="${b.body}"/>
            <stop offset="100%" stop-color="${b.bodyDark}"/>
          </radialGradient>
        </defs>
        <ellipse cx="56" cy="96" rx="29" ry="6.5" fill="rgba(48, 28, 12, 0.16)"/>
        <path class="wn-pet-tail-dog" d="M 79 80 C 95 76 99 62 91 55" fill="none" stroke="${b.body}" stroke-width="8" stroke-linecap="round"/>
        <g class="wn-pet-body">
          <ellipse cx="56" cy="77" rx="26" ry="20" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
          <ellipse cx="56" cy="79" rx="15" ry="14" fill="${b.belly}" opacity="0.95"/>
          <ellipse class="${isWalk ? "wn-paw-l" : ""}" cx="42" cy="92" rx="6.8" ry="4.4" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
          <ellipse class="${isWalk ? "wn-paw-r" : ""}" cx="70" cy="92" rx="6.8" ry="4.4" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
          <g class="wn-pet-ears">${ears}</g>
          <ellipse cx="56" cy="46" rx="24" ry="20.5" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
          ${warmRim ? `<path d="M 38 30 C 48 24 68 25 76 34" fill="none" stroke="${rimStroke}" stroke-width="1.8" stroke-linecap="round"/>` : ""}
          ${faceMask}
          <ellipse cx="38" cy="54" rx="4.5" ry="2.4" fill="#EB9286" opacity="${isHappy ? "0.56" : "0.28"}"/>
          <ellipse cx="74" cy="54" rx="4.5" ry="2.4" fill="#EB9286" opacity="${isHappy ? "0.56" : "0.28"}"/>
          ${eyes}
          <ellipse cx="56" cy="53" rx="3.8" ry="2.8" fill="#2E221B"/>
          <path d="M 50.5 56.5 Q 53.5 59.5 56 56.5 Q 58.5 59.5 61.5 56.5" fill="none" stroke="#3B2B22" stroke-width="1.45" stroke-linecap="round"/>
          ${tongue}
          ${mailSvg}
          ${buildAccessorySvg(pet?.accessory, "dog", isVisiting, pose)}
        </g>
        ${suitcaseSvg}
      </svg>`;
  }

  function buildNestSvg(nestId) {
    if (nestId === "vintage_trunk") {
      return `
        <g class="wn-nest-art">
          <ellipse cx="600" cy="552" rx="158" ry="28" fill="rgba(42, 24, 10, 0.22)"/>
          <rect x="462" y="476" width="276" height="72" rx="18" fill="url(#wnTrunkGrad)" stroke="#5A341F" stroke-width="1.8"/>
          <rect x="476" y="485" width="248" height="48" rx="14" fill="#FAF0E2" stroke="#D9C1A0" stroke-width="1.4"/>
          <rect x="510" y="476" width="14" height="72" fill="#BE8A48" opacity="0.78"/>
          <rect x="676" y="476" width="14" height="72" fill="#BE8A48" opacity="0.78"/>
          <rect x="582" y="538" width="36" height="10" rx="4" fill="#DCAD62"/>
          <text x="600" y="535" text-anchor="middle" font-size="9" fill="#F2D49C" font-family="ui-monospace, monospace" letter-spacing="2">SH ⇄ TY</text>
        </g>`;
    }
    if (nestId === "rattan_cabin") {
      return `
        <g class="wn-nest-art">
          <ellipse cx="600" cy="555" rx="156" ry="27" fill="rgba(42, 24, 10, 0.2)"/>
          <path d="M 454 510 C 454 472 746 472 746 510 C 746 550 698 558 600 558 C 502 558 454 550 454 510 Z"
                fill="#C89861" stroke="#8F6335" stroke-width="1.8"/>
          <ellipse cx="600" cy="508" rx="126" ry="28" fill="#F5E7D0" stroke="#C8A67B" stroke-width="1.4"/>
          <path d="M 476 524 Q 600 546 724 524 M 484 536 Q 600 556 716 536" fill="none" stroke="#966838" stroke-width="1.3" opacity="0.55"/>
        </g>`;
    }
    if (nestId === "berry_plush") {
      return `
        <g class="wn-nest-art">
          <ellipse cx="600" cy="555" rx="156" ry="27" fill="rgba(104, 44, 38, 0.18)"/>
          <path d="M 456 512 C 456 472 744 472 744 512 C 744 550 694 558 600 558 C 506 558 456 550 456 512 Z"
                fill="#E39B92" stroke="#B66B62" stroke-width="1.8"/>
          <ellipse cx="600" cy="508" rx="124" ry="27" fill="#FFF5EE" stroke="#E5B6AE" stroke-width="1.4"/>
          <circle cx="500" cy="528" r="2.2" fill="#FFF3EC" opacity="0.78"/>
          <circle cx="548" cy="540" r="2.2" fill="#FFF3EC" opacity="0.78"/>
          <circle cx="652" cy="540" r="2.2" fill="#FFF3EC" opacity="0.78"/>
          <circle cx="700" cy="528" r="2.2" fill="#FFF3EC" opacity="0.78"/>
        </g>`;
    }
    return `
      <g class="wn-nest-art">
        <ellipse cx="600" cy="555" rx="158" ry="27" fill="rgba(42, 24, 10, 0.18)"/>
        <path d="M 452 512 C 452 470 748 470 748 512 C 748 552 696 558 600 558 C 504 558 452 552 452 512 Z"
              fill="url(#wnCloudNestGrad)" stroke="#CEB79A" stroke-width="1.8"/>
        <ellipse cx="600" cy="507" rx="126" ry="27" fill="#FFFBF4" stroke="#DEC9AC" stroke-width="1.3"/>
        <path d="M 472 528 Q 530 544 600 544 Q 670 544 728 528" fill="none" stroke="#CEB79A" stroke-width="1.4" stroke-dasharray="6 5" opacity="0.68"/>
      </g>`;
  }

  function buildPlantSvg(plantId, stage = 2) {
    const s = Math.max(1, Math.min(5, Number(stage) || 2));
    const pot = `
      <ellipse cx="38" cy="92" rx="16" ry="3.5" fill="rgba(54,34,18,0.16)"/>
      <path d="M 22 68 L 54 68 L 49 92 L 27 92 Z" fill="#C97B5D" stroke="#965137" stroke-width="1.3"/>
      <path d="M 24 69 L 33 69 L 31 91 L 27 91 Z" fill="rgba(255,232,214,0.22)"/>
      <rect x="19" y="62" width="38" height="7" rx="3" fill="#DB8F70" stroke="#965137" stroke-width="1.2"/>`;

    let foliage = "";
    if (plantId === "monstera") {
      foliage = `
        <path d="M 38 62 Q 36 44 26 36" fill="none" stroke="#4A7558" stroke-width="2.2" stroke-linecap="round"/>
        <ellipse cx="22" cy="33" rx="11" ry="8" transform="rotate(-24 22 33)" fill="#5E9270"/>
        ${s >= 2 ? `<path d="M 38 62 Q 42 42 52 34" fill="none" stroke="#4A7558" stroke-width="2.2" stroke-linecap="round"/>
        <ellipse cx="55" cy="31" rx="12" ry="8.5" transform="rotate(22 55 31)" fill="#4E8160"/>` : ""}
        ${s >= 3 ? `<path d="M 38 62 Q 38 35 38 22" fill="none" stroke="#4A7558" stroke-width="2.2" stroke-linecap="round"/>
        <ellipse cx="38" cy="18" rx="12" ry="9" fill="#6AA17C"/>` : ""}`;
    } else if (plantId === "osmanthus") {
      foliage = `
        <path d="M 38 62 Q 36 40 24 26 M 38 56 Q 44 38 54 24 M 38 50 L 39 18" fill="none" stroke="#7A5A3A" stroke-width="2" stroke-linecap="round"/>
        <ellipse cx="23" cy="30" rx="6" ry="3.5" transform="rotate(-30 23 30)" fill="#5C8565"/>
        <ellipse cx="53" cy="28" rx="6" ry="3.5" transform="rotate(28 53 28)" fill="#5C8565"/>
        ${s >= 2 ? `<circle cx="30" cy="24" r="3" fill="#E6B24C"/><circle cx="34" cy="20" r="2.6" fill="#F2CA6B"/>` : ""}
        ${s >= 3 ? `<circle cx="46" cy="22" r="3" fill="#E6B24C"/><circle cx="39" cy="15" r="3.2" fill="#F5D37B"/>` : ""}
        ${s >= 4 ? `<circle cx="22" cy="20" r="2.8" fill="#F2CA6B"/><circle cx="54" cy="18" r="2.8" fill="#E6B24C"/>` : ""}`;
    } else if (plantId === "sakura") {
      foliage = `
        <path d="M 38 62 Q 35 40 22 24 M 38 54 Q 44 36 56 22 M 38 48 L 38 16" fill="none" stroke="#785347" stroke-width="2" stroke-linecap="round"/>
        ${s >= 1 ? `<circle cx="38" cy="16" r="4.5" fill="#F6C1CE"/><circle cx="38" cy="16" r="1.5" fill="#D9728C"/>` : ""}
        ${s >= 2 ? `<circle cx="24" cy="26" r="4.5" fill="#F8CCD7"/><circle cx="52" cy="26" r="4.2" fill="#F4B6C6"/>` : ""}
        ${s >= 3 ? `<circle cx="31" cy="20" r="4" fill="#FAD8E0"/><circle cx="46" cy="18" r="4.2" fill="#F6C1CE"/>` : ""}
        ${s >= 4 ? `<circle cx="18" cy="20" r="3.5" fill="#F8CCD7"/><circle cx="58" cy="20" r="3.6" fill="#FAD8E0"/>` : ""}`;
    } else {
      foliage = `
        <path d="M 38 62 Q 28 46 24 38" fill="none" stroke="#5A8667" stroke-width="3" stroke-linecap="round"/>
        <path d="M 38 62 Q 48 46 52 38" fill="none" stroke="#5A8667" stroke-width="3" stroke-linecap="round"/>
        <path d="M 38 62 L 38 28" fill="none" stroke="#4D785B" stroke-width="2.4" stroke-linecap="round"/>
        ${s >= 2 ? `<path d="M 31 28 C 31 18 45 18 45 28 C 45 34 31 34 31 28 Z" fill="#E4887A"/>` : `<ellipse cx="38" cy="28" rx="4" ry="6" fill="#6D9B79"/>`}
        ${s >= 3 ? `<path d="M 22 36 C 22 28 32 28 32 36 C 32 40 22 40 22 36 Z" fill="#F0B19E"/>` : ""}
        ${s >= 4 ? `<path d="M 44 36 C 44 28 54 28 54 36 C 54 40 44 40 44 36 Z" fill="#E89A8A"/>` : ""}`;
    }
    return `<svg viewBox="0 0 76 96" class="wn-plant-svg" aria-hidden="true">${foliage}${pot}</svg>`;
  }

  function buildSouvenirSvg(souvenir, idx) {
    const x = 18 + idx * 34;
    const icon = souvenir?.icon || "globe";
    if (icon === "pine") {
      return `<g transform="translate(${x}, 0)"><rect x="2" y="22" width="16" height="8" rx="2" fill="#8C5E44"/><circle cx="10" cy="14" r="7" fill="#557D5D"/><circle cx="15" cy="16" r="5" fill="#466B4E"/><title>${souvenir.name}</title></g>`;
    }
    if (icon === "lamp") {
      return `<g transform="translate(${x}, 0)"><rect x="7" y="24" width="6" height="6" rx="1" fill="#B88746"/><path d="M 4 20 L 16 20 L 13 11 L 7 11 Z" fill="#F7DFAD" stroke="#B88746" stroke-width="1"/><title>${souvenir.name}</title></g>`;
    }
    if (icon === "tea") {
      return `<g transform="translate(${x}, 0)"><path d="M 4 18 L 16 18 L 14 29 L 6 29 Z" fill="#8FB3A8" stroke="#5A8075" stroke-width="1"/><title>${souvenir.name}</title></g>`;
    }
    if (icon === "shell") {
      return `<g transform="translate(${x}, 0)"><circle cx="10" cy="21" r="7" fill="#F1D4BF" stroke="#C5926E" stroke-width="1"/><path d="M 10 14 L 10 28 M 5 17 L 15 25" stroke="#C5926E" stroke-width="0.9"/><title>${souvenir.name}</title></g>`;
    }
    return `<g transform="translate(${x}, 0)"><rect x="5" y="25" width="10" height="5" rx="1.5" fill="#9E6E46"/><circle cx="10" cy="18" r="7" fill="rgba(214,234,244,0.85)" stroke="#B68243" stroke-width="1"/><circle cx="10" cy="18" r="2" fill="#E89D7A"/><title>${souvenir?.name || "旅行纪念"}</title></g>`;
  }

  /* ==================== FIRST-PERSON PET DAILY DIARY GENERATOR ==================== */
  function buildPetDailyDiary(state) {
    const p = state.profile;
    const cat = (state.pets || []).find((x) => x.species === "cat") || { name: "糯米" };
    const dog = (state.pets || []).find((x) => x.species === "dog") || { name: "豆包" };
    const himName = p?.him?.name || "振国";
    const herName = p?.her?.name || "娜娜";
    const himCity = p?.him?.city || "上海";
    const herCity = p?.her?.city || "太原";
    const hw = state.twinWeather?.him;
    const rw = state.twinWeather?.her;
    const entries = [];

    if (hw && rw) {
      const snowNote = String(rw.label || "").includes("雪") || Number(rw.tempC) <= 2
        ? `${herCity}窗外正飘着雪（${rw.tempC}°C），我和${dog.name}赶紧把壁炉烤得暖烘烘的，帮${himName}叮嘱${herName}多穿一件毛衣。`
        : `今天${himCity}${hw.label} ${hw.tempC ?? ""}°C，${herCity}${rw.label} ${rw.tempC ?? ""}°C，同一片光影斜斜铺在我们俩的暖窝上。`;
      entries.push({ author: `🐱 ${cat.name}的窗台观察`, text: snowNote });
    }
    const cups = state.cottageV2?.cups;
    if (cups?.bothSteaming) {
      entries.push({
        author: `🐶 ${dog.name}的茶几速记`,
        text: `茶几上同时冒起了「${cups.him.drink}」和「${cups.her.drink}」的热气，两只杯子轻轻叮了一下，我高兴得转了三圈！`
      });
    } else if (cups?.him?.steaming || cups?.her?.steaming) {
      const who = cups.him.steaming ? himName : herName;
      const drink = cups.him.steaming ? cups.him.drink : cups.her.drink;
      entries.push({
        author: `🐶 ${dog.name}的小期待`,
        text: `${who}刚在茶几倒了一杯「${drink}」，我蹲在旁边守着杯子，等另一半也来碰个杯 ✦`
      });
    }
    if (state.home?.goodnight?.active) {
      const by = state.home.goodnight.by === "him" ? himName : herName;
      entries.push({
        author: `🐱 ${cat.name}的睡前呢喃`,
        text: `${by}点亮了晚安小夜灯，屋里软绵绵的。我把毛毯分了一半给${dog.name}，你们也要好好睡一觉呀。`
      });
    }
    if ((state.photos || []).length > 0) {
      entries.push({
        author: `🐶 ${dog.name}的画廊巡逻`,
        text: `今天我抬头数了数客厅墙上的合影，已经有 ${state.photos.length} 帧啦！每一张我都记得你们笑得很甜。`
      });
    }
    return entries;
  }

  /* ==================== 4-TRACK AMBIENT MIXER + GENERATIVE LO-FI RHODES PIANO ==================== */
  const CottageAudio = {
    ctx: null,
    isPlaying: false,
    levels: { fireplace: 0.45, rain: 0, purr: 0, piano: 0.35 },
    channelGains: {},
    nodes: [],
    timers: [],

    ensureCtx() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return this.ctx;
    },

    makePinkNoise(ctx, seconds = 3) {
      const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < data.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.95 * b2 + w * 0.048;
        data[i] = (b0 + b1 + b2 + w * 0.07) * 0.45;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      return src;
    },

    stopAll() {
      this.timers.forEach((id) => clearInterval(id));
      this.timers = [];
      this.nodes.forEach((n) => {
        try {
          if (typeof n.stop === "function") n.stop();
          if (typeof n.disconnect === "function") n.disconnect();
        } catch {}
      });
      this.nodes = [];
      this.channelGains = {};
      this.isPlaying = false;
    },

    startMixer(initialLevels) {
      if (initialLevels) {
        this.levels = { ...this.levels, ...initialLevels };
      }
      if (this.isPlaying) {
        this.applyLevels(this.levels);
        return true;
      }
      const ctx = this.ensureCtx();
      if (!ctx) return false;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(0.85, ctx.currentTime + 0.6);
      master.connect(ctx.destination);
      this.nodes.push(master);

      // 1. Fireplace channel
      const fireGain = ctx.createGain();
      fireGain.gain.value = (this.levels.fireplace || 0) * 0.095;
      fireGain.connect(master);
      const fireNoise = this.makePinkNoise(ctx, 3);
      const fireLp = ctx.createBiquadFilter();
      fireLp.type = "lowpass";
      fireLp.frequency.value = 390;
      fireNoise.connect(fireLp);
      fireLp.connect(fireGain);
      fireNoise.start();
      this.nodes.push(fireNoise, fireLp, fireGain);
      this.channelGains.fireplace = fireGain;

      const crackleId = window.setInterval(() => {
        if (!this.isPlaying || !this.ctx || document.hidden || (this.levels.fireplace || 0) < 0.04) return;
        if (Math.random() > 0.52) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.value = 780 + Math.random() * 1700;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.24, now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
        osc.connect(g);
        g.connect(fireGain);
        osc.start(now);
        osc.stop(now + 0.04);
      }, 420);
      this.timers.push(crackleId);

      // 2. Rain channel
      const rainGain = ctx.createGain();
      rainGain.gain.value = (this.levels.rain || 0) * 0.085;
      rainGain.connect(master);
      const rainNoise = this.makePinkNoise(ctx, 3);
      const rainBp = ctx.createBiquadFilter();
      rainBp.type = "bandpass";
      rainBp.frequency.value = 1150;
      rainBp.Q.value = 0.72;
      rainNoise.connect(rainBp);
      rainBp.connect(rainGain);
      rainNoise.start();
      this.nodes.push(rainNoise, rainBp, rainGain);
      this.channelGains.rain = rainGain;

      // 3. Feline Purr channel (26Hz + 52Hz breath-modulated)
      const purrGain = ctx.createGain();
      purrGain.gain.value = (this.levels.purr || 0) * 0.075;
      purrGain.connect(master);
      const p1 = ctx.createOscillator();
      const p2 = ctx.createOscillator();
      const pLfo = ctx.createOscillator();
      const pLfoG = ctx.createGain();
      const pMod = ctx.createGain();
      const pLp = ctx.createBiquadFilter();
      p1.type = "sawtooth"; p1.frequency.value = 26;
      p2.type = "triangle"; p2.frequency.value = 52;
      pLp.type = "lowpass"; pLp.frequency.value = 150;
      pMod.gain.value = 0.55;
      pLfo.frequency.value = 0.42;
      pLfoG.gain.value = 0.34;
      pLfo.connect(pLfoG); pLfoG.connect(pMod.gain);
      p1.connect(pLp); p2.connect(pLp); pLp.connect(pMod); pMod.connect(purrGain);
      p1.start(); p2.start(); pLfo.start();
      this.nodes.push(p1, p2, pLfo, pLfoG, pMod, pLp, purrGain);
      this.channelGains.purr = purrGain;

      // 4. Generative Warm Lo-Fi Electric Piano (Dreamy Maj7 / Add9 Arpeggios)
      const pianoGain = ctx.createGain();
      pianoGain.gain.value = (this.levels.piano || 0) * 0.095;
      const pianoLp = ctx.createBiquadFilter();
      pianoLp.type = "lowpass";
      pianoLp.frequency.value = 1180;
      pianoGain.connect(pianoLp);
      pianoLp.connect(master);
      this.nodes.push(pianoGain, pianoLp);
      this.channelGains.piano = pianoGain;

      const chords = [
        [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
        [164.81, 196.0, 246.94, 293.66, 392.0], // Em7
        [146.83, 220.0, 261.63, 329.63, 349.23], // Dm9
        [130.81, 196.0, 246.94, 293.66, 329.63] // Cmaj9
      ];
      let chordIdx = 0;
      const playChord = () => {
        if (!this.isPlaying || !this.ctx || document.hidden || (this.levels.piano || 0) < 0.03) return;
        const notes = chords[chordIdx % chords.length];
        chordIdx += 1;
        notes.forEach((freq, i) => {
          const start = ctx.currentTime + i * 0.14;
          const osc = ctx.createOscillator();
          const bell = ctx.createOscillator();
          const g = ctx.createGain();
          const bellG = ctx.createGain();
          osc.type = "sine";
          osc.frequency.value = freq;
          bell.type = "triangle";
          bell.frequency.value = freq * 2;
          bellG.gain.value = 0.14;
          g.gain.setValueAtTime(0.0001, start);
          g.gain.exponentialRampToValueAtTime(0.24 / (1 + i * 0.12), start + 0.05);
          g.gain.exponentialRampToValueAtTime(0.0001, start + 3.4);
          osc.connect(g);
          bell.connect(bellG);
          bellG.connect(g);
          g.connect(pianoGain);
          osc.start(start);
          bell.start(start);
          osc.stop(start + 3.5);
          bell.stop(start + 3.5);
        });
      };
      playChord();
      this.timers.push(window.setInterval(playChord, 3800));

      this.isPlaying = true;
      return true;
    },

    applyLevels(nextLevels) {
      this.levels = { ...this.levels, ...nextLevels };
      if (!this.isPlaying || !this.ctx) return;
      const now = this.ctx.currentTime;
      const mult = { fireplace: 0.095, rain: 0.085, purr: 0.075, piano: 0.095 };
      Object.keys(mult).forEach((k) => {
        const g = this.channelGains[k];
        if (g) g.gain.setTargetAtTime((this.levels[k] || 0) * mult[k], now, 0.12);
      });
    },

    hasActiveSound() {
      return this.isPlaying && Object.values(this.levels).some((v) => v > 0.02);
    },

    playFoley(kind = "chime") {
      try {
        const ctx = this.ensureCtx();
        if (!ctx) return;
        const now = ctx.currentTime;
        if (kind === "clink") {
          // Crystal ceramic mug clink (two shimmering bell partials!)
          [1174.66, 1567.98].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = "sine";
            osc.frequency.value = freq;
            g.gain.setValueAtTime(0.0001, now + i * 0.045);
            g.gain.exponentialRampToValueAtTime(0.05, now + i * 0.045 + 0.008);
            g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.045 + 0.55);
            osc.connect(g); g.connect(ctx.destination);
            osc.start(now + i * 0.045); osc.stop(now + i * 0.045 + 0.58);
          });
          return;
        }
        if (kind === "star") {
          [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = "sine";
            osc.frequency.value = freq;
            const t = now + i * 0.07;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(0.036, t + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
            osc.connect(g); g.connect(ctx.destination);
            osc.start(t); osc.stop(t + 0.48);
          });
          return;
        }
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        if (kind === "purr_stroke" || kind === "purr") {
          osc.type = "sine";
          osc.frequency.setValueAtTime(320, now);
          osc.frequency.exponentialRampToValueAtTime(490, now + 0.14);
          g.gain.setValueAtTime(0.001, now);
          g.gain.exponentialRampToValueAtTime(0.028, now + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
        } else if (kind === "shutter") {
          osc.type = "square";
          osc.frequency.setValueAtTime(920, now);
          osc.frequency.exponentialRampToValueAtTime(220, now + 0.04);
          g.gain.setValueAtTime(0.025, now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
        } else if (kind === "lamp" || kind === "curtain") {
          osc.type = "triangle";
          osc.frequency.setValueAtTime(kind === "curtain" ? 420 : 640, now);
          osc.frequency.exponentialRampToValueAtTime(kind === "curtain" ? 260 : 420, now + 0.08);
          g.gain.setValueAtTime(0.026, now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
        } else {
          osc.type = "sine";
          osc.frequency.setValueAtTime(523.25, now);
          osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.16);
          g.gain.setValueAtTime(0.001, now);
          g.gain.exponentialRampToValueAtTime(0.032, now + 0.03);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
        }
        osc.connect(g); g.connect(ctx.destination);
        osc.start(now); osc.stop(now + 0.32);
      } catch {}
    }
  };

  /* ==================== INSTANT COTTAGE ILLUSTRATED POLAROID SNAPSHOT ==================== */
  async function renderCottagePolaroid(sceneEl, state) {
    const cv = document.createElement("canvas");
    cv.width = 960;
    cv.height = 1040;
    const ctx = cv.getContext("2d");

    // Warm Museum Cotton-Paper Polaroid Backing
    const bgGrad = ctx.createLinearGradient(0, 0, 960, 1040);
    bgGrad.addColorStop(0, "#FCF8F1");
    bgGrad.addColorStop(1, "#F3E8D8");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 960, 1040);

    // Subtle paper edge frame
    ctx.strokeStyle = "rgba(182, 130, 67, 0.28)";
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, 924, 1004);

    // Render base Room SVG onto inner 864x600 viewport
    const frameX = 48;
    const frameY = 56;
    const frameW = 864;
    const frameH = 600;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(frameX, frameY, frameW, frameH, 12);
    ctx.clip();

    const loadSvgImg = (svgEl) =>
      new Promise((resolve) => {
        if (!svgEl) return resolve(null);
        const clone = svgEl.cloneNode(true);
        clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
        const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
        img.src = url;
      });

    const loadImgUrl = (src) =>
      new Promise((resolve) => {
        if (!src) return resolve(null);
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
      });

    const roomImg = await loadSvgImg(sceneEl?.querySelector(".wn-room-svg"));
    if (roomImg) ctx.drawImage(roomImg, frameX, frameY, frameW, frameH);

    // Draw mounted wall photo frames if present
    const wfSpecs = [
      { sel: ".wn-wf-1 img", rx: 0.095, ry: 0.185, rw: 0.105, rh: 0.175 },
      { sel: ".wn-wf-2 img", rx: 0.688, ry: 0.174, rw: 0.090, rh: 0.156 },
      { sel: ".wn-wf-3 img", rx: 0.798, ry: 0.210, rw: 0.082, rh: 0.142 }
    ];
    for (const sp of wfSpecs) {
      const imgEl = sceneEl?.querySelector(sp.sel);
      if (imgEl?.src) {
        const loaded = await loadImgUrl(imgEl.src);
        if (loaded) {
          ctx.fillStyle = "#C6A276";
          ctx.fillRect(frameX + sp.rx * frameW - 4, frameY + sp.ry * frameH - 4, sp.rw * frameW + 8, sp.rh * frameH + 8);
          ctx.drawImage(loaded, frameX + sp.rx * frameW, frameY + sp.ry * frameH, sp.rw * frameW, sp.rh * frameH);
        }
      }
    }

    // Draw Plant + Cat + Dog SVGs cleanly into the Polaroid
    const plantImg = await loadSvgImg(sceneEl?.querySelector(".wn-hs-plant svg"));
    if (plantImg) ctx.drawImage(plantImg, frameX + 0.662 * frameW, frameY + 0.455 * frameH, 0.064 * frameW, 0.19 * frameH);
    const catImg = await loadSvgImg(sceneEl?.querySelector("#wn-pet-actor-cat svg"));
    if (catImg) ctx.drawImage(catImg, frameX + 0.41 * frameW, frameY + 0.68 * frameH, 0.105 * frameW, 0.175 * frameH);
    const dogImg = await loadSvgImg(sceneEl?.querySelector("#wn-pet-actor-dog svg"));
    if (dogImg) ctx.drawImage(dogImg, frameX + 0.495 * frameW, frameY + 0.68 * frameH, 0.105 * frameW, 0.175 * frameH);

    // Warm golden glow overlay if night/goodnight
    if (sceneEl?.closest(".wn-cottage-shell")?.classList.contains("is-goodnight") || document.body.classList.contains("is-candlelight")) {
      const g = ctx.createRadialGradient(frameX + frameW * 0.76, frameY + frameH * 0.64, 10, frameX + frameW * 0.5, frameY + frameH * 0.5, frameW * 0.72);
      g.addColorStop(0, "rgba(255, 206, 128, 0.14)");
      g.addColorStop(1, "rgba(18, 12, 8, 0.42)");
      ctx.fillStyle = g;
      ctx.fillRect(frameX, frameY, frameW, frameH);
    }
    ctx.restore();

    // Editorial Polaroid Caption & Postmark Stamp
    const p = state.profile;
    const cat = (state.pets || []).find((x) => x.species === "cat") || { name: "糯米" };
    const dog = (state.pets || []).find((x) => x.species === "dog") || { name: "豆包" };
    const today = getBeijingNow().toISOString().slice(0, 10);
    const hw = state.twinWeather?.him;
    const rw = state.twinWeather?.her;

    ctx.fillStyle = "#B68243";
    ctx.font = "600 18px ui-monospace, SFMono-Regular, monospace";
    ctx.fillText(`WITH NANA · ${p?.him?.city || "SHANGHAI"} ⇄ ${p?.her?.city || "TAIYUAN"} · ${today}`, 52, 718);

    ctx.fillStyle = "#2E2118";
    ctx.font = "600 34px 'Noto Serif SC', Georgia, serif";
    ctx.fillText(`我们的温馨小屋 · ${cat.name}与${dog.name}的暖窝`, 52, 776);

    ctx.fillStyle = "#6F5B49";
    ctx.font = "400 22px 'Noto Serif SC', Georgia, serif";
    const sub = hw && rw
      ? `此刻 ${p?.him?.city || "上海"} ${hw.label} ${hw.tempC ?? ""}°C  ·  ${p?.her?.city || "太原"} ${rw.label} ${rw.tempC ?? ""}°C`
      : "跨越千里的同一片暖光与陪伴 ✦";
    ctx.fillText(sub, 52, 826);

    // Subtle Paw & Heart Stamp bottom right
    ctx.strokeStyle = "rgba(184, 93, 75, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(854, 916, 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#B85D4B";
    ctx.font = "600 15px 'Noto Serif SC', serif";
    ctx.textAlign = "center";
    ctx.fillText("拾光暖居", 854, 912);
    ctx.fillText("✦ 珍藏 ✦", 854, 934);
    ctx.textAlign = "left";

    const imageData = cv.toDataURL("image/webp", 0.88);
    // Compact thumbnail
    const tcv = document.createElement("canvas");
    tcv.width = 480;
    tcv.height = 520;
    tcv.getContext("2d").drawImage(cv, 0, 0, 480, 520);
    const thumbData = tcv.toDataURL("image/webp", 0.8);
    return { imageData, thumbData, width: 960, height: 1040, caption: `温馨小屋拍立得 · ${cat.name}与${dog.name}的日常 (${today})` };
  }

  window.WithNanaCottageData = {
    WALLPAPERS,
    NESTS,
    PLANTS,
    LAMPS,
    GARLANDS,
    FIREPLACES,
    DECOR_SLOTS,
    CAT_BREEDS,
    DOG_BREEDS,
    PET_ACCESSORIES,
    VISIT_GIFTS,
    DRINK_PRESETS,
    NOTE_COLORS,
    PET_WHISPERS,
    getWallpaper,
    getBeijingNow,
    getBeijingHour,
    getSkyPhase,
    detectCottageFestival,
    buildCatSvg,
    buildDogSvg,
    buildNestSvg,
    buildPlantSvg,
    buildSouvenirSvg,
    buildPetDailyDiary,
    renderCottagePolaroid,
    CottageAudio
  };
})();
