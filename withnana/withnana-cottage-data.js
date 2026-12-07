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

  const FESTIVAL_PLATE_VERSION = "20261207ze";
  const FESTIVAL_PLATE_IDS = new Set([
    "spring", "lantern", "valentine", "qingming", "dragonboat",
    "qixi", "midautumn", "national", "halloween", "solstice",
    "christmas", "newyear", "birthday", "reunion"
  ]);

  const FESTIVAL_THEMES = [
    { id: "auto", label: "自动按真实节日（提前3天）", short: "自动", pill: "", desc: "全年 14 套节日/生日/重逢前 3 天自动实景换装", particle: "none" },
    { id: "spring", label: "🏮 新春佳节", short: "新春", pill: "🏮 新春佳节", desc: "红金宫灯、年桔红梅与绒面烫金福字", particle: "gold_red" },
    { id: "lantern", label: "🏮 元宵花灯", short: "元宵", pill: "🏮 元宵花灯", desc: "荷花丝绸宫灯、热桂花汤圆与小玉兔灯", particle: "lantern" },
    { id: "valentine", label: "🌹 情人节 / 520", short: "情人节", pill: "🌹 情人节", desc: "水晶瓶园艺玫瑰、黄铜长烛与花瓣", particle: "petal" },
    { id: "qingming", label: "🌿 清明春茶", short: "清明", pill: "🌿 清明春茶", desc: "青瓷垂柳玉兰、龙井新茶与翡翠青团", particle: "petal" },
    { id: "dragonboat", label: "🎋 端午安康", short: "端午", pill: "🎋 端午安康", desc: "艾草菖蒲石榴花、五彩香囊与竹编粽盘", particle: "osmanthus" },
    { id: "qixi", label: "🌌 七夕鹊桥", short: "七夕", pill: "🌌 七夕鹊桥", desc: "帘畔微光星瀑、镂空铜星灯与水碗花烛", particle: "lantern" },
    { id: "midautumn", label: "🌕 中秋团圆", short: "中秋", pill: "🌕 中秋团圆", desc: "藤编和纸月灯、青瓷茶席与桂花月饼", particle: "osmanthus" },
    { id: "national", label: "🍁 国庆金秋", short: "国庆", pill: "🍁 国庆金秋", desc: "红枫金杏插花、石榴柿子栗子与暖茶席", particle: "gold_red" },
    { id: "halloween", label: "🎃 万圣秋夜", short: "万圣", pill: "🎃 万圣秋夜", desc: "复古白陶南瓜、暖光南瓜灯与肉桂拿铁", particle: "lantern" },
    { id: "solstice", label: "🥟 冬至暖饺", short: "冬至", pill: "🥟 冬至暖饺", desc: "腊梅松枝蜡烛、太原热饺与上海桂花汤圆", particle: "snow_gold" },
    { id: "christmas", label: "🎄 圣诞暖冬", short: "圣诞", pill: "🎄 圣诞暖冬", desc: "完整7尺黄铜星顶圣诞树、松枝花环与礼盒", particle: "snow_gold" },
    { id: "newyear", label: "🎆 跨年元旦", short: "跨年", pill: "🎆 跨年元旦", desc: "黄铜香槟冰桶、水晶笛杯与星灯橄榄树", particle: "confetti" },
    { id: "birthday", label: "🎂 专属生日", short: "生日", pill: "🎂 专属生日", desc: "五支金烛奶油果莓蛋糕、气球与花束", particle: "confetti" },
    { id: "reunion", label: "✦ 重逢相聚", short: "重逢", pill: "✦ 重逢相聚", desc: "郁金香芍药花束、热饮点心与蜂蜡长烛", particle: "petal" },
    { id: "none", label: "静谧日常（原生客厅）", short: "日常", pill: "", desc: "极简法式暖居，不加载节日实景", particle: "none" }
  ];

  const FESTIVAL_META_MAP = Object.fromEntries(FESTIVAL_THEMES.map((f) => [f.id, f]));
  const _festivalCache = { key: "", val: null };

  function getFestivalPlateUrl(festivalId) {
    if (!festivalId || !FESTIVAL_PLATE_IDS.has(festivalId)) return "";
    return `art/fest-${festivalId}.webp?v=${FESTIVAL_PLATE_VERSION}`;
  }

  function getLunarMonthDay(dateObj) {
    try {
      const parts = new Intl.DateTimeFormat("zh-CN-u-ca-chinese", { month: "numeric", day: "numeric", timeZone: "Asia/Shanghai" }).formatToParts(dateObj);
      const mStr = parts.find((p) => p.type === "month")?.value || "";
      const dStr = parts.find((p) => p.type === "day")?.value || "";
      const cnMonths = { "正": 1, "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10, "冬": 11, "十一": 11, "腊": 12, "十二": 12 };
      const isLeap = mStr.includes("闰");
      const cleanM = mStr.replace(/[闰月]/g, "");
      const lm = Number(cleanM) || cnMonths[cleanM] || 0;
      const ld = Number(dStr) || 0;
      return { month: lm, day: ld, isLeap };
    } catch {
      return { month: 0, day: 0, isLeap: false };
    }
  }

  const FESTIVAL_LEAD_DAYS = 3;

  function toBeijingDateParts(realDate) {
    const bj = new Date(realDate.getTime() + 8 * 3600 * 1000);
    const iso = bj.toISOString().slice(0, 10);
    return {
      iso,
      mmdd: iso.slice(5),
      month: bj.getUTCMonth() + 1,
      day: bj.getUTCDate(),
      lunar: getLunarMonthDay(realDate)
    };
  }

  function matchExactFestivalDay(realDate, profile, reunions, offsetDays) {
    const { iso, mmdd, month, day, lunar } = toBeijingDateParts(realDate);
    const tomorrowLunar = getLunarMonthDay(new Date(realDate.getTime() + 86400 * 1000));
    const suffix = offsetDays > 0 ? ` · ${offsetDays}天后` : "";

    // 1. Birthdays (solar or lunar)
    const bdayHit = (profile?.milestones || []).find((ms) => {
      if (ms.category !== "birthday") return false;
      if (ms.calendar === "lunar" && ms.lunarMonth && ms.lunarDay) {
        return !lunar.isLeap && lunar.month === Number(ms.lunarMonth) && lunar.day === Number(ms.lunarDay);
      }
      return ms.date && ms.date.slice(5) === mmdd;
    });
    if (bdayHit) {
      const baseTitle = bdayHit.title || "生日快乐";
      return {
        id: "birthday",
        label: offsetDays > 0 ? `🎂 ${baseTitle} · 还有 ${offsetDays} 天` : `🎂 ${baseTitle}`,
        pill: offsetDays > 0 ? `🎂 生日${suffix}` : "🎂 专属生日",
        plateUrl: getFestivalPlateUrl("birthday"),
        particle: "confetti",
        leadDays: offsetDays
      };
    }

    // 2. Active reunion (today) or planned reunion starting on this probed date (triggers up to 3 days ahead)
    const reuHit = (reunions || []).find(
      (r) => (offsetDays === 0 && r.status === "active") || (r.status === "planned" && r.startDate === iso)
    );
    if (reuHit) {
      return {
        id: "reunion",
        label: offsetDays > 0 ? `✦ 重逢倒计时 · 还有 ${offsetDays} 天` : "✦ 今日重逢日",
        pill: offsetDays > 0 ? `✦ 重逢${suffix}` : "✦ 今日重逢",
        plateUrl: getFestivalPlateUrl("reunion"),
        particle: "petal",
        leadDays: offsetDays
      };
    }

    // 3. Anniversary / Valentine's Day / White Day / 520
    const isStartAnniv = Boolean(profile?.startDate && profile.startDate.slice(5) === mmdd);
    if (isStartAnniv || mmdd === "02-14" || mmdd === "03-14" || mmdd === "05-20") {
      const shortName = mmdd === "02-14" ? "情人节" : mmdd === "05-20" ? "520" : mmdd === "03-14" ? "白色情人节" : "纪念日";
      const lbl = offsetDays > 0 ? `🌹 ${shortName} · 还有 ${offsetDays} 天` : `🌹 ${shortName}快乐`;
      return {
        id: "valentine",
        label: lbl,
        pill: offsetDays > 0 ? `🌹 ${shortName}${suffix}` : `🌹 ${shortName}`,
        plateUrl: getFestivalPlateUrl("valentine"),
        particle: "petal",
        leadDays: offsetDays
      };
    }

    // 4. Chinese Spring Festival (Lunar New Year's Eve through 7th day of Lunar Month 1; handles 29-day & 30-day 腊月)
    const isSpringEve = !tomorrowLunar.isLeap && tomorrowLunar.month === 1 && tomorrowLunar.day === 1;
    const isSpringHoliday = !lunar.isLeap && lunar.month === 1 && lunar.day >= 1 && lunar.day <= 7;
    if (isSpringEve || isSpringHoliday) {
      return {
        id: "spring",
        label: offsetDays > 0 ? `🏮 新春倒计时 · 还有 ${offsetDays} 天` : "🏮 新春佳节",
        pill: offsetDays > 0 ? `🏮 新春${suffix}` : "🏮 新春佳节",
        plateUrl: getFestivalPlateUrl("spring"),
        particle: "gold_red",
        leadDays: offsetDays
      };
    }

    // 5. Lantern Festival (Lunar 1/15 -> auto-starts Lunar 1/12)
    if (!lunar.isLeap && lunar.month === 1 && lunar.day === 15) {
      return {
        id: "lantern",
        label: offsetDays > 0 ? `🏮 元宵倒计时 · 还有 ${offsetDays} 天` : "🏮 元宵花灯",
        pill: offsetDays > 0 ? `🏮 元宵${suffix}` : "🏮 元宵花灯",
        plateUrl: getFestivalPlateUrl("lantern"),
        particle: "lantern",
        leadDays: offsetDays
      };
    }

    // 6. Dragon Boat Festival (Lunar 5/5 -> auto-starts Lunar 5/2)
    if (!lunar.isLeap && lunar.month === 5 && lunar.day === 5) {
      return {
        id: "dragonboat",
        label: offsetDays > 0 ? `🎋 端午倒计时 · 还有 ${offsetDays} 天` : "🎋 端午安康",
        pill: offsetDays > 0 ? `🎋 端午${suffix}` : "🎋 端午安康",
        plateUrl: getFestivalPlateUrl("dragonboat"),
        particle: "osmanthus",
        leadDays: offsetDays
      };
    }

    // 7. Qixi Festival (Lunar 7/7)
    if (!lunar.isLeap && lunar.month === 7 && lunar.day === 7) {
      return {
        id: "qixi",
        label: offsetDays > 0 ? `🌌 七夕倒计时 · 还有 ${offsetDays} 天` : "🌌 七夕鹊桥",
        pill: offsetDays > 0 ? `🌌 七夕${suffix}` : "🌌 七夕鹊桥",
        plateUrl: getFestivalPlateUrl("qixi"),
        particle: "lantern",
        leadDays: offsetDays
      };
    }

    // 8. Mid-Autumn Festival (Lunar 8/15 & 8/16; takes precedence over National Day on exact overlap!)
    if (!lunar.isLeap && lunar.month === 8 && (lunar.day === 15 || (offsetDays === 0 && lunar.day === 16))) {
      return {
        id: "midautumn",
        label: offsetDays > 0 ? `🌕 中秋倒计时 · 还有 ${offsetDays} 天` : "🌕 中秋团圆",
        pill: offsetDays > 0 ? `🌕 中秋${suffix}` : "🌕 中秋团圆",
        plateUrl: getFestivalPlateUrl("midautumn"),
        particle: "osmanthus",
        leadDays: offsetDays
      };
    }

    // 9. Qingming Festival (Solar Apr 4–6 -> auto-starts Apr 1)
    if (month === 4 && (day === 4 || day === 5 || (offsetDays === 0 && day === 6))) {
      return {
        id: "qingming",
        label: offsetDays > 0 ? `🌿 清明倒计时 · 还有 ${offsetDays} 天` : "🌿 清明春茶",
        pill: offsetDays > 0 ? `🌿 清明${suffix}` : "🌿 清明春茶",
        plateUrl: getFestivalPlateUrl("qingming"),
        particle: "petal",
        leadDays: offsetDays
      };
    }

    // 10. National Day Golden Week (Solar Oct 1–7 -> auto-starts Sep 28)
    if (month === 10 && (day === 1 || (offsetDays === 0 && day >= 2 && day <= 7))) {
      return {
        id: "national",
        label: offsetDays > 0 ? `🍁 国庆倒计时 · 还有 ${offsetDays} 天` : "🍁 国庆金秋",
        pill: offsetDays > 0 ? `🍁 国庆${suffix}` : "🍁 国庆金秋",
        plateUrl: getFestivalPlateUrl("national"),
        particle: "gold_red",
        leadDays: offsetDays
      };
    }

    // 13. Halloween Cozy Autumn Night (Solar Oct 31 -> auto-starts Oct 28)
    if (month === 10 && day === 31) {
      return {
        id: "halloween",
        label: offsetDays > 0 ? `🎃 万圣倒计时 · 还有 ${offsetDays} 天` : "🎃 万圣秋夜",
        pill: offsetDays > 0 ? `🎃 万圣${suffix}` : "🎃 万圣秋夜",
        plateUrl: getFestivalPlateUrl("halloween"),
        particle: "lantern",
        leadDays: offsetDays
      };
    }

    // 14. Winter Solstice (Solar Dec 21–22 -> auto-starts Dec 18; hands off seamlessly to Christmas on Dec 23!)
    if (month === 12 && (day === 21 || (offsetDays === 0 && day === 22))) {
      return {
        id: "solstice",
        label: offsetDays > 0 ? `🥟 冬至倒计时 · 还有 ${offsetDays} 天` : "🥟 冬至暖饺",
        pill: offsetDays > 0 ? `🥟 冬至${suffix}` : "🥟 冬至暖饺",
        plateUrl: getFestivalPlateUrl("solstice"),
        particle: "snow_gold",
        leadDays: offsetDays
      };
    }

    // 15. Christmas (Dec 24–26 -> seamlessly follows Winter Solstice from Dec 23–26!)
    if (month === 12 && (day === 24 || day === 25 || (offsetDays === 0 && day === 26))) {
      return {
        id: "christmas",
        label: offsetDays > 0 ? `🎄 圣诞倒计时 · 还有 ${offsetDays} 天` : "🎄 圣诞暖冬",
        pill: offsetDays > 0 ? `🎄 圣诞${suffix}` : "🎄 圣诞暖冬",
        plateUrl: getFestivalPlateUrl("christmas"),
        particle: "snow_gold",
        leadDays: offsetDays
      };
    }

    // 16. New Year's Eve & New Year's Day (Dec 31 – Jan 2 -> auto-starts Dec 28 with 3-day lead)
    if ((month === 12 && day === 31) || (month === 1 && (day === 1 || (offsetDays === 0 && day === 2)))) {
      return {
        id: "newyear",
        label: offsetDays > 0 ? `🎆 跨年倒计时 · 还有 ${offsetDays} 天` : "🎆 跨年元旦",
        pill: offsetDays > 0 ? `🎆 跨年${suffix}` : "🎆 跨年元旦",
        plateUrl: getFestivalPlateUrl("newyear"),
        particle: "confetti",
        leadDays: offsetDays
      };
    }

    return null;
  }

  function detectCottageFestival(profile, reunions, festivalTheme = "auto", nowDate = null, togetherMode = null) {
    const mode = FESTIVAL_META_MAP[festivalTheme] ? festivalTheme : "auto";
    if (mode === "none") return { id: "none", label: "", pill: "", plateUrl: "", particle: "none" };
    if (mode !== "auto") {
      const meta = FESTIVAL_META_MAP[mode];
      return { id: mode, label: meta.label, pill: meta.pill || meta.label, plateUrl: getFestivalPlateUrl(mode), particle: meta.particle, isPreview: true };
    }

    const baseDate = nowDate instanceof Date ? nowDate : new Date();
    const today = toBeijingDateParts(baseDate).iso;
    const isTogether = Boolean(togetherMode?.active);
    const togetherCity = isTogether ? String(togetherMode?.city || "").trim() : "";
    const reuSig = (reunions || [])
      .filter((r) => r.status === "active" || r.status === "planned")
      .map((r) => `${r.id}:${r.status}:${r.startDate || ""}`)
      .join("|");
    const msSig = (profile?.milestones || []).map((x) => `${x.id}:${x.date || ""}:${x.lunarMonth || ""}-${x.lunarDay || ""}`).join("|");
    const cacheKey = `${today}|${isTogether ? `1:${togetherCity}` : "0"}|${reuSig}|${profile?.startDate || ""}|${msSig}`;
    if (!nowDate && _festivalCache.key === cacheKey && _festivalCache.val) return _festivalCache.val;

    // When both partners are physically together (<10km GPS or active reunion):
    // Keep exact same-day major holiday/birthday plate if today is one, otherwise immediately dress the room in warm Homecoming Reunion bliss!
    let out = { id: "none", label: "", pill: "", plateUrl: "", particle: "none" };
    if (isTogether) {
      const exactToday = matchExactFestivalDay(baseDate, profile, reunions, 0);
      if (exactToday && exactToday.id !== "reunion") {
        const shortName = FESTIVAL_META_MAP[exactToday.id]?.short || "";
        out = {
          ...exactToday,
          pill: shortName ? `✦ 相见 · ${shortName}` : exactToday.pill,
          isTogether: true
        };
      } else {
        out = {
          id: "reunion",
          label: togetherCity ? `✦ 在${togetherCity}相见 · 小屋为你点亮鲜花与烛光` : "✦ 此刻在一起 · 小屋为你点亮鲜花与烛光",
          pill: togetherCity ? `✦ 在${togetherCity}相见` : "✦ 此刻在一起",
          plateUrl: getFestivalPlateUrl("reunion"),
          particle: "petal",
          leadDays: 0,
          isTogether: true
        };
      }
    } else {
      // Check today first (offset = 0), then look ahead 1..3 days so every festival auto-switches 3 days early!
      for (let offset = 0; offset <= FESTIVAL_LEAD_DAYS; offset++) {
        const probe = offset === 0 ? baseDate : new Date(baseDate.getTime() + offset * 86400 * 1000);
        const hit = matchExactFestivalDay(probe, profile, reunions, offset);
        if (hit) {
          out = hit;
          break;
        }
      }
    }

    if (!nowDate) {
      _festivalCache.key = cacheKey;
      _festivalCache.val = out;
    }
    return out;
  }

  /* ==================== PHOTOREALISTIC FESTIVAL PLATES (1440x900 RGBA WEBP) ==================== */
  // Flat cartoon SVG overlays retired in favor of pixel-locked photorealistic WebP living room plates (art/fest-*.webp).
  function buildFestivalDecorSvg() {
    return "";
  }

  const escSvg = (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  function buildAccessorySvg(accId, species, isVisiting, pose) {
    const activeAcc = isVisiting ? "backpack" : accId || "none";
    if (activeAcc === "none" || pose === "curled_sleep") return "";
    if (pose === "walk") {
      if (activeAcc === "backpack") {
        return `<g class="wn-pet-acc" transform="translate(56, 62)"><rect x="-9" y="-7" width="18" height="16" rx="5" fill="#C97352" stroke="#7E3F27" stroke-width="1.2"/><path d="M -8 -1 Q 0 3 8 -1" fill="none" stroke="#F8E2C8" stroke-width="1.3"/><circle cx="0" cy="2" r="1.8" fill="#F6D28D"/></g>`;
      }
      if (activeAcc === "scarf_rose") {
        return `<g class="wn-pet-acc"><path d="M 62 56 Q 72 62 78 56 Q 79 62 74 64 Q 65 66 60 60 Z" fill="#C45B4C" stroke="#8F3B2F" stroke-width="1"/><path d="M 65 61 L 56 71 Q 59 73 63 70 L 68 63 Z" fill="#D56C5C" stroke="#8F3B2F" stroke-width="0.9"/></g>`;
      }
      return "";
    }
    if (activeAcc === "scarf_rose") {
      return `
        <g class="wn-pet-acc">
          <path d="M 38 66 Q 56 75 74 66 Q 76 72 72 75 Q 56 82 40 75 Q 36 72 38 66 Z" fill="#C45B4C" stroke="#88362B" stroke-width="1.15"/>
          <path d="M 62 72 L 69 89 Q 64 91 59 88 L 56 74 Z" fill="#D86E5E" stroke="#88362B" stroke-width="1.05"/>
          <line x1="60" y1="83" x2="67" y2="82" stroke="#FCE7D6" stroke-width="1.3" opacity="0.82"/>
          <line x1="61" y1="86.5" x2="67.5" y2="85.5" stroke="#FCE7D6" stroke-width="1" opacity="0.65"/>
        </g>`;
    }
    if (activeAcc === "bow_fudan") {
      return `
        <g class="wn-pet-acc" transform="translate(56, 72)">
          <path d="M 0 0 L -11 -5.5 Q -13 0 -10 6 Z" fill="#235182" stroke="#153254" stroke-width="1.05"/>
          <path d="M 0 0 L 11 -5.5 Q 13 0 10 6 Z" fill="#235182" stroke="#153254" stroke-width="1.05"/>
          <circle cx="0" cy="0.5" r="3.2" fill="#3F78B6" stroke="#153254" stroke-width="1"/>
        </g>`;
    }
    if (activeAcc === "straw_hat") {
      const y = species === "dog" ? 19 : 21;
      return `
        <g class="wn-pet-acc" transform="translate(56, ${y})">
          <ellipse cx="0" cy="6.5" rx="16.5" ry="4.4" fill="#ECD397" stroke="#AE823E" stroke-width="1.05"/>
          <path d="M -9.5 5.5 C -8.8 -3.5 8.8 -3.5 9.5 5.5 Z" fill="#F5E1AC" stroke="#AE823E" stroke-width="1.05"/>
          <path d="M -9 4 Q 0 6.8 9 4" fill="none" stroke="#C45B4C" stroke-width="2.2" stroke-linecap="round"/>
        </g>`;
    }
    if (activeAcc === "crown_star") {
      const y = species === "dog" ? 16 : 18;
      return `
        <g class="wn-pet-acc" transform="translate(56, ${y})">
          <path d="M -8.5 7 L -10 -1.5 L -3.5 3 L 0 -4.5 L 3.5 3 L 10 -1.5 L 8.5 7 Z" fill="#F0C461" stroke="#A67222" stroke-width="1.05" stroke-linejoin="round"/>
          <circle cx="0" cy="-4.5" r="1.9" fill="#FFF9E2"/>
          <circle cx="-10" cy="-1.5" r="1.4" fill="#FFF9E2"/>
          <circle cx="10" cy="-1.5" r="1.4" fill="#FFF9E2"/>
        </g>`;
    }
    if (activeAcc === "backpack") {
      return `
        <g class="wn-pet-acc" transform="translate(75, 69)">
          <path d="M -9 -6 Q -14 0 -9 8" fill="none" stroke="#87452C" stroke-width="2" stroke-linecap="round"/>
          <rect x="-7.5" y="-6.5" width="15" height="16.5" rx="5" fill="#C97352" stroke="#824028" stroke-width="1.15"/>
          <path d="M -6.5 -0.5 Q 0 3.2 6.5 -0.5" fill="none" stroke="#F8E2C8" stroke-width="1.35"/>
          <circle cx="0" cy="2.2" r="1.7" fill="#F6D28D"/>
        </g>`;
    }
    return "";
  }

  /* ==================== MUSEUM-GRADE STORYBOOK ILLUSTRATED CAT SVG ==================== */
  function buildCatSvg(pet, opts = {}) {
    const b = CAT_BREEDS[pet?.breed] || CAT_BREEDS.orange;
    const rawPose = opts.pose || pet?.mood || "cozy";
    const pose = rawPose === "sleepy" ? "curled_sleep" : rawPose;
    const isVisiting = Boolean(pet?.visit?.active) || pose === "visiting";
    const warmRim = Boolean(opts.warmRim);
    const pfx = opts.idPrefix || "rm";
    const gid = `${pfx}_cg_${b.id}_${pose}`;
    const hgid = `${pfx}_ch_${b.id}_${pose}`;
    const rimCol = warmRim ? "rgba(255, 214, 146, 0.58)" : "rgba(255, 250, 240, 0.35)";
    const eyeDy = pose === "look_up" ? -2.2 : 0;

    const renderGlossyCatEyes = (cx1, cx2, cy, happy = false, half = false) => {
      if (happy) {
        return `
          <path d="M ${cx1 - 5} ${cy + 1} Q ${cx1} ${cy - 4.5} ${cx1 + 5} ${cy + 1}" fill="none" stroke="#2D1F16" stroke-width="2.1" stroke-linecap="round"/>
          <path d="M ${cx2 - 5} ${cy + 1} Q ${cx2} ${cy - 4.5} ${cx2 + 5} ${cy + 1}" fill="none" stroke="#2D1F16" stroke-width="2.1" stroke-linecap="round"/>`;
      }
      if (half) {
        return `
          <path d="M ${cx1 - 5.2} ${cy} Q ${cx1} ${cy + 2.8} ${cx1 + 5.2} ${cy}" fill="none" stroke="#2D1F16" stroke-width="1.9" stroke-linecap="round"/>
          <path d="M ${cx2 - 5.2} ${cy} Q ${cx2} ${cy + 2.8} ${cx2 + 5.2} ${cy}" fill="none" stroke="#2D1F16" stroke-width="1.9" stroke-linecap="round"/>`;
      }
      const iris = b.id === "ragdoll" ? "#5A9CD6" : b.id === "silver" ? "#589E7A" : b.id === "tuxedo" ? "#E2A642" : "#B5783A";
      const makeEye = (cx) => `
        <g>
          <ellipse cx="${cx}" cy="${cy + eyeDy}" rx="4.7" ry="4.5" fill="${iris}" stroke="#2A1D15" stroke-width="0.9"/>
          <ellipse cx="${cx}" cy="${cy + eyeDy + 0.2}" rx="2.4" ry="3.6" fill="#1E140E"/>
          <path d="M ${cx - 5.2} ${cy + eyeDy - 1.5} Q ${cx} ${cy + eyeDy - 5.4} ${cx + 5.2} ${cy + eyeDy - 1.5}" fill="none" stroke="#261A12" stroke-width="1.45" stroke-linecap="round"/>
          <circle cx="${cx - 1.6}" cy="${cy + eyeDy - 1.6}" r="1.45" fill="#FFFFFF"/>
          <circle cx="${cx + 1.5}" cy="${cy + eyeDy + 1.3}" r="0.65" fill="rgba(255,255,255,0.85)"/>
        </g>`;
      return `<g class="wn-pet-eyes">${makeEye(cx1)}${makeEye(cx2)}</g>`;
    };

    const renderWhiskers = (y = 54) => `
      <g stroke="${b.id === "tuxedo" ? "rgba(255,250,242,0.58)" : "rgba(74,48,30,0.42)"}" stroke-width="0.95" fill="none" stroke-linecap="round">
        <path d="M 41 ${y - 2} Q 29 ${y - 4.5} 18 ${y - 2.5}"/>
        <path d="M 41 ${y + 0.5} Q 28 ${y + 0.8} 17 ${y + 2.2}"/>
        <path d="M 42 ${y + 3} Q 30 ${y + 5.5} 20 ${y + 7.2}"/>
        <path d="M 71 ${y - 2} Q 83 ${y - 4.5} 94 ${y - 2.5}"/>
        <path d="M 71 ${y + 0.5} Q 84 ${y + 0.8} 95 ${y + 2.2}"/>
        <path d="M 70 ${y + 3} Q 82 ${y + 5.5} 92 ${y + 7.2}"/>
      </g>`;

    const foreheadMark =
      b.id === "orange" || b.id === "silver"
        ? `<path d="M 48 31 Q 50 37 51 39 M 56 29.5 L 56 39 M 64 31 Q 62 37 61 39" fill="none" stroke="${b.stripe}" stroke-width="1.9" stroke-linecap="round" opacity="0.65"/>`
        : b.id === "ragdoll"
          ? `<path d="M 35 42 C 42 35 50 38 56 45 C 62 38 70 35 77 42 C 78 52 70 60 56 59 C 42 60 34 52 35 42 Z" fill="${b.bodyDark}" opacity="0.34"/>`
          : b.id === "calico"
            ? `<path d="M 33 38 Q 45 27 56 36 Q 48 47 34 45 Z" fill="#DD8643" opacity="0.88"/><path d="M 60 32 Q 73 30 79 44 Q 69 47 61 40 Z" fill="#3B332E" opacity="0.82"/>`
            : "";

    const defs = `
      <defs>
        <radialGradient id="${gid}" cx="40%" cy="30%" r="68%">
          <stop offset="0%" stop-color="${b.bodyHi}"/>
          <stop offset="62%" stop-color="${b.body}"/>
          <stop offset="100%" stop-color="${b.bodyDark}"/>
        </radialGradient>
        <radialGradient id="${hgid}" cx="44%" cy="34%" r="62%">
          <stop offset="0%" stop-color="${b.bodyHi}"/>
          <stop offset="72%" stop-color="${b.body}"/>
          <stop offset="100%" stop-color="${b.bodyDark}"/>
        </radialGradient>
      </defs>`;

    // POSE 1: Curled Cinnamon-Roll Sleeping Ball (NO backwards zZz inside mirrored SVG!)
    if (pose === "curled_sleep") {
      return `
        <svg class="wn-pet-svg is-cat is-sleepy" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="96" rx="37" ry="8" fill="rgba(42, 24, 10, 0.20)"/>
          <g class="wn-pet-body">
            <path d="M 24 81 C 22 60 44 52 64 56 C 85 59 93 74 88 86 C 83 96 34 97 24 81 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.25"/>
            ${b.id === "orange" || b.id === "silver" ? `<path d="M 54 57 Q 58 66 56 75 M 66 58 Q 70 67 68 77 M 77 63 Q 80 71 78 80" fill="none" stroke="${b.stripe}" stroke-width="2.1" stroke-linecap="round" opacity="0.48"/>` : ""}
            ${b.id === "calico" ? `<ellipse cx="70" cy="68" rx="12" ry="8" fill="#DD8643" opacity="0.82"/><ellipse cx="79" cy="79" rx="8" ry="6" fill="#3B332E" opacity="0.75"/>` : ""}
            <path d="M 32 62 Q 58 51 83 65" fill="none" stroke="${rimCol}" stroke-width="2" stroke-linecap="round"/>
            <path d="M 27 68 L 24 53 L 39 59 Z" fill="${b.id === "ragdoll" ? b.bodyDark : b.body}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>
            <path d="M 28.5 64.5 L 27 56.5 L 36 60.5 Z" fill="${b.earInner}" opacity="0.82"/>
            <path d="M 52 60 L 58 49 L 44 55 Z" fill="${b.id === "ragdoll" ? b.bodyDark : b.body}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>
            <path d="M 51 58.5 L 55 52.5 L 46.5 56 Z" fill="${b.earInner}" opacity="0.82"/>
            <ellipse cx="43" cy="74" rx="19" ry="14.5" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
            <ellipse cx="43" cy="78.5" rx="10" ry="6" fill="${b.belly}" opacity="0.72"/>
            <path d="M 33 74.5 Q 37.5 78.2 41 74.5 M 46.5 74.5 Q 50.5 78.2 54.5 74.5" fill="none" stroke="#2D1F16" stroke-width="1.75" stroke-linecap="round"/>
            <ellipse cx="32.5" cy="77.5" rx="3.4" ry="1.8" fill="#F09C92" opacity="0.52"/>
            <ellipse cx="54.5" cy="77.5" rx="3.4" ry="1.8" fill="#F09C92" opacity="0.52"/>
            <path d="M 42 78.2 L 45.2 78.2 L 43.6 80.2 Z" fill="#E38983"/>
            <path d="M 86 83 C 96 89 80 98 58 94 C 45 92 38 89 35 86" fill="none" stroke="${b.body}" stroke-width="9.5" stroke-linecap="round"/>
            <path d="M 86 83 C 96 89 80 98 58 94 C 45 92 38 89 35 86" fill="none" stroke="${b.bodyDark}" stroke-width="1.15" stroke-linecap="round" opacity="0.45"/>
            <circle cx="34.5" cy="85.8" r="4.8" fill="${b.belly}" opacity="0.88"/>
          </g>
        </svg>`;
    }

    // POSE 2: True Side-Profile Graceful Feline Walking Gait!
    if (pose === "walk") {
      return `
        <svg class="wn-pet-svg is-cat is-walk" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="97" rx="32" ry="6.5" fill="rgba(42, 24, 10, 0.17)"/>
          <g class="wn-pet-tail" style="transform-origin: 30px 67px;">
            <path d="M 30 67 C 16 58 14 34 25 27 C 31 23 36 28 33 34" fill="none" stroke="${b.body}" stroke-width="7.8" stroke-linecap="round"/>
            <path d="M 30 67 C 16 58 14 34 25 27 C 31 23 36 28 33 34" fill="none" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linecap="round" opacity="0.45"/>
          </g>
          <g class="wn-leg-b" style="transform-origin: 36px 76px;">
            <path d="M 36 74 Q 32 85 28 94" fill="none" stroke="${b.bodyDark}" stroke-width="7.2" stroke-linecap="round"/>
            <ellipse cx="27" cy="94.5" rx="4.6" ry="2.8" fill="${b.belly}"/>
          </g>
          <g class="wn-leg-b" style="transform-origin: 68px 75px;">
            <path d="M 68 74 Q 64 85 62 94" fill="none" stroke="${b.bodyDark}" stroke-width="6.8" stroke-linecap="round"/>
            <ellipse cx="61" cy="94.5" rx="4.4" ry="2.6" fill="${b.belly}"/>
          </g>
          <g class="wn-pet-body">
            <path d="M 28 69 C 31 54 58 53 74 60 C 81 64 82 77 73 80 C 57 84 32 84 28 69 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            <path d="M 38 77 Q 55 82 72 77" fill="none" stroke="${b.belly}" stroke-width="5.5" stroke-linecap="round" opacity="0.82"/>
            ${b.id === "orange" || b.id === "silver" ? `<path d="M 42 58 Q 43 65 42 70 M 51 57 Q 52 64 51 70 M 60 58 Q 61 65 60 70" fill="none" stroke="${b.stripe}" stroke-width="2" stroke-linecap="round" opacity="0.5"/>` : ""}
            <g class="wn-leg-a" style="transform-origin: 41px 76px;">
              <path d="M 41 75 Q 45 85 48 94" fill="none" stroke="${b.body}" stroke-width="7.4" stroke-linecap="round"/>
              <ellipse cx="49" cy="94.5" rx="4.8" ry="2.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            </g>
            <g class="wn-leg-a" style="transform-origin: 73px 74px;">
              <path d="M 73 74 Q 78 84 82 94" fill="none" stroke="${b.body}" stroke-width="7.2" stroke-linecap="round"/>
              <ellipse cx="83" cy="94.5" rx="4.8" ry="2.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            </g>
            <g class="wn-pet-head">
              <path d="M 67 42 L 66 26 L 78 36 Z" fill="${b.id === "ragdoll" ? b.bodyDark : b.body}" stroke="${b.bodyDark}" stroke-width="1.15" stroke-linejoin="round"/>
              <path d="M 68.5 39.5 L 68 30 L 75 36.5 Z" fill="${b.earInner}" opacity="0.86"/>
              <path d="M 81 38 L 89 26 L 91 42 Z" fill="${b.id === "ragdoll" ? b.bodyDark : b.body}" stroke="${b.bodyDark}" stroke-width="1.15" stroke-linejoin="round"/>
              <path d="M 83 38 L 88 30 L 89.2 40 Z" fill="${b.earInner}" opacity="0.86"/>
              <ellipse cx="80" cy="49" rx="16" ry="13.5" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
              <ellipse cx="83" cy="54" rx="9" ry="6" fill="${b.belly}" opacity="0.82"/>
              ${renderGlossyCatEyes(75.5, 87.5, 48.5, false, false)}
              <path d="M 82 52.5 L 85.4 52.5 L 83.7 54.6 Z" fill="#E38983"/>
              <path d="M 79.5 55.6 Q 81.8 57.6 83.7 55.4 Q 85.6 57.6 87.6 55.6" fill="none" stroke="#3B2B22" stroke-width="1.3" stroke-linecap="round"/>
              <path d="M 90 52 L 103 50 M 90 54.5 L 103 55.5 M 70 53 L 58 51.5" stroke="rgba(74,48,30,0.4)" stroke-width="0.9" stroke-linecap="round"/>
            </g>
            ${buildAccessorySvg(pet?.accessory, "cat", isVisiting, pose)}
          </g>
        </svg>`;
    }

    // POSE 3: Sunbathing Tucked Bread-Loaf!
    if (pose === "loaf") {
      return `
        <svg class="wn-pet-svg is-cat is-loaf" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="95" rx="35" ry="7.5" fill="rgba(42, 24, 10, 0.19)"/>
          <g class="wn-pet-body">
            <path d="M 24 85 C 21 63 36 53 56 53 C 76 53 91 63 88 85 C 86 94 26 94 24 85 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.25"/>
            <path d="M 32 61 Q 56 51 80 61" fill="none" stroke="${rimCol}" stroke-width="2" stroke-linecap="round"/>
            <ellipse cx="56" cy="83" rx="20" ry="9.5" fill="${b.belly}" opacity="0.88"/>
            <ellipse cx="46" cy="89.5" rx="7.5" ry="4.5" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
            <ellipse cx="66" cy="89.5" rx="7.5" ry="4.5" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
            <path d="M 86 84 C 95 86 94 94 79 93" fill="none" stroke="${b.body}" stroke-width="7.5" stroke-linecap="round"/>
            <g class="wn-ear-l" style="transform-origin: 39px 39px;">
              <path d="M 35 42 L 32 23 L 49 33 Z" fill="${b.id === "ragdoll" ? b.bodyDark : b.body}" stroke="${b.bodyDark}" stroke-width="1.2" stroke-linejoin="round"/>
              <path d="M 37.5 39.5 L 35.8 27.5 L 46.5 34.5 Z" fill="${b.earInner}" opacity="0.88"/>
            </g>
            <g class="wn-ear-r" style="transform-origin: 73px 39px;">
              <path d="M 77 42 L 80 23 L 63 33 Z" fill="${b.id === "ragdoll" ? b.bodyDark : b.body}" stroke="${b.bodyDark}" stroke-width="1.2" stroke-linejoin="round"/>
              <path d="M 74.5 39.5 L 76.2 27.5 L 65.5 34.5 Z" fill="${b.earInner}" opacity="0.88"/>
            </g>
            <path d="M 32 49 C 32 34 44 29 56 29 C 68 29 80 34 80 49 C 81 61 70 67 56 67 C 42 67 31 61 32 49 Z" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            ${foreheadMark}
            <ellipse cx="56" cy="57.5" rx="12.5" ry="7.2" fill="${b.belly}" opacity="0.82"/>
            ${renderGlossyCatEyes(46.5, 65.5, 49.5, false, true)}
            <ellipse cx="38" cy="54.5" rx="3.8" ry="2" fill="#F09C92" opacity="0.48"/>
            <ellipse cx="74" cy="54.5" rx="3.8" ry="2" fill="#F09C92" opacity="0.48"/>
            <path d="M 53.8 53.5 L 58.2 53.5 L 56 56 Z" fill="#E38983"/>
            <path d="M 51 57.5 Q 53.5 60 56 57.3 Q 58.5 60 61 57.5" fill="none" stroke="#3B2B22" stroke-width="1.4" stroke-linecap="round"/>
            ${renderWhiskers(55.5)}
            ${buildAccessorySvg(pet?.accessory, "cat", isVisiting, pose)}
          </g>
        </svg>`;
    }

    // POSE 4 & 5: Seated Cozy / Happy / Purring / Look-up / Visiting
    const isHappy = pose === "happy" || pose === "excited" || pose === "purring" || pose === "playful";
    const suitcaseSvg = isVisiting
      ? `<g transform="translate(87, 79)"><rect x="-11" y="-8" width="22" height="17" rx="4" fill="#A66542" stroke="#6B3C22" stroke-width="1.2"/><path d="M -5 -8 L -5 -12 L 5 -12 L 5 -8" fill="none" stroke="#6B3C22" stroke-width="1.5"/><line x1="-10" y1="-1" x2="10" y2="-1" stroke="#E8C284" stroke-width="1.4"/></g>`
      : "";

    return `
      <svg class="wn-pet-svg is-cat is-${pose}" viewBox="0 0 112 108" aria-hidden="true">
        ${defs}
        <ellipse cx="56" cy="96" rx="30" ry="7" fill="rgba(42, 24, 10, 0.19)"/>
        <g class="wn-pet-tail" style="transform-origin: 76px 83px;">
          <path d="M 75 84 C 94 82 101 66 94 52 C 91 45 84 46 85 52 C 86 58 84 72 74 77" fill="none" stroke="${b.body}" stroke-width="8.5" stroke-linecap="round"/>
          <path d="M 75 84 C 94 82 101 66 94 52" fill="none" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linecap="round" opacity="0.45"/>
          ${b.id === "orange" || b.id === "silver" ? `<path d="M 87 74 L 93 70 M 92 64 L 97 62" stroke="${b.stripe}" stroke-width="2.2" stroke-linecap="round" opacity="0.6"/>` : ""}
          <circle cx="93.5" cy="51.5" r="4.2" fill="${b.belly}" opacity="0.88"/>
        </g>
        <g class="wn-pet-body">
          <path d="M 31 85 C 29 66 40 57 56 57 C 72 57 83 66 81 85 C 79 94 33 94 31 85 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.25"/>
          <path d="M 35 64 Q 56 55 77 64" fill="none" stroke="${rimCol}" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M 43 68 Q 56 64 69 68 C 71 78 65 91 56 91 C 47 91 41 78 43 68 Z" fill="${b.belly}" opacity="0.92"/>
          ${
            isHappy
              ? `<path d="M 44 74 Q 36 67 34 61" fill="none" stroke="${b.body}" stroke-width="8.2" stroke-linecap="round"/>
                 <ellipse cx="33.5" cy="60" rx="5.2" ry="4.4" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
                 <circle cx="33.5" cy="60.5" r="1.7" fill="#F0A59B" opacity="0.78"/>
                 <ellipse cx="64" cy="91.5" rx="6.8" ry="4.4" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1.05"/>`
              : `<ellipse cx="47.5" cy="91.5" rx="6.8" ry="4.4" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1.05"/>
                 <ellipse cx="64.5" cy="91.5" rx="6.8" ry="4.4" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1.05"/>
                 <line x1="45.5" y1="92.5" x2="45.5" y2="94.5" stroke="${b.bodyDark}" stroke-width="0.85" opacity="0.45"/>
                 <line x1="49.5" y1="92.5" x2="49.5" y2="94.5" stroke="${b.bodyDark}" stroke-width="0.85" opacity="0.45"/>
                 <line x1="62.5" y1="92.5" x2="62.5" y2="94.5" stroke="${b.bodyDark}" stroke-width="0.85" opacity="0.45"/>
                 <line x1="66.5" y1="92.5" x2="66.5" y2="94.5" stroke="${b.bodyDark}" stroke-width="0.85" opacity="0.45"/>`
          }
          <g class="wn-ear-l" style="transform-origin: 39px 37px;">
            <path d="M 34 40 L 31 20 L 49 31 Z" fill="${b.id === "ragdoll" ? b.bodyDark : b.body}" stroke="${b.bodyDark}" stroke-width="1.2" stroke-linejoin="round"/>
            <path d="M 36.8 37.5 L 35.2 24.8 L 46.2 32.5 Z" fill="${b.earInner}" opacity="0.9"/>
          </g>
          <g class="wn-ear-r" style="transform-origin: 73px 37px;">
            <path d="M 78 40 L 81 20 L 63 31 Z" fill="${b.id === "ragdoll" ? b.bodyDark : b.body}" stroke="${b.bodyDark}" stroke-width="1.2" stroke-linejoin="round"/>
            <path d="M 75.2 37.5 L 76.8 24.8 L 65.8 32.5 Z" fill="${b.earInner}" opacity="0.9"/>
          </g>
          <path d="M 31 48 C 31 32 43 27 56 27 C 69 27 81 32 81 48 C 82 60 70 67 56 67 C 42 67 30 60 31 48 Z" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
          ${foreheadMark}
          <ellipse cx="56" cy="57" rx="13" ry="7.6" fill="${b.belly}" opacity="0.86"/>
          ${renderGlossyCatEyes(46.2, 65.8, 48.2, isHappy, false)}
          <ellipse cx="37.5" cy="53.8" rx="4" ry="2.1" fill="#F09C92" opacity="${isHappy ? 0.65 : 0.44}"/>
          <ellipse cx="74.5" cy="53.8" rx="4" ry="2.1" fill="#F09C92" opacity="${isHappy ? 0.65 : 0.44}"/>
          <path d="M 53.7 52.8 L 58.3 52.8 L 56 55.3 Z" fill="#E38983"/>
          <path d="M 50.8 57.2 Q 53.5 60.2 56 57.1 Q 58.5 60.2 61.2 57.2" fill="none" stroke="#3B2B22" stroke-width="1.45" stroke-linecap="round"/>
          ${renderWhiskers(55)}
          ${buildAccessorySvg(pet?.accessory, "cat", isVisiting, pose)}
        </g>
        ${suitcaseSvg}
      </svg>`;
  }

  /* ==================== MUSEUM-GRADE STORYBOOK ILLUSTRATED DOG SVG ==================== */
  function buildDogSvg(pet, opts = {}) {
    const b = DOG_BREEDS[pet?.breed] || DOG_BREEDS.shiba;
    const rawPose = opts.pose || pet?.mood || "cozy";
    const pose = rawPose === "sleepy" ? "curled_sleep" : rawPose;
    const isVisiting = Boolean(pet?.visit?.active) || pose === "visiting";
    const holdingMail = Boolean(opts.holdingMail) && pose !== "curled_sleep";
    const reunionSoon = Boolean(opts.reunionSoon) || isVisiting;
    const warmRim = Boolean(opts.warmRim);
    const pfx = opts.idPrefix || "rm";
    const gid = `${pfx}_dg_${b.id}_${pose}`;
    const hgid = `${pfx}_dh_${b.id}_${pose}`;
    const rimCol = warmRim ? "rgba(255, 214, 146, 0.56)" : "rgba(255, 250, 240, 0.34)";
    const eyeDy = pose === "look_up" ? -2.2 : 0;

    const renderGlossyDogEyes = (cx1, cx2, cy, happy = false, sleepy = false) => {
      if (happy) {
        return `
          <path d="M ${cx1 - 4.8} ${cy + 1} Q ${cx1} ${cy - 4.2} ${cx1 + 4.8} ${cy + 1}" fill="none" stroke="#281C14" stroke-width="2.1" stroke-linecap="round"/>
          <path d="M ${cx2 - 4.8} ${cy + 1} Q ${cx2} ${cy - 4.2} ${cx2 + 4.8} ${cy + 1}" fill="none" stroke="#281C14" stroke-width="2.1" stroke-linecap="round"/>`;
      }
      if (sleepy) {
        return `
          <path d="M ${cx1 - 4.6} ${cy} Q ${cx1} ${cy + 2.8} ${cx1 + 4.6} ${cy}" fill="none" stroke="#281C14" stroke-width="1.85" stroke-linecap="round"/>
          <path d="M ${cx2 - 4.6} ${cy} Q ${cx2} ${cy + 2.8} ${cx2 + 4.6} ${cy}" fill="none" stroke="#281C14" stroke-width="1.85" stroke-linecap="round"/>`;
      }
      const makeEye = (cx) => `
        <g>
          <circle cx="${cx}" cy="${cy + eyeDy}" r="4.4" fill="#2A1D14"/>
          <circle cx="${cx}" cy="${cy + eyeDy + 0.3}" r="3.1" fill="#462F20" opacity="0.65"/>
          <circle cx="${cx}" cy="${cy + eyeDy}" r="2.2" fill="#18100A"/>
          <circle cx="${cx - 1.4}" cy="${cy + eyeDy - 1.5}" r="1.45" fill="#FFFFFF"/>
          <circle cx="${cx + 1.3}" cy="${cy + eyeDy + 1.3}" r="0.6" fill="rgba(255,255,255,0.82)"/>
        </g>`;
      return `<g class="wn-pet-eyes">${makeEye(cx1)}${makeEye(cx2)}</g>`;
    };

    const renderDogEars = () => {
      if (b.id === "golden") {
        return `
          <path d="M 34 36 C 21 38 19 56 26 65 C 32 68 37 59 37 46 Z" fill="${b.bodyDark}" stroke="#8D6124" stroke-width="1.15"/>
          <path d="M 78 36 C 91 38 93 56 86 65 C 80 68 75 59 75 46 Z" fill="${b.bodyDark}" stroke="#8D6124" stroke-width="1.15"/>`;
      }
      if (b.id === "bichon") {
        return `
          <circle cx="32" cy="46" r="10.5" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.15"/>
          <circle cx="80" cy="46" r="10.5" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.15"/>`;
      }
      if (b.id === "corgi") {
        return `
          <g class="wn-ear-l" style="transform-origin: 37px 37px;">
            <path d="M 33 41 L 24 14 Q 37 15 49 32 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.2" stroke-linejoin="round"/>
            <path d="M 34.5 38 L 28.5 19.5 Q 37 21 45.5 32.5 Z" fill="${b.earInner}" opacity="0.9"/>
          </g>
          <g class="wn-ear-r" style="transform-origin: 75px 37px;">
            <path d="M 79 41 L 88 14 Q 75 15 63 32 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.2" stroke-linejoin="round"/>
            <path d="M 77.5 38 L 83.5 19.5 Q 75 21 66.5 32.5 Z" fill="${b.earInner}" opacity="0.9"/>
          </g>`;
      }
      if (b.id === "border") {
        return `
          <path d="M 34 39 L 25 22 Q 36 22 46 32 Z" fill="${b.bodyDark}" stroke="#191615" stroke-width="1.15" stroke-linejoin="round"/>
          <path d="M 78 39 L 87 22 Q 76 22 66 32 Z" fill="${b.bodyDark}" stroke="#191615" stroke-width="1.15" stroke-linejoin="round"/>`;
      }
      return `
        <g class="wn-ear-l" style="transform-origin: 39px 36px;">
          <path d="M 34 40 L 31 20 Q 41 22 49 32 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.2" stroke-linejoin="round"/>
          <path d="M 36.2 37.5 L 34.5 24.5 L 45.5 32.8 Z" fill="${b.earInner}" opacity="0.9"/>
        </g>
        <g class="wn-ear-r" style="transform-origin: 73px 36px;">
          <path d="M 78 40 L 81 20 Q 71 22 63 32 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.2" stroke-linejoin="round"/>
          <path d="M 75.8 37.5 L 77.5 24.5 L 66.5 32.8 Z" fill="${b.earInner}" opacity="0.9"/>
        </g>`;
    };

    const renderHeadShape = () => {
      if (b.id === "bichon") {
        return `
          <g>
            <circle cx="42" cy="36" r="13" fill="url(#${hgid})"/>
            <circle cx="56" cy="32" r="14" fill="url(#${hgid})"/>
            <circle cx="70" cy="36" r="13" fill="url(#${hgid})"/>
            <circle cx="36" cy="49" r="13" fill="url(#${hgid})"/>
            <circle cx="76" cy="49" r="13" fill="url(#${hgid})"/>
            <ellipse cx="56" cy="50" rx="23" ry="18.5" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.1"/>
          </g>`;
      }
      return `<path d="M 31 48 C 31 32 42 26 56 26 C 70 26 81 32 81 48 C 82 61 70 68 56 68 C 42 68 30 61 31 48 Z" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.2"/>`;
    };

    const renderFacialMarkings = () => {
      if (b.id === "shiba") {
        return `
          <path d="M 32 51 Q 44 47 56 54 Q 68 47 80 51 C 80 62 69 68 56 68 C 43 68 32 62 32 51 Z" fill="${b.belly}" opacity="0.95"/>
          <ellipse cx="47" cy="40.5" rx="3.2" ry="2.1" fill="${b.belly}"/>
          <ellipse cx="65" cy="40.5" rx="3.2" ry="2.1" fill="${b.belly}"/>`;
      }
      if (b.id === "corgi" || b.id === "border") {
        return `
          <path d="M 52 27 Q 56 26 60 27 L 58.5 52 L 53.5 52 Z" fill="${b.belly}" opacity="0.96"/>
          <path d="M 36 53 Q 56 48 76 53 C 76 64 67 68 56 68 C 45 68 36 64 36 53 Z" fill="${b.belly}" opacity="0.95"/>`;
      }
      return `<ellipse cx="56" cy="56.5" rx="14.5" ry="9" fill="${b.belly}" opacity="0.88"/>`;
    };

    const renderDogTail = (originX = 78, originY = 78) => {
      if (b.id === "corgi") {
        return `<ellipse cx="${originX + 4}" cy="${originY + 2}" rx="6.5" ry="5.5" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>`;
      }
      if (b.id === "shiba") {
        return `
          <g class="wn-pet-tail-dog" style="transform-origin: ${originX}px ${originY}px;">
            <path d="M ${originX} ${originY + 3} C ${originX + 18} ${originY} ${originX + 20} ${originY - 22} ${originX + 6} ${originY - 19} C ${originX + 1} ${originY - 17} ${originX + 3} ${originY - 10} ${originX + 9} ${originY - 12}" fill="none" stroke="${b.body}" stroke-width="9" stroke-linecap="round"/>
            <path d="M ${originX + 2} ${originY - 1} C ${originX + 14} ${originY - 3} ${originX + 16} ${originY - 17} ${originX + 7} ${originY - 16}" fill="none" stroke="${b.belly}" stroke-width="3.6" stroke-linecap="round" opacity="0.85"/>
          </g>`;
      }
      return `
        <g class="wn-pet-tail-dog" style="transform-origin: ${originX}px ${originY}px;">
          <path d="M ${originX} ${originY + 4} C ${originX + 17} ${originY + 1} ${originX + 21} ${originY - 15} ${originX + 13} ${originY - 22}" fill="none" stroke="${b.body}" stroke-width="8.5" stroke-linecap="round"/>
          <path d="M ${originX} ${originY + 4} C ${originX + 17} ${originY + 1} ${originX + 21} ${originY - 15} ${originX + 13} ${originY - 22}" fill="none" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linecap="round" opacity="0.45"/>
        </g>`;
    };

    const defs = `
      <defs>
        <radialGradient id="${gid}" cx="40%" cy="30%" r="68%">
          <stop offset="0%" stop-color="${b.bodyHi}"/>
          <stop offset="62%" stop-color="${b.body}"/>
          <stop offset="100%" stop-color="${b.bodyDark}"/>
        </radialGradient>
        <radialGradient id="${hgid}" cx="44%" cy="34%" r="62%">
          <stop offset="0%" stop-color="${b.bodyHi}"/>
          <stop offset="72%" stop-color="${b.body}"/>
          <stop offset="100%" stop-color="${b.bodyDark}"/>
        </radialGradient>
      </defs>`;

    // POSE 1: Curled Sleeping Donut Pup (NO backwards zZz inside mirrored SVG!)
    if (pose === "curled_sleep") {
      return `
        <svg class="wn-pet-svg is-dog is-sleepy" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="96" rx="37" ry="8" fill="rgba(42, 24, 10, 0.20)"/>
          <g class="wn-pet-body">
            <path d="M 24 81 C 22 60 44 52 64 56 C 85 59 93 74 88 86 C 83 96 34 97 24 81 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.25"/>
            <path d="M 32 62 Q 58 51 83 65" fill="none" stroke="${rimCol}" stroke-width="2" stroke-linecap="round"/>
            <ellipse cx="44" cy="75" rx="19" ry="14.5" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
            <path d="M 28 66 L 26 53 L 39 59 Z" fill="${b.bodyDark}" stroke="${b.bodyDark}" stroke-width="1"/>
            <path d="M 55 61 L 60 51 L 47 56 Z" fill="${b.bodyDark}" stroke="${b.bodyDark}" stroke-width="1"/>
            <ellipse cx="43" cy="80" rx="11" ry="6" fill="${b.belly}" opacity="0.9"/>
            <path d="M 34 75 Q 38 78.5 41.5 75 M 47 75 Q 51 78.5 54.5 75" fill="none" stroke="#281C14" stroke-width="1.75" stroke-linecap="round"/>
            <ellipse cx="43.5" cy="79.5" rx="3.4" ry="2.4" fill="#2A1F18"/>
            <circle cx="42.4" cy="78.8" r="0.9" fill="rgba(255,255,255,0.65)"/>
            <path d="M 84 82 C 94 87 82 96 63 93" fill="none" stroke="${b.body}" stroke-width="8.5" stroke-linecap="round"/>
          </g>
        </svg>`;
    }

    // POSE 2: True Side-Profile Trotting Puppy Gait!
    if (pose === "walk") {
      return `
        <svg class="wn-pet-svg is-dog is-walk" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="97" rx="33" ry="6.5" fill="rgba(42, 24, 10, 0.17)"/>
          ${renderDogTail(28, 66)}
          <g class="wn-leg-b" style="transform-origin: 35px 76px;">
            <path d="M 35 75 Q 31 85 27 94" fill="none" stroke="${b.bodyDark}" stroke-width="7.4" stroke-linecap="round"/>
            <ellipse cx="26" cy="94.5" rx="4.8" ry="2.8" fill="${b.belly}"/>
          </g>
          <g class="wn-leg-b" style="transform-origin: 66px 75px;">
            <path d="M 66 75 Q 62 85 60 94" fill="none" stroke="${b.bodyDark}" stroke-width="7" stroke-linecap="round"/>
            <ellipse cx="59" cy="94.5" rx="4.6" ry="2.6" fill="${b.belly}"/>
          </g>
          <g class="wn-pet-body">
            <path d="M 27 69 C 29 53 58 53 74 60 C 81 64 81 78 72 81 C 55 84 31 84 27 69 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            <path d="M 38 78 Q 55 83 71 78" fill="none" stroke="${b.belly}" stroke-width="6" stroke-linecap="round" opacity="0.88"/>
            <g class="wn-leg-a" style="transform-origin: 40px 76px;">
              <path d="M 40 76 Q 44 85 48 94" fill="none" stroke="${b.body}" stroke-width="7.6" stroke-linecap="round"/>
              <ellipse cx="49" cy="94.5" rx="5" ry="2.9" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            </g>
            <g class="wn-leg-a" style="transform-origin: 71px 74px;">
              <path d="M 71 75 Q 76 84 80 94" fill="none" stroke="${b.body}" stroke-width="7.4" stroke-linecap="round"/>
              <ellipse cx="81" cy="94.5" rx="5" ry="2.9" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            </g>
            <g class="wn-pet-head">
              <path d="M 66 40 L 64 23 L 77 34 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.15" stroke-linejoin="round"/>
              <path d="M 81 36 L 89 24 L 91 41 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.15" stroke-linejoin="round"/>
              <ellipse cx="80" cy="49" rx="16.5" ry="14" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
              <ellipse cx="85" cy="54" rx="10" ry="6.5" fill="${b.belly}" opacity="0.92"/>
              ${renderGlossyDogEyes(75.5, 87.5, 47.5, false, false)}
              <ellipse cx="85.5" cy="52" rx="3.4" ry="2.5" fill="#2A1F18"/>
              <circle cx="84.5" cy="51.2" r="0.9" fill="rgba(255,255,255,0.65)"/>
              <path d="M 82 55.5 Q 85.5 58.2 89 55.5" fill="none" stroke="#3B2B22" stroke-width="1.35" stroke-linecap="round"/>
              <path d="M 83.8 57 Q 85.5 62.5 87.2 57 Z" fill="#EC8C87" stroke="#C5615C" stroke-width="0.7"/>
            </g>
            ${buildAccessorySvg(pet?.accessory, "dog", isVisiting, pose)}
          </g>
        </svg>`;
    }

    // POSE 3: Chin-Resting Relaxed Sploot / Loaf!
    if (pose === "loaf") {
      return `
        <svg class="wn-pet-svg is-dog is-loaf" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="95" rx="36" ry="7.5" fill="rgba(42, 24, 10, 0.19)"/>
          ${renderDogTail(83, 81)}
          <g class="wn-pet-body">
            <path d="M 24 85 C 22 65 37 56 56 56 C 75 56 90 65 88 85 C 86 93 26 93 24 85 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.25"/>
            <ellipse cx="56" cy="83" rx="20" ry="9" fill="${b.belly}" opacity="0.9"/>
            ${renderDogEars()}
            ${renderHeadShape()}
            ${renderFacialMarkings()}
            ${renderGlossyDogEyes(46.2, 65.8, 48.2, false, true)}
            <ellipse cx="56" cy="53.5" rx="4" ry="2.9" fill="#2A1F18"/>
            <circle cx="54.8" cy="52.6" r="1" fill="rgba(255,255,255,0.65)"/>
            <path d="M 50.5 57.5 Q 53.5 60 56 57.5 Q 58.5 60 61.5 57.5" fill="none" stroke="#3B2B22" stroke-width="1.4" stroke-linecap="round"/>
            <ellipse cx="44" cy="88.5" rx="9" ry="4.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1.05"/>
            <ellipse cx="68" cy="88.5" rx="9" ry="4.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1.05"/>
            ${buildAccessorySvg(pet?.accessory, "dog", isVisiting, pose)}
          </g>
        </svg>`;
    }

    // POSE 4 & 5: Seated Loyal Cozy / Happy / Excited / Look-up / Visiting
    const isHappy = pose === "happy" || pose === "excited" || pose === "purring" || pose === "playful";
    const tongue = (isHappy || pose === "visiting") && !holdingMail
      ? `<path d="M 52.8 57.5 Q 56 66 59.2 57.5 Z" fill="#EF8C87" stroke="#C5625D" stroke-width="0.85"/><line x1="56" y1="58" x2="56" y2="62.2" stroke="#C5625D" stroke-width="0.7" opacity="0.6"/>`
      : "";
    const mailSvg = holdingMail
      ? `<g transform="translate(56, 62) rotate(-6)"><rect x="-11" y="-6" width="22" height="13" rx="2.2" fill="#FFF8EC" stroke="#B68243" stroke-width="1.2"/><path d="M -10 -5 L 0 2 L 10 -5" fill="none" stroke="#B68243" stroke-width="1.1"/><circle cx="0" cy="1.5" r="2.2" fill="#C45D4E"/></g>`
      : "";
    const suitcaseSvg = reunionSoon
      ? `<g transform="translate(88, 80)"><rect x="-10" y="-8" width="20" height="15" rx="3.5" fill="#A66542" stroke="#6B3C22" stroke-width="1.2"/><path d="M -4.5 -8 L -4.5 -12 L 4.5 -12 L 4.5 -8" fill="none" stroke="#6B3C22" stroke-width="1.4"/><line x1="-9.5" y1="-1.5" x2="9.5" y2="-1.5" stroke="#E8C284" stroke-width="1.4"/></g>`
      : "";

    return `
      <svg class="wn-pet-svg is-dog is-${pose}" viewBox="0 0 112 108" aria-hidden="true">
        ${defs}
        <ellipse cx="56" cy="96" rx="31" ry="7" fill="rgba(42, 24, 10, 0.19)"/>
        ${renderDogTail(77, 78)}
        <g class="wn-pet-body">
          <path d="M 30 85 C 28 65 39 56 56 56 C 73 56 84 65 82 85 C 80 94 32 94 30 85 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.25"/>
          <path d="M 35 63 Q 56 54 77 63" fill="none" stroke="${rimCol}" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M 41 66 Q 56 62 71 66 C 73 79 66 91 56 91 C 46 91 39 79 41 66 Z" fill="${b.belly}" opacity="0.95"/>
          ${
            isHappy
              ? `<path d="M 43 74 Q 35 66 33 60" fill="none" stroke="${b.body}" stroke-width="8.5" stroke-linecap="round"/>
                 <ellipse cx="32.5" cy="59.5" rx="5.5" ry="4.5" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
                 <ellipse cx="64.5" cy="91.5" rx="7.2" ry="4.5" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1.05"/>`
              : `<ellipse cx="46.5" cy="91.5" rx="7.2" ry="4.5" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1.05"/>
                 <ellipse cx="65.5" cy="91.5" rx="7.2" ry="4.5" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1.05"/>`
          }
          ${renderDogEars()}
          ${renderHeadShape()}
          ${renderFacialMarkings()}
          ${renderGlossyDogEyes(46.2, 65.8, 47.6, isHappy, false)}
          <ellipse cx="37.5" cy="54.2" rx="4.2" ry="2.2" fill="#F09C92" opacity="${isHappy ? 0.65 : 0.42}"/>
          <ellipse cx="74.5" cy="54.2" rx="4.2" ry="2.2" fill="#F09C92" opacity="${isHappy ? 0.65 : 0.42}"/>
          <ellipse cx="56" cy="53" rx="4.2" ry="3.1" fill="#2A1F18"/>
          <circle cx="54.8" cy="52" r="1.05" fill="rgba(255,255,255,0.7)"/>
          <path d="M 50.2 56.8 Q 53.4 60 56 56.8 Q 58.6 60 61.8 56.8" fill="none" stroke="#3B2B22" stroke-width="1.5" stroke-linecap="round"/>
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
    const isGlass = plantId === "sakura";
    const pot = isGlass
      ? `
      <ellipse cx="38" cy="92" rx="15" ry="3.5" fill="rgba(54,34,18,0.14)"/>
      <path d="M 25 65 Q 20 78 26 91 L 50 91 Q 56 78 51 65 Z" fill="rgba(220, 238, 246, 0.56)" stroke="rgba(138, 172, 188, 0.72)" stroke-width="1.3"/>
      <path d="M 24 78 Q 38 81 52 78 Q 53 85 49 90 L 27 90 Q 23 85 24 78 Z" fill="rgba(166, 206, 224, 0.34)"/>
      <rect x="24" y="61" width="28" height="5" rx="2.5" fill="rgba(242, 250, 255, 0.72)" stroke="rgba(138, 172, 188, 0.72)" stroke-width="1.1"/>
      <path d="M 29 68 L 28 87" stroke="rgba(255,255,255,0.65)" stroke-width="2" stroke-linecap="round"/>`
      : `
      <ellipse cx="38" cy="92" rx="16" ry="3.5" fill="rgba(54,34,18,0.16)"/>
      <path d="M 22 68 L 54 68 L 49 92 L 27 92 Z" fill="#C97B5D" stroke="#965137" stroke-width="1.3"/>
      <path d="M 24 69 L 33 69 L 31 91 L 27 91 Z" fill="rgba(255,232,214,0.25)"/>
      <rect x="19" y="62" width="38" height="7" rx="3" fill="#DB8F70" stroke="#965137" stroke-width="1.2"/>`;

    const stage5Sparkles =
      s >= 5
        ? `<g fill="#F6D57C" opacity="0.88">
             <circle cx="15" cy="18" r="1.8"/><circle cx="62" cy="14" r="2.1"/><circle cx="38" cy="6" r="2.2"/><circle cx="57" cy="36" r="1.5"/>
           </g>`
        : "";

    let foliage = "";
    if (plantId === "monstera") {
      foliage = `
        <path d="M 38 62 Q 36 44 25 36" fill="none" stroke="#426D50" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M 25 36 C 14 39 10 29 17 24 C 23 20 33 26 25 36 Z" fill="#5A926D"/>
        <path d="M 16 29 L 21 31 M 21 25 L 24 29" stroke="#F6EFE3" stroke-width="1.2" stroke-linecap="round" opacity="0.72"/>
        ${s >= 2 ? `<path d="M 38 62 Q 42 42 53 34" fill="none" stroke="#426D50" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M 53 34 C 64 37 68 27 60 22 C 53 18 45 25 53 34 Z" fill="#497E5C"/>
        <path d="M 61 28 L 56 30 M 57 24 L 54 28" stroke="#F6EFE3" stroke-width="1.2" stroke-linecap="round" opacity="0.72"/>` : ""}
        ${s >= 3 ? `<path d="M 38 62 Q 38 35 38 22" fill="none" stroke="#426D50" stroke-width="2.3" stroke-linecap="round"/>
        <path d="M 38 22 C 26 24 25 10 38 9 C 51 10 50 24 38 22 Z" fill="#68A37B"/>
        <path d="M 31 15 L 36 17 M 45 15 L 40 17" stroke="#F6EFE3" stroke-width="1.25" stroke-linecap="round" opacity="0.72"/>` : ""}
        ${s >= 4 ? `<path d="M 38 62 Q 28 32 19 18" fill="none" stroke="#426D50" stroke-width="1.8" stroke-linecap="round"/>
        <ellipse cx="18" cy="16" rx="8" ry="6" transform="rotate(-32 18 16)" fill="#528A65"/>` : ""}
        ${s >= 5 ? `<path d="M 38 62 Q 50 30 59 16" fill="none" stroke="#426D50" stroke-width="1.8" stroke-linecap="round"/>
        <ellipse cx="60" cy="15" rx="8.5" ry="6.2" transform="rotate(28 60 15)" fill="#70AB82"/>` : ""}`;
    } else if (plantId === "osmanthus") {
      foliage = `
        <path d="M 38 62 Q 36 40 24 26 M 38 56 Q 44 38 54 24 M 38 50 L 39 16" fill="none" stroke="#7A5A3A" stroke-width="2" stroke-linecap="round"/>
        <ellipse cx="23" cy="30" rx="6.5" ry="3.6" transform="rotate(-30 23 30)" fill="#5C8565"/>
        <ellipse cx="53" cy="28" rx="6.5" ry="3.6" transform="rotate(28 53 28)" fill="#5C8565"/>
        ${s >= 2 ? `<circle cx="30" cy="24" r="3" fill="#E6B24C"/><circle cx="34" cy="20" r="2.6" fill="#F2CA6B"/>` : ""}
        ${s >= 3 ? `<circle cx="46" cy="22" r="3" fill="#E6B24C"/><circle cx="39" cy="15" r="3.2" fill="#F5D37B"/>` : ""}
        ${s >= 4 ? `<circle cx="22" cy="20" r="2.8" fill="#F2CA6B"/><circle cx="54" cy="18" r="2.8" fill="#E6B24C"/>` : ""}
        ${s >= 5 ? `<circle cx="31" cy="13" r="3.2" fill="#F8DE8C"/><circle cx="48" cy="13" r="3" fill="#F4CC6C"/><circle cx="17" cy="26" r="2.4" fill="#EBB954"/>` : ""}`;
    } else if (plantId === "sakura") {
      foliage = `
        <path d="M 38 86 L 38 48 Q 35 36 22 23 M 38 54 Q 44 36 56 21 M 38 48 L 38 14" fill="none" stroke="#785347" stroke-width="2" stroke-linecap="round"/>
        ${s >= 1 ? `<circle cx="38" cy="15" r="4.6" fill="#F6C1CE"/><circle cx="38" cy="15" r="1.6" fill="#D9728C"/>` : ""}
        ${s >= 2 ? `<circle cx="24" cy="25" r="4.6" fill="#F8CCD7"/><circle cx="52" cy="25" r="4.4" fill="#F4B6C6"/>` : ""}
        ${s >= 3 ? `<circle cx="31" cy="19" r="4.2" fill="#FAD8E0"/><circle cx="46" cy="18" r="4.4" fill="#F6C1CE"/>` : ""}
        ${s >= 4 ? `<circle cx="18" cy="20" r="3.8" fill="#F8CCD7"/><circle cx="58" cy="19" r="3.8" fill="#FAD8E0"/>` : ""}
        ${s >= 5 ? `<circle cx="38" cy="25" r="4.4" fill="#FCE2E8"/><circle cx="29" cy="11" r="3.6" fill="#F6C1CE"/><circle cx="48" cy="11" r="3.6" fill="#F8CCD7"/>` : ""}`;
    } else {
      foliage = `
        <path d="M 38 62 Q 28 46 24 38" fill="none" stroke="#5A8667" stroke-width="3" stroke-linecap="round"/>
        <path d="M 38 62 Q 48 46 52 38" fill="none" stroke="#5A8667" stroke-width="3" stroke-linecap="round"/>
        <path d="M 38 62 L 38 26" fill="none" stroke="#4D785B" stroke-width="2.4" stroke-linecap="round"/>
        ${s >= 2 ? `<path d="M 31 26 C 31 16 45 16 45 26 C 45 33 31 33 31 26 Z" fill="#E4887A"/>` : `<ellipse cx="38" cy="27" rx="4" ry="6" fill="#6D9B79"/>`}
        ${s >= 3 ? `<path d="M 20 35 C 20 27 31 27 31 35 C 31 40 20 40 20 35 Z" fill="#F0B19E"/>` : ""}
        ${s >= 4 ? `<path d="M 45 35 C 45 27 56 27 56 35 C 56 40 45 40 45 35 Z" fill="#E89A8A"/>` : ""}
        ${s >= 5 ? `<path d="M 33 21 Q 38 12 43 21" fill="#FAD3C6" opacity="0.88"/><path d="M 27 21 C 27 14 35 14 35 21 Z" fill="#F5BCA9" opacity="0.85"/><path d="M 41 21 C 41 14 49 14 49 21 Z" fill="#F2AE9D" opacity="0.85"/>` : ""}`;
    }
    return `<svg viewBox="0 0 76 96" class="wn-plant-svg" aria-hidden="true">${stage5Sparkles}${foliage}${pot}</svg>`;
  }

  function buildSouvenirSvg(souvenir, idx) {
    const x = 18 + idx * 34;
    const icon = souvenir?.icon || "globe";
    const safeTitle = escSvg(souvenir?.name || "旅行纪念");
    if (icon === "pine") {
      return `<g transform="translate(${x}, 0)"><rect x="2" y="22" width="16" height="8" rx="2" fill="#8C5E44"/><circle cx="10" cy="14" r="7" fill="#557D5D"/><circle cx="15" cy="16" r="5" fill="#466B4E"/><title>${safeTitle}</title></g>`;
    }
    if (icon === "lamp") {
      return `<g transform="translate(${x}, 0)"><rect x="7" y="24" width="6" height="6" rx="1" fill="#B88746"/><path d="M 4 20 L 16 20 L 13 11 L 7 11 Z" fill="#F7DFAD" stroke="#B88746" stroke-width="1"/><title>${safeTitle}</title></g>`;
    }
    if (icon === "tea") {
      return `<g transform="translate(${x}, 0)"><path d="M 4 18 L 16 18 L 14 29 L 6 29 Z" fill="#8FB3A8" stroke="#5A8075" stroke-width="1"/><title>${safeTitle}</title></g>`;
    }
    if (icon === "shell") {
      return `<g transform="translate(${x}, 0)"><circle cx="10" cy="21" r="7" fill="#F1D4BF" stroke="#C5926E" stroke-width="1"/><path d="M 10 14 L 10 28 M 5 17 L 15 25" stroke="#C5926E" stroke-width="0.9"/><title>${safeTitle}</title></g>`;
    }
    if (icon === "leaf") {
      return `<g transform="translate(${x}, 0)"><rect x="4" y="24" width="12" height="6" rx="1.5" fill="#8C6239"/><path d="M 10 24 L 10 11 M 10 12 C 4 12 3 19 10 21 C 17 19 16 12 10 12 Z" fill="#DDA64B" stroke="#A67424" stroke-width="0.9"/><title>${safeTitle}</title></g>`;
    }
    if (icon === "flower") {
      return `<g transform="translate(${x}, 0)"><path d="M 6 22 L 14 22 L 13 30 L 7 30 Z" fill="#C97E6B"/><circle cx="10" cy="15" r="3.2" fill="#F2CA6B"/><circle cx="7" cy="18" r="2.6" fill="#E6B24C"/><circle cx="13" cy="18" r="2.6" fill="#F6D983"/><title>${safeTitle}</title></g>`;
    }
    return `<g transform="translate(${x}, 0)"><rect x="5" y="25" width="10" height="5" rx="1.5" fill="#9E6E46"/><circle cx="10" cy="18" r="7" fill="rgba(214,234,244,0.85)" stroke="#B68243" stroke-width="1"/><circle cx="10" cy="18" r="2" fill="#E89D7A"/><title>${safeTitle}</title></g>`;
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

    muteAll() {
      this.stopAll();
    },

    startMixer(initialLevels) {
      try { window.WithNanaData?.CinemaAudio?.stop?.(); } catch {}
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

    // Render base Room SVG onto inner 864x540 viewport
    const frameX = 48;
    const frameY = 56;
    const frameW = 864;
    const frameH = 540;
    ctx.save();
    if (window.WithNanaData?.drawRoundedRect) {
      window.WithNanaData.drawRoundedRect(ctx, frameX, frameY, frameW, frameH, 12);
    } else {
      ctx.beginPath();
      ctx.rect(frameX, frameY, frameW, frameH);
    }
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

    ctx.fillStyle = "#9A6A2E";
    ctx.font = "600 18px ui-monospace, SFMono-Regular, monospace";
    ctx.fillText(`ONE WARM LAMP · ${p?.him?.city || "SHANGHAI"} ⇄ ${p?.her?.city || "TAIYUAN"} · ${today}`, 52, 686);

    ctx.fillStyle = "#2E2118";
    ctx.font = "600 34px 'Noto Serif SC', Georgia, serif";
    ctx.fillText(`${p?.siteTitle || "千里暖居 · 栖光"} · ${cat.name}与${dog.name}的暖窝`, 52, 744);

    ctx.fillStyle = "#6F5B49";
    ctx.font = "400 22px 'Noto Serif SC', Georgia, serif";
    const sub = hw && rw
      ? `此刻 ${p?.him?.city || "上海"} ${hw.label} ${hw.tempC ?? ""}°C  ·  ${p?.her?.city || "太原"} ${rw.label} ${rw.tempC ?? ""}°C`
      : "千里共一盏暖灯，猫狗在暖窝等你回家 ✦";
    ctx.fillText(sub, 52, 796);

    // Subtle Paw & Heart Stamp bottom right
    ctx.strokeStyle = "rgba(184, 93, 75, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(854, 916, 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#B85D4B";
    ctx.font = "600 15px 'Noto Serif SC', serif";
    ctx.textAlign = "center";
    ctx.fillText("千里暖居", 854, 912);
    ctx.fillText("✦ 栖光 ✦", 854, 934);
    ctx.textAlign = "left";

    let imageData = cv.toDataURL("image/webp", 0.84);
    if (!imageData.startsWith("data:image/webp") || imageData.length > 730_000) {
      imageData = cv.toDataURL("image/jpeg", 0.80);
    }
    if (imageData.length > 730_000) {
      imageData = cv.toDataURL("image/jpeg", 0.66);
    }
    const tcv = document.createElement("canvas");
    tcv.width = 480;
    tcv.height = 520;
    tcv.getContext("2d").drawImage(cv, 0, 0, 480, 520);
    let thumbData = tcv.toDataURL("image/webp", 0.78);
    if (!thumbData.startsWith("data:image/webp") || thumbData.length > 195_000) {
      thumbData = tcv.toDataURL("image/jpeg", 0.74);
    }
    return { imageData, thumbData, width: 960, height: 1040, caption: `千里暖居拍立得 · ${cat.name}与${dog.name}的日常 (${today})` };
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
    FESTIVAL_THEMES,
    getWallpaper,
    getBeijingNow,
    getBeijingHour,
    getSkyPhase,
    detectCottageFestival,
    getFestivalPlateUrl,
    buildFestivalDecorSvg,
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
