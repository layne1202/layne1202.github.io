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
      cozy: ["在客厅晒着暖光，呼噜呼噜～", "窗外的光正好落在胡须上 ✦", "替你们守着客厅画框里的合影呢", "今天风很温柔，适合窝在一起"],
      purring: ["呼噜呼噜…你的手心好暖呀 ♡", "被你这样慢慢顺毛好舒服 ✦", "踩奶中，今天幸福指数满分！"],
      loaf: ["揣好小手变身暖乎乎的橘猫面包 ✦", "安安静静陪着你～"],
      sofa: ["沙发靠垫软绵绵的，视野最好啦 ✦", "巡视完云朵沙发，宣布这里是我的领地～", "窝在羊羔绒毯子上好舒服呀 ♡"],
      groom: ["认真舔舔小爪子，保持优雅 ✦", "洗洗小脸，等你们下班回家～"],
      stretch: ["呼——伸个大大的猫式懒腰 ✦", "前爪伸长长，浑身都松快啦～"],
      eat: ["咔嚓咔嚓，三文鱼猫粮好香呀 🐟", "小口细嚼慢咽，谢谢投喂 ♡"],
      drink: ["咕嘟咕嘟，清水冰冰凉凉的 ✦", "多喝水才能毛发亮晶晶～"],
      hearth: ["靠在壁炉边烤烤小肚皮，暖洋洋的 🔥", "听着柴火噼啪声好安心呀～"],
      playful: ["咻——地毯短跑冠军是我！", "刚刚发现墙角有一缕光斑！"],
      pounce: ["盯住这缕光斑啦…屁屁晃晃准备扑击！", "瞄准——捉空气小蝴蝶 🦋"],
      belly_roll: ["翻个小肚皮打滚，快夸我可爱 ♡", "地毯好软，四脚朝天打个滚～"],
      bat_yarn: ["啪啪拍拍毛线球！球球别跑 🧶", "左勾拳右勾拳，毛线球被我拿下啦！"],
      knead: ["踩奶按摩中…呼噜呼噜好幸福 ♡", "把沙发垫子踩得软绵绵的～"],
      curious_tilt: ["歪头看看…窗外飞过一只小鸟？", "咦？小柴犬又在忙什么呢？"],
      zoomies: ["喵呜——客厅跑酷模式启动 💨", "咻咻咻！谁也追不上我！"],
      sleepy: ["盘成小毛球打个小盹… zZz", "小眯一会儿，有动静我马上醒哦"],
      look_up: ["哇！窗外有一颗从另一座城飞来的流星 ✦", "快许个早日重逢的愿望吧！"],
      excited: ["冻干小鱼干太香啦！喵呜 ✦", "吃饱喝足，去沙发上巡视一圈～"],
      music: [
        "耳朵跟着黑胶旋律轻轻晃呀晃 🎵",
        "喵呜～这首歌听得我好想踩奶 🎶",
        "黑胶暖暖的，尾巴打着节拍摇起来 ✨",
        "伴着旋律打个滚，幸福得快融化啦 ♡",
        "这首旋律太好听啦，再多放一会儿嘛 🎵"
      ],
      visiting: ["背好小书包，正替你奔赴另一座城 ✦"]
    },
    dog: {
      cozy: ["摇着尾巴等你推门回家 ✦", "刚刚偷偷看了一眼猫猫，它在沙发上好威风", "无论隔了多少公里，我都在客厅等你", "今天也要开开心心的呀！"],
      purring: ["汪呜～挠下巴最舒服啦 ♡", "尾巴已经摇成小螺旋桨！", "好温暖呀，想一直挨着你们"],
      loaf: ["下巴搭在爪爪上乖乖守着家 ✦", "地毯毛茸茸的，趴着好踏实～"],
      play_bow: ["汪！前爪趴低邀请你陪我玩 ✦", "摇摇尾巴——要不要扔个球呀！"],
      sniff: ["嗅嗅嗅…地毯上有太阳的味道 ✦", "在认真巡逻客厅的每一寸地板！"],
      eat: ["嗷呜嗷呜！香脆狗粮太好吃啦 🦴", "埋头干饭中，幸福指数爆表 ♡"],
      drink: ["吧嗒吧嗒喝口凉白开，好解渴 💧", "喝饱水继续守护小屋 ✦"],
      hearth: ["在壁炉暖光边烘烘毛茸茸的耳朵 🔥", "烤火最舒服啦，汪呜～"],
      playful: ["蹦蹦跳跳，暖意满满 ✦", "活力满格，原地转圈圈！"],
      tail_chase: ["抓到尾巴啦！哎呀又转跑了 🌀", "转圈圈追尾巴，晕乎乎的好好玩！"],
      belly_rub: ["四脚朝天露肚皮，求摸摸求挠挠 ♡", "开心得在地毯上滚来滚去～"],
      dig_rug: ["刨刨地毯！我记得把小骨头藏这儿了 🦴", "认真挖宝藏中，沙沙沙～"],
      fetch_hop: ["接住网球！汪汪，再来一球 🎾", "蹦高高顶球，运动细胞拉满！"],
      head_tilt: ["歪头卖萌？是不是要开零食袋啦？", "竖起小雷达耳朵听你说话 ✦"],
      zoomies: ["汪呜——客厅撒欢折返跑 💨", "冲呀冲呀！能量爆棚啦！"],
      sleepy: ["趴在羊毛地毯上打个小盹… zZz", "替你们乖乖守着温馨小屋呢"],
      look_up: ["汪！天上有星星划过去啦 ✦", "是不是另一半在想你呀？"],
      excited: ["肉骨头真香！谢谢投喂 ✦", "汪！开心得尾巴停不下来！"],
      music: [
        "汪！跟着节奏摇尾巴，我也是乐迷 🎵",
        "听见黑胶响起就开心得原地转圈圈 🎶",
        "爪爪跟着鼓点一拍一拍点地 ✨",
        "这首歌和客厅暖光绝配呀，汪呜 ♡",
        "放着音乐守着小屋，尾巴根本停不下来 🎵"
      ],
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

  const FESTIVAL_PLATE_VERSION = "20261228f";
  const FESTIVAL_PLATE_IDS = new Set([
    "spring", "lantern", "valentine", "qingming", "dragonboat",
    "qixi", "midautumn", "national", "halloween", "solstice",
    "christmas", "newyear", "birthday", "reunion"
  ]);

  const FESTIVAL_THEMES = [
    { id: "auto", label: "自动按真实节日（智能分层）", short: "自动", pill: "", desc: "圣诞/春节提前 10 天 · 大节提前 5 天 · 生日重逢优先", particle: "none" },
    { id: "spring", label: "🏮 新春佳节", short: "新春", pill: "🏮 新春佳节", desc: "大红宫灯中国结、烫金福字年宵花桶、年桔红包礼盒与双城新春烟花", particle: "gold_red" },
    { id: "lantern", label: "🏮 元宵花灯", short: "元宵", pill: "🏮 元宵花灯", desc: "丝绸花灯猜谜灯串、玉兔灯热汤圆、火树银花灯树与双城孔明灯", particle: "lantern" },
    { id: "valentine", label: "🌹 情人节 / 520", short: "情人节", pill: "🌹 情人节", desc: "水晶瓶园艺玫瑰、黄铜长烛与花瓣", particle: "petal" },
    { id: "qingming", label: "🌿 清明春茶", short: "清明", pill: "🌿 清明春茶", desc: "青瓷垂柳玉兰、龙井新茶与翡翠青团", particle: "petal" },
    { id: "dragonboat", label: "🎋 端午安康", short: "端午", pill: "🎋 端午安康", desc: "艾草菖蒲石榴花、五彩香囊与竹编粽盘", particle: "osmanthus" },
    { id: "qixi", label: "🌌 七夕鹊桥", short: "七夕", pill: "🌌 七夕鹊桥", desc: "帘畔微光星瀑、镂空铜星灯与水碗花烛", particle: "lantern" },
    { id: "midautumn", label: "🌕 中秋团圆", short: "中秋", pill: "🌕 中秋团圆", desc: "藤编和纸月灯、青瓷茶席与桂花月饼", particle: "osmanthus" },
    { id: "national", label: "🍁 国庆金秋", short: "国庆", pill: "🍁 国庆金秋", desc: "红枫金杏插花、石榴柿子栗子与暖茶席", particle: "gold_red" },
    { id: "halloween", label: "🎃 万圣秋夜", short: "万圣", pill: "🎃 万圣秋夜", desc: "复古白陶南瓜、暖光南瓜灯与肉桂拿铁", particle: "lantern" },
    { id: "solstice", label: "🥟 冬至暖饺", short: "冬至", pill: "🥟 冬至暖饺", desc: "腊梅松枝蜡烛、太原热饺与上海桂花汤圆", particle: "snow_gold" },
    { id: "christmas", label: "🎄 圣诞暖冬", short: "圣诞", pill: "🎄 圣诞暖冬", desc: "完整7尺黄铜星顶圣诞树、松枝花环与礼盒", particle: "snow_gold" },
    { id: "newyear", label: "🎆 跨年元旦", short: "跨年", pill: "🎆 跨年元旦", desc: "红金彩旗星灯、HAPPY NEW YEAR 烛台花环、红金气球礼盒与双城烟花", particle: "confetti" },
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

  // Tiered festival lead-in days (S: 10d, A: 4–5d, B: 3d private override, C: 2–3d, Solstice: exact-day cameo)
  const FESTIVAL_MAX_LEAD_DAYS = 10;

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

  function buildTieredLeadCopy(icon, exactLabel, exactPill) {
    return { label: exactLabel, pill: "" };
  }

  function collectFestivalMatchesOnDate(realDate, profile, reunions, offsetDays) {
    const { iso, mmdd, month, day, lunar } = toBeijingDateParts(realDate);
    const tomorrowLunar = getLunarMonthDay(new Date(realDate.getTime() + 86400 * 1000));
    const hits = [];

    const pushHit = (spec) => {
      if (offsetDays > spec.maxLead) return;
      hits.push({
        id: spec.id,
        label: spec.label,
        pill: spec.pill,
        plateUrl: getFestivalPlateUrl(spec.id),
        particle: spec.particle,
        leadDays: offsetDays,
        isExact: offsetDays === 0,
        isPrivate: Boolean(spec.isPrivate),
        exactPriority: spec.exactPriority,
        leadPriority: spec.leadPriority ?? spec.exactPriority
      });
    };

    // B-Tier (Private Override, lead 3d): 1. Birthdays (solar or lunar)
    const bdayHit = (profile?.milestones || []).find((ms) => {
      if (ms.category !== "birthday") return false;
      if (ms.calendar === "lunar" && ms.lunarMonth && ms.lunarDay) {
        return !lunar.isLeap && lunar.month === Number(ms.lunarMonth) && lunar.day === Number(ms.lunarDay);
      }
      return ms.date && ms.date.slice(5) === mmdd;
    });
    if (bdayHit) {
      const baseTitle = bdayHit.title || "生日快乐";
      pushHit({
        id: "birthday",
        maxLead: 3,
        isPrivate: true,
        exactPriority: 100,
        label: offsetDays > 0 ? `🎂 ${baseTitle} · 还有 ${offsetDays} 天` : `🎂 ${baseTitle}`,
        pill: offsetDays > 0 ? `🎂 生日 · ${offsetDays}天后` : "🎂 专属生日",
        particle: "confetti"
      });
    }

    // B-Tier (Private Override, lead 3d): 2. Active reunion (today) or planned reunion
    const reuHit = (reunions || []).find(
      (r) => (offsetDays === 0 && r.status === "active") || (r.status === "planned" && r.startDate === iso)
    );
    if (reuHit) {
      pushHit({
        id: "reunion",
        maxLead: 3,
        isPrivate: true,
        exactPriority: 90,
        label: offsetDays > 0 ? `✦ 重逢倒计时 · 还有 ${offsetDays} 天` : "✦ 今日重逢日",
        pill: offsetDays > 0 ? `✦ 重逢 · ${offsetDays}天后` : "✦ 今日重逢",
        particle: "petal"
      });
    }

    // A/B-Tier: 3. Love Anniversary (private, lead 5d) / Valentine's Day & 520 (lead 5d) / White Day (lead 2d)
    const isStartAnniv = Boolean(profile?.startDate && profile.startDate.slice(5) === mmdd);
    if (isStartAnniv || mmdd === "02-14" || mmdd === "03-14" || mmdd === "05-20") {
      const isWhiteDay = !isStartAnniv && mmdd === "03-14";
      const shortName = isStartAnniv
        ? "纪念日"
        : mmdd === "02-14"
          ? "情人节"
          : mmdd === "05-20"
            ? "520"
            : "白色情人节";
      const copy = buildTieredLeadCopy(
        "🌹",
        `🌹 ${shortName}快乐`,
        `🌹 ${shortName}`,
        shortName,
        `${shortName}将至`,
        shortName,
        offsetDays
      );
      pushHit({
        id: "valentine",
        maxLead: isWhiteDay ? 2 : 5,
        isPrivate: isStartAnniv,
        exactPriority: isStartAnniv ? 85 : isWhiteDay ? 55 : 80,
        label: copy.label,
        pill: copy.pill,
        particle: "petal"
      });
    }

    // S-Tier (lead 10d): 4. Chinese Spring Festival (Lunar New Year's Eve through Lunar 1/7)
    const isSpringEve = !tomorrowLunar.isLeap && tomorrowLunar.month === 1 && tomorrowLunar.day === 1;
    const isSpringHoliday = !lunar.isLeap && lunar.month === 1 && lunar.day >= 1 && lunar.day <= 7;
    if (isSpringEve || (offsetDays === 0 && isSpringHoliday)) {
      const copy = buildTieredLeadCopy("🏮", "🏮 新春佳节", "🏮 新春佳节", "新春", "迎春季", "迎春", offsetDays);
      pushHit({
        id: "spring",
        maxLead: 10,
        exactPriority: 68,
        label: copy.label,
        pill: copy.pill,
        particle: "gold_red"
      });
    }

    // C-Tier (lead 3d): 5. Lantern Festival (Lunar 1/15 -> starts Lunar 1/12)
    if (!lunar.isLeap && lunar.month === 1 && lunar.day === 15) {
      const copy = buildTieredLeadCopy("🏮", "🏮 元宵花灯", "🏮 元宵花灯", "元宵", "元宵季", "元宵", offsetDays);
      pushHit({
        id: "lantern",
        maxLead: 3,
        exactPriority: 62,
        label: copy.label,
        pill: copy.pill,
        particle: "lantern"
      });
    }

    // C-Tier (lead 3d): 6. Dragon Boat Festival (Lunar 5/5 -> starts Lunar 5/2)
    if (!lunar.isLeap && lunar.month === 5 && lunar.day === 5) {
      const copy = buildTieredLeadCopy("🎋", "🎋 端午安康", "🎋 端午安康", "端午", "端午季", "端午", offsetDays);
      pushHit({
        id: "dragonboat",
        maxLead: 3,
        exactPriority: 62,
        label: copy.label,
        pill: copy.pill,
        particle: "osmanthus"
      });
    }

    // C-Tier (lead 3d): 7. Qixi Festival (Lunar 7/7 -> starts Lunar 7/4)
    if (!lunar.isLeap && lunar.month === 7 && lunar.day === 7) {
      const copy = buildTieredLeadCopy("🌌", "🌌 七夕鹊桥", "🌌 七夕鹊桥", "七夕", "七夕季", "七夕", offsetDays);
      pushHit({
        id: "qixi",
        maxLead: 3,
        exactPriority: 66,
        label: copy.label,
        pill: copy.pill,
        particle: "lantern"
      });
    }

    // A-Tier (lead 5d): 8. Mid-Autumn Festival (Lunar 8/15 & 8/16; takes precedence over National Day on overlap!)
    if (!lunar.isLeap && lunar.month === 8 && (lunar.day === 15 || (offsetDays === 0 && lunar.day === 16))) {
      const copy = buildTieredLeadCopy("🌕", "🌕 中秋团圆", "🌕 中秋团圆", "中秋", "中秋季", "中秋季", offsetDays);
      pushHit({
        id: "midautumn",
        maxLead: 5,
        exactPriority: 70,
        label: copy.label,
        pill: copy.pill,
        particle: "osmanthus"
      });
    }

    // C-Tier (lead 2d): 9. Qingming Festival (Solar Apr 4–6 -> starts Apr 2)
    if (month === 4 && (day === 4 || (offsetDays === 0 && (day === 5 || day === 6)))) {
      const copy = buildTieredLeadCopy("🌿", "🌿 清明春茶", "🌿 清明春茶", "清明", "清明季", "清明", offsetDays);
      pushHit({
        id: "qingming",
        maxLead: 2,
        exactPriority: 60,
        label: copy.label,
        pill: copy.pill,
        particle: "petal"
      });
    }

    // A-Tier (lead 5d): 10. National Day Golden Week (Solar Oct 1–7 -> starts Sep 26)
    if (month === 10 && (day === 1 || (offsetDays === 0 && day >= 2 && day <= 7))) {
      const copy = buildTieredLeadCopy("🍁", "🍁 国庆金秋", "🍁 国庆金秋", "国庆", "金秋国庆季", "国庆季", offsetDays);
      pushHit({
        id: "national",
        maxLead: 5,
        exactPriority: 64,
        label: copy.label,
        pill: copy.pill,
        particle: "gold_red"
      });
    }

    // C-Tier (lead 3d): 11. Halloween Cozy Autumn Night (Solar Oct 31 -> starts Oct 28)
    if (month === 10 && day === 31) {
      const copy = buildTieredLeadCopy("🎃", "🎃 万圣秋夜", "🎃 万圣秋夜", "万圣", "万圣季", "万圣", offsetDays);
      pushHit({
        id: "halloween",
        maxLead: 3,
        exactPriority: 60,
        label: copy.label,
        pill: copy.pill,
        particle: "lantern"
      });
    }

    // Exact-day Cameo (lead 0d): 12. Winter Solstice (Dec 21–22 exact cameo inside Christmas season!)
    if (offsetDays === 0 && month === 12 && (day === 21 || day === 22)) {
      pushHit({
        id: "solstice",
        maxLead: 0,
        exactPriority: 64,
        label: "🥟 冬至暖饺",
        pill: "🥟 冬至暖饺",
        particle: "snow_gold"
      });
    }

    // S-Tier (lead 10d): 13. Christmas (Dec 14–26, with Dec 21–22 gently yielding to Winter Solstice exact-day cameo)
    if (month === 12 && (day === 24 || (offsetDays === 0 && (day === 25 || day === 26)))) {
      const copy = buildTieredLeadCopy("🎄", "🎄 圣诞暖冬", "🎄 圣诞暖冬", "圣诞", "圣诞暖冬季", "圣诞季", offsetDays);
      pushHit({
        id: "christmas",
        maxLead: 10,
        exactPriority: 66,
        label: copy.label,
        pill: copy.pill,
        particle: "snow_gold"
      });
    }

    // A-Tier (lead 4d): 14. New Year's Eve & New Year's Day (Dec 27 – Jan 2, zero gap after Dec 26 Christmas!)
    if ((month === 12 && day === 31) || (offsetDays === 0 && month === 1 && (day === 1 || day === 2))) {
      const copy = buildTieredLeadCopy("🎆", "🎆 跨年元旦", "🎆 跨年元旦", "跨年", "跨年季", "跨年季", offsetDays);
      pushHit({
        id: "newyear",
        maxLead: 4,
        exactPriority: 65,
        label: copy.label,
        pill: copy.pill,
        particle: "confetti"
      });
    }

    return hits;
  }

  function compareFestivalCandidates(a, b) {
    // 1. Exact festival day (offset = 0) ALWAYS beats any pre-lead countdown
    if (a.isExact !== b.isExact) return a.isExact ? -1 : 1;
    if (a.isExact) return b.exactPriority - a.exactPriority;
    // 2. Among lead-ins, private milestones (birthday / reunion / anniversary) ALWAYS preempt public festivals
    if (a.isPrivate !== b.isPrivate) return a.isPrivate ? -1 : 1;
    if (a.isPrivate && b.isPrivate && a.leadPriority !== b.leadPriority) return b.leadPriority - a.leadPriority;
    // 3. Among public lead-ins, closer upcoming festival wins; tie-break by exactPriority
    if (a.leadDays !== b.leadDays) return a.leadDays - b.leadDays;
    return b.exactPriority - a.exactPriority;
  }

  function stripInternalFestivalMeta(hit) {
    if (!hit) return { id: "none", label: "", pill: "", plateUrl: "", particle: "none" };
    return {
      id: hit.id,
      label: hit.label,
      pill: hit.pill,
      plateUrl: hit.plateUrl,
      particle: hit.particle,
      leadDays: hit.leadDays
    };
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
      const exactCandidates = collectFestivalMatchesOnDate(baseDate, profile, reunions, 0)
        .filter((h) => h.id !== "reunion")
        .sort(compareFestivalCandidates);
      const exactToday = exactCandidates[0] || null;
      if (exactToday) {
        const shortName = FESTIVAL_META_MAP[exactToday.id]?.short || "";
        out = {
          ...stripInternalFestivalMeta(exactToday),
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
      // Gather all valid candidates across 0..10 days using per-festival tiered lead windows & conflict arbitration
      const candidates = [];
      for (let offset = 0; offset <= FESTIVAL_MAX_LEAD_DAYS; offset++) {
        const probe = offset === 0 ? baseDate : new Date(baseDate.getTime() + offset * 86400 * 1000);
        const dayHits = collectFestivalMatchesOnDate(probe, profile, reunions, offset);
        if (dayHits.length) candidates.push(...dayHits);
      }
      if (candidates.length) {
        candidates.sort(compareFestivalCandidates);
        out = stripInternalFestivalMeta(candidates[0]);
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

  /* ==================== ANATOMICALLY DISTINCT STORYBOOK CAT SVG (9 POSES) ==================== */
  function buildCatSvg(pet, opts = {}) {
    const b = CAT_BREEDS[pet?.breed] || CAT_BREEDS.orange;
    const rawPose = opts.pose || pet?.mood || "cozy";
    const pose = rawPose === "sleepy" ? "curled_sleep" : rawPose;
    const isVisiting = Boolean(pet?.visit?.active) || pose === "visiting";
    const warmRim = Boolean(opts.warmRim);
    const pfx = opts.idPrefix || "rm";
    const gid = `${pfx}_cg_${b.id}_${pose}`;
    const hgid = `${pfx}_ch_${b.id}_${pose}`;
    const rimCol = warmRim ? "rgba(255, 214, 146, 0.56)" : "rgba(255, 250, 240, 0.34)";
    const eyeDy = pose === "look_up" ? -2.2 : 0;
    const isTabby = b.id === "orange" || b.id === "silver";
    const iris = b.id === "ragdoll" ? "#569CD6" : b.id === "silver" ? "#54A07B" : b.id === "tuxedo" ? "#E2A642" : "#C48436";

    const renderAlmondCatEyes = (cx1, cx2, cy, happy = false, half = false) => {
      if (happy) {
        return `
          <path d="M ${cx1 - 4.4} ${cy + 1} Q ${cx1} ${cy - 4.2} ${cx1 + 4.4} ${cy + 1}" fill="none" stroke="#2A1D15" stroke-width="2" stroke-linecap="round"/>
          <path d="M ${cx2 - 4.4} ${cy + 1} Q ${cx2} ${cy - 4.2} ${cx2 + 4.4} ${cy + 1}" fill="none" stroke="#2A1D15" stroke-width="2" stroke-linecap="round"/>`;
      }
      if (half) {
        return `
          <path d="M ${cx1 - 4.6} ${cy} Q ${cx1} ${cy + 2.6} ${cx1 + 4.6} ${cy}" fill="none" stroke="#2A1D15" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M ${cx2 - 4.6} ${cy} Q ${cx2} ${cy + 2.6} ${cx2 + 4.6} ${cy}" fill="none" stroke="#2A1D15" stroke-width="1.8" stroke-linecap="round"/>`;
      }
      const makeEye = (cx, dir) => `
        <g>
          <path d="M ${cx - 4.8} ${cy + eyeDy + 0.5} Q ${cx} ${cy + eyeDy - 4.6} ${cx + 4.8} ${cy + eyeDy - 0.6 * dir} Q ${cx} ${cy + eyeDy + 4.4} ${cx - 4.8} ${cy + eyeDy + 0.5} Z" fill="${iris}" stroke="#261A12" stroke-width="0.9"/>
          <ellipse cx="${cx}" cy="${cy + eyeDy}" rx="1.65" ry="3.35" fill="#18100B"/>
          <circle cx="${cx - 1.3}" cy="${cy + eyeDy - 1.3}" r="1.25" fill="#FFFFFF"/>
        </g>`;
      return `<g class="wn-pet-eyes">${makeEye(cx1, 1)}${makeEye(cx2, -1)}</g>`;
    };

    const renderWhiskers = (cx = 56, y = 51, span = 1) => `
      <g stroke="${b.id === "tuxedo" ? "rgba(255,250,242,0.62)" : "rgba(68,42,24,0.46)"}" stroke-width="0.95" fill="none" stroke-linecap="round">
        <path d="M ${cx - 11 * span} ${y - 2} Q ${cx - 24 * span} ${y - 5} ${cx - 34 * span} ${y - 3}"/>
        <path d="M ${cx - 11 * span} ${y + 0.5} Q ${cx - 25 * span} ${y + 0.8} ${cx - 35 * span} ${y + 2.4}"/>
        <path d="M ${cx - 10 * span} ${y + 3} Q ${cx - 23 * span} ${y + 5.5} ${cx - 32 * span} ${y + 7.2}"/>
        <path d="M ${cx + 11 * span} ${y - 2} Q ${cx + 24 * span} ${y - 5} ${cx + 34 * span} ${y - 3}"/>
        <path d="M ${cx + 11 * span} ${y + 0.5} Q ${cx + 25 * span} ${y + 0.8} ${cx + 35 * span} ${y + 2.4}"/>
        <path d="M ${cx + 10 * span} ${y + 3} Q ${cx + 23 * span} ${y + 5.5} ${cx + 32 * span} ${y + 7.2}"/>
      </g>`;

    const foreheadMark = isTabby
      ? `<path d="M 49 30 Q 51 35 52 37.5 M 56 28.5 L 56 37.5 M 63 30 Q 61 35 60 37.5" fill="none" stroke="${b.stripe}" stroke-width="1.8" stroke-linecap="round" opacity="0.68"/>`
      : b.id === "ragdoll"
        ? `<path d="M 38 40 C 44 34 50 37 56 43 C 62 37 68 34 74 40 C 75 49 68 56 56 55 C 44 56 37 49 38 40 Z" fill="${b.bodyDark}" opacity="0.34"/>`
        : b.id === "calico"
          ? `<path d="M 36 37 Q 46 27 56 35 Q 49 45 37 43 Z" fill="#DD8643" opacity="0.88"/><path d="M 60 32 Q 71 30 76 42 Q 67 45 61 39 Z" fill="#3B332E" opacity="0.82"/>`
          : "";

    const defs = `
      <defs>
        <radialGradient id="${gid}" cx="40%" cy="30%" r="68%">
          <stop offset="0%" stop-color="${b.bodyHi}"/>
          <stop offset="62%" stop-color="${b.body}"/>
          <stop offset="100%" stop-color="${b.bodyDark}"/>
        </radialGradient>
        <radialGradient id="${hgid}" cx="44%" cy="32%" r="64%">
          <stop offset="0%" stop-color="${b.bodyHi}"/>
          <stop offset="72%" stop-color="${b.body}"/>
          <stop offset="100%" stop-color="${b.bodyDark}"/>
        </radialGradient>
      </defs>`;

    // POSE 1: Curled Graceful Cat Sleeping Ball (Tall Pointed Ears + Striped Plumed Tail!)
    if (pose === "curled_sleep") {
      return `
        <svg class="wn-pet-svg is-cat is-sleepy" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="96" rx="35" ry="7.2" fill="rgba(38, 22, 10, 0.22)"/>
          <g class="wn-pet-body">
            <path d="M 24 83 C 23 63 45 55 66 59 C 85 63 92 75 87 86 C 81 95 33 96 24 83 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            ${isTabby ? `<path d="M 55 60 Q 59 68 57 76 M 66 61 Q 70 69 68 78 M 76 66 Q 79 73 77 81" fill="none" stroke="${b.stripe}" stroke-width="2" stroke-linecap="round" opacity="0.52"/>` : ""}
            <path d="M 33 64 Q 58 55 82 67" fill="none" stroke="${rimCol}" stroke-width="1.8" stroke-linecap="round"/>
            <path d="M 27 68 L 22 48 L 39 58 Z" fill="${b.id === "ragdoll" ? b.bodyDark : b.body}" stroke="${b.bodyDark}" stroke-width="1.15" stroke-linejoin="round"/>
            <path d="M 28.5 64.5 L 25.5 52.5 L 36 59.5 Z" fill="${b.earInner}" opacity="0.88"/>
            <path d="M 51 60 L 59 45 L 43 54 Z" fill="${b.id === "ragdoll" ? b.bodyDark : b.body}" stroke="${b.bodyDark}" stroke-width="1.15" stroke-linejoin="round"/>
            <path d="M 50.5 58 L 55.8 49.2 L 45.8 55 Z" fill="${b.earInner}" opacity="0.88"/>
            <path d="M 27 74 C 27 62 36 59 44 60 C 53 60 60 65 59 75 C 58 83 50 87 42 86 C 33 85 27 81 27 74 Z" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
            <ellipse cx="42.5" cy="79" rx="8.5" ry="5" fill="${b.belly}" opacity="0.78"/>
            <path d="M 33 74 Q 36.8 77.5 40 74 M 46 74 Q 49.5 77.5 53 74" fill="none" stroke="#2A1D15" stroke-width="1.65" stroke-linecap="round"/>
            <path d="M 41 78 L 44.2 78 L 42.6 80 Z" fill="#E38983"/>
            <path d="M 29 78 L 17 77 M 29 80.5 L 18 82.5 M 55 78 L 66 77" stroke="rgba(68,42,24,0.4)" stroke-width="0.85" stroke-linecap="round"/>
            <path d="M 86 83 C 96 89 80 97 57 93 C 45 91 39 88 36 85" fill="none" stroke="${b.body}" stroke-width="7.8" stroke-linecap="round"/>
            <path d="M 86 83 C 96 89 80 97 57 93" fill="none" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linecap="round" opacity="0.45"/>
            <circle cx="35.5" cy="85" r="3.8" fill="${b.belly}" opacity="0.9"/>
          </g>
        </svg>`;
    }

    // POSE 2: Lithe Side-Profile Feline Walking Gait (High Question-Mark Tail + Slender Limbs!)
    if (pose === "walk") {
      return `
        <svg class="wn-pet-svg is-cat is-walk" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="55" cy="97" rx="30" ry="5.8" fill="rgba(38, 22, 10, 0.18)"/>
          <g class="wn-pet-tail" style="transform-origin: 28px 63px;">
            <path d="M 28 63 C 16 54 14 26 24 19 C 31 14 37 21 33 27" fill="none" stroke="${b.body}" stroke-width="6.4" stroke-linecap="round"/>
            <path d="M 28 63 C 16 54 14 26 24 19 C 31 14 37 21 33 27" fill="none" stroke="${b.bodyDark}" stroke-width="1" stroke-linecap="round" opacity="0.42"/>
            <circle cx="33" cy="27" r="2.8" fill="${b.belly}" opacity="0.88"/>
          </g>
          <g class="wn-leg-b" style="transform-origin: 35px 72px;">
            <path d="M 35 71 Q 31 83 27 94" fill="none" stroke="${b.bodyDark}" stroke-width="5.6" stroke-linecap="round"/>
            <ellipse cx="26.5" cy="94.5" rx="4.2" ry="2.4" fill="${b.belly}"/>
          </g>
          <g class="wn-leg-b" style="transform-origin: 67px 71px;">
            <path d="M 67 70 Q 64 82 62 94" fill="none" stroke="${b.bodyDark}" stroke-width="5.4" stroke-linecap="round"/>
            <ellipse cx="61.5" cy="94.5" rx="4" ry="2.3" fill="${b.belly}"/>
          </g>
          <g class="wn-pet-body">
            <path d="M 27 65 C 31 53 56 52 74 58 C 80 61 80 73 72 76 C 55 79 32 78 27 65 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
            <path d="M 38 74 Q 55 77 71 73" fill="none" stroke="${b.belly}" stroke-width="4.5" stroke-linecap="round" opacity="0.85"/>
            ${isTabby ? `<path d="M 41 56 Q 42 63 41 68 M 50 55 Q 51 62 50 68 M 59 56 Q 60 63 59 68" fill="none" stroke="${b.stripe}" stroke-width="1.9" stroke-linecap="round" opacity="0.54"/>` : ""}
            <g class="wn-leg-a" style="transform-origin: 40px 72px;">
              <path d="M 40 71 Q 44 83 47 94" fill="none" stroke="${b.body}" stroke-width="5.8" stroke-linecap="round"/>
              <ellipse cx="48" cy="94.5" rx="4.4" ry="2.4" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.85"/>
            </g>
            <g class="wn-leg-a" style="transform-origin: 72px 70px;">
              <path d="M 72 69 Q 76 81 80 94" fill="none" stroke="${b.body}" stroke-width="5.6" stroke-linecap="round"/>
              <ellipse cx="81" cy="94.5" rx="4.4" ry="2.4" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.85"/>
            </g>
            <g class="wn-pet-head">
              <path d="M 69 40 L 66 20 L 79 33 Z" fill="${b.id === "ragdoll" ? b.bodyDark : b.body}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>
              <path d="M 70.5 37.5 L 68.5 24.8 L 76.5 33.8 Z" fill="${b.earInner}" opacity="0.88"/>
              <path d="M 81 35 L 91 21 L 92 40 Z" fill="${b.id === "ragdoll" ? b.bodyDark : b.body}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>
              <path d="M 83 35.5 L 89.2 25.5 L 90 38 Z" fill="${b.earInner}" opacity="0.88"/>
              <path d="M 67 45 C 67 34 75 31 83 32 C 92 33 97 39 96 48 C 95 56 88 59 81 58 C 72 57 67 52 67 45 Z" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
              <ellipse cx="86" cy="51.5" rx="7.5" ry="5" fill="${b.belly}" opacity="0.84"/>
              ${renderAlmondCatEyes(78, 89, 45.2, false, false)}
              <path d="M 84.5 49.5 L 87.8 49.5 L 86.2 51.6 Z" fill="#E38983"/>
              <path d="M 82 52.8 Q 84.2 54.6 86.2 52.6 Q 88 54.6 89.8 52.8" fill="none" stroke="#3B2B22" stroke-width="1.25" stroke-linecap="round"/>
              <path d="M 92 49 L 106 47 M 92 51.5 L 106 53 M 72 50 L 59 48.5" stroke="rgba(68,42,24,0.44)" stroke-width="0.9" stroke-linecap="round"/>
            </g>
            ${buildAccessorySvg(pet?.accessory, "cat", isVisiting, pose)}
          </g>
        </svg>`;
    }

    // POSE 3: Graceful Mid-Air Feline Leap (Jumping onto / off the Bouclé Sofa!)
    if (pose === "jump") {
      return `
        <svg class="wn-pet-svg is-cat is-jump" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="100" rx="22" ry="4.2" fill="rgba(38, 22, 10, 0.10)"/>
          <path d="M 28 62 C 15 66 7 58 6 47" fill="none" stroke="${b.body}" stroke-width="6.2" stroke-linecap="round"/>
          <path d="M 33 65 Q 20 77 12 84" fill="none" stroke="${b.bodyDark}" stroke-width="5.6" stroke-linecap="round"/>
          <path d="M 38 66 Q 27 80 21 89" fill="none" stroke="${b.body}" stroke-width="5.8" stroke-linecap="round"/>
          <ellipse cx="20" cy="89.5" rx="4.2" ry="2.4" fill="${b.belly}"/>
          <path d="M 27 60 C 37 44 63 38 78 44 C 84 47 82 58 72 62 C 56 68 34 70 27 60 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
          <path d="M 73 53 Q 88 46 98 39" fill="none" stroke="${b.body}" stroke-width="5.6" stroke-linecap="round"/>
          <ellipse cx="99" cy="38.5" rx="4.2" ry="2.5" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.8"/>
          <path d="M 71 57 Q 86 53 95 48" fill="none" stroke="${b.bodyDark}" stroke-width="5.2" stroke-linecap="round"/>
          <path d="M 72 34 L 69 16 L 81 27 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>
          <path d="M 83 30 L 92 17 L 93 34 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>
          <ellipse cx="83" cy="39" rx="13.5" ry="11.5" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
          ${renderAlmondCatEyes(78.5, 89, 38, false, false)}
          <path d="M 84.5 41.8 L 87.5 41.8 L 86 43.8 Z" fill="#E38983"/>
          <path d="M 92 41 L 105 39 M 92 43.5 L 105 44.5" stroke="rgba(68,42,24,0.44)" stroke-width="0.85" stroke-linecap="round"/>
        </svg>`;
    }

    // POSE 4: Classic Cat Yoga Stretch (Front Paws Extended Low, Hind Quarters & Tail High!)
    if (pose === "stretch") {
      return `
        <svg class="wn-pet-svg is-cat is-stretch" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="96" rx="36" ry="6.2" fill="rgba(38, 22, 10, 0.18)"/>
          <g class="wn-pet-tail" style="transform-origin: 26px 52px;">
            <path d="M 26 52 C 20 34 25 18 35 16 C 41 15 43 22 39 26" fill="none" stroke="${b.body}" stroke-width="6.4" stroke-linecap="round"/>
          </g>
          <g class="wn-pet-body">
            <path d="M 28 58 Q 26 76 26 93" fill="none" stroke="${b.bodyDark}" stroke-width="6" stroke-linecap="round"/>
            <path d="M 35 59 Q 36 77 37 93" fill="none" stroke="${b.body}" stroke-width="6.2" stroke-linecap="round"/>
            <ellipse cx="38" cy="94" rx="4.5" ry="2.5" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.85"/>
            <path d="M 24 59 C 26 44 43 44 54 60 C 64 74 74 79 82 81 C 84 87 74 91 60 87 C 44 82 24 72 24 59 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            ${isTabby ? `<path d="M 35 51 Q 38 58 36 64 M 44 55 Q 47 62 45 68" fill="none" stroke="${b.stripe}" stroke-width="1.9" stroke-linecap="round" opacity="0.52"/>` : ""}
            <path d="M 73 84 Q 87 89 98 92" fill="none" stroke="${b.body}" stroke-width="6" stroke-linecap="round"/>
            <ellipse cx="99.5" cy="92.5" rx="4.8" ry="2.6" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.85"/>
            <path d="M 74 66 L 72 52 L 82 61 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>
            <path d="M 85 64 L 93 53 L 94 68 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>
            <ellipse cx="83" cy="74" rx="13.5" ry="11.5" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
            <ellipse cx="85" cy="79" rx="7.5" ry="4.8" fill="${b.belly}" opacity="0.84"/>
            ${renderAlmondCatEyes(78.5, 89, 73.5, true, false)}
            <path d="M 84.5 77.2 L 87.6 77.2 L 86 79.2 Z" fill="#E38983"/>
          </g>
        </svg>`;
    }

    // POSE 5: Grooming (Sitting Gracefully & Licking Raised Front Paw!)
    if (pose === "groom") {
      return `
        <svg class="wn-pet-svg is-cat is-groom" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="96" rx="28" ry="6.5" fill="rgba(38, 22, 10, 0.19)"/>
          <g class="wn-pet-tail" style="transform-origin: 73px 84px;">
            <path d="M 73 85 C 92 84 98 69 91 56" fill="none" stroke="${b.body}" stroke-width="7" stroke-linecap="round"/>
          </g>
          <g class="wn-pet-body">
            <path d="M 34 86 C 32 66 42 56 56 56 C 70 56 79 66 77 86 C 75 94 36 94 34 86 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            <path d="M 45 67 Q 56 64 67 67 C 68 78 63 90 56 90 C 49 90 44 78 45 67 Z" fill="${b.belly}" opacity="0.92"/>
            <ellipse cx="63" cy="91.5" rx="6" ry="3.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
            <g class="wn-groom-head" style="transform-origin: 56px 56px;">
              <path d="M 38 40 L 34 20 L 50 31 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.15" stroke-linejoin="round"/>
              <path d="M 40 37.5 L 37.5 24.5 L 47.5 32.5 Z" fill="${b.earInner}" opacity="0.88"/>
              <path d="M 74 40 L 78 20 L 62 31 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.15" stroke-linejoin="round"/>
              <path d="M 72 37.5 L 74.5 24.5 L 64.5 32.5 Z" fill="${b.earInner}" opacity="0.88"/>
              <path d="M 36 48 C 36 33 46 29 56 29 C 66 29 76 33 76 48 C 76 59 66 65 56 65 C 46 65 36 59 36 48 Z" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
              ${foreheadMark}
              <ellipse cx="56" cy="56" rx="11" ry="6.6" fill="${b.belly}" opacity="0.86"/>
              ${renderAlmondCatEyes(47.5, 64.5, 48, false, true)}
              <path d="M 54 52.5 L 58 52.5 L 56 54.8 Z" fill="#E38983"/>
              <ellipse cx="52" cy="59.5" rx="3" ry="2.2" fill="#F0948D"/>
              ${renderWhiskers(56, 54, 0.9)}
            </g>
            <path d="M 45 77 Q 42 66 47 59" fill="none" stroke="${b.body}" stroke-width="6.5" stroke-linecap="round"/>
            <ellipse cx="48" cy="58.5" rx="4.6" ry="3.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.95"/>
          </g>
        </svg>`;
    }

    // POSE 6: Eating / Drinking at Cat Bowl (Leaning Forward + Animated Munch/Lap!)
    if (pose === "eat" || pose === "drink") {
      return `
        <svg class="wn-pet-svg is-cat is-eat" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="54" cy="96" rx="30" ry="6.2" fill="rgba(38, 22, 10, 0.19)"/>
          <g class="wn-pet-tail" style="transform-origin: 27px 70px;">
            <path d="M 27 70 C 13 62 12 40 21 33 C 27 29 31 35 28 40" fill="none" stroke="${b.body}" stroke-width="6.6" stroke-linecap="round"/>
          </g>
          <g class="wn-pet-body">
            <path d="M 25 76 C 26 57 49 52 67 60 C 76 64 78 79 71 86 C 58 92 27 91 25 76 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            ${isTabby ? `<path d="M 40 58 Q 42 66 40 73 M 51 57 Q 53 65 51 72" fill="none" stroke="${b.stripe}" stroke-width="1.9" stroke-linecap="round" opacity="0.52"/>` : ""}
            <ellipse cx="40" cy="93.5" rx="6" ry="3.4" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            <ellipse cx="67" cy="93.5" rx="5.5" ry="3.2" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            <g class="wn-eat-head" style="transform-origin: 73px 72px;">
              <path d="M 73 67 L 74 52 L 84 63 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>
              <path d="M 84 65 L 93 54 L 93 69 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>
              <ellipse cx="84" cy="76" rx="13.5" ry="11.5" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
              <ellipse cx="89" cy="81" rx="7" ry="4.5" fill="${b.belly}" opacity="0.86"/>
              ${renderAlmondCatEyes(80, 90, 75, true, false)}
              <path d="M 88 79.5 L 91.2 79.5 L 89.6 81.5 Z" fill="#E38983"/>
              ${pose === "drink" ? `<ellipse cx="90.5" cy="84.5" rx="2.4" ry="3" fill="#F0948D"/>` : ""}
              <path d="M 94 79 L 105 78 M 94 81.5 L 105 82.5" stroke="rgba(68,42,24,0.42)" stroke-width="0.85" stroke-linecap="round"/>
            </g>
          </g>
        </svg>`;
    }

    // POSE 7: Tucked Bread-Loaf (Distinct Pointed Cat Silhouette!)
    if (pose === "loaf") {
      return `
        <svg class="wn-pet-svg is-cat is-loaf" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="95" rx="33" ry="6.8" fill="rgba(38, 22, 10, 0.19)"/>
          <g class="wn-pet-body">
            <path d="M 26 86 C 24 64 38 56 56 56 C 74 56 88 64 86 86 C 84 94 28 94 26 86 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            <path d="M 34 62 Q 56 53 78 62" fill="none" stroke="${rimCol}" stroke-width="1.8" stroke-linecap="round"/>
            <ellipse cx="56" cy="84" rx="17" ry="8.5" fill="${b.belly}" opacity="0.88"/>
            <ellipse cx="47" cy="90" rx="6.2" ry="3.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.95"/>
            <ellipse cx="65" cy="90" rx="6.2" ry="3.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.95"/>
            <path d="M 84 85 C 94 87 93 94 78 93" fill="none" stroke="${b.body}" stroke-width="6.8" stroke-linecap="round"/>
            <g class="wn-ear-l" style="transform-origin: 41px 39px;">
              <path d="M 37 42 L 33 21 L 50 32 Z" fill="${b.id === "ragdoll" ? b.bodyDark : b.body}" stroke="${b.bodyDark}" stroke-width="1.15" stroke-linejoin="round"/>
              <path d="M 39.2 39 L 36.8 25.8 L 47.2 33.5 Z" fill="${b.earInner}" opacity="0.9"/>
            </g>
            <g class="wn-ear-r" style="transform-origin: 71px 39px;">
              <path d="M 75 42 L 79 21 L 62 32 Z" fill="${b.id === "ragdoll" ? b.bodyDark : b.body}" stroke="${b.bodyDark}" stroke-width="1.15" stroke-linejoin="round"/>
              <path d="M 72.8 39 L 75.2 25.8 L 64.8 33.5 Z" fill="${b.earInner}" opacity="0.9"/>
            </g>
            <path d="M 35 48 C 35 33 45 29 56 29 C 67 29 77 33 77 48 C 77 59 67 65 56 65 C 45 65 35 59 35 48 Z" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
            ${foreheadMark}
            <ellipse cx="56" cy="56" rx="11" ry="6.5" fill="${b.belly}" opacity="0.84"/>
            ${renderAlmondCatEyes(47.2, 64.8, 48.5, false, true)}
            <path d="M 54 52.5 L 58 52.5 L 56 54.8 Z" fill="#E38983"/>
            <path d="M 51.5 56.5 Q 53.8 58.8 56 56.3 Q 58.2 58.8 60.5 56.5" fill="none" stroke="#3B2B22" stroke-width="1.35" stroke-linecap="round"/>
            ${renderWhiskers(56, 54.5, 0.96)}
            ${buildAccessorySvg(pet?.accessory, "cat", isVisiting, pose)}
          </g>
        </svg>`;
    }

    // POSE 7B: Cat Instinct — Pounce Crouch (Butt-Wiggle Hunting Stance + Twitching Tail!)
    if (pose === "pounce") {
      return `
        <svg class="wn-pet-svg is-cat is-pounce" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="55" cy="96" rx="35" ry="6" fill="rgba(38, 22, 10, 0.19)"/>
          <g class="wn-cat-wiggle" style="transform-origin: 54px 82px;">
            <g class="wn-tail-flick" style="transform-origin: 24px 66px;">
              <path d="M 24 66 C 11 58 9 39 19 32 C 25 28 28 34 25 38" fill="none" stroke="${b.body}" stroke-width="6.4" stroke-linecap="round"/>
            </g>
            <path d="M 24 72 C 26 54 45 55 58 68 C 68 78 79 81 85 83 C 85 90 73 93 56 90 C 38 87 23 82 24 72 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            ${isTabby ? `<path d="M 35 61 Q 38 69 36 75 M 45 64 Q 48 72 46 78" fill="none" stroke="${b.stripe}" stroke-width="1.9" stroke-linecap="round" opacity="0.54"/>` : ""}
            <ellipse cx="32" cy="92.5" rx="6.5" ry="3.4" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.95"/>
            <path d="M 73 86 Q 86 90 95 92" fill="none" stroke="${b.body}" stroke-width="5.8" stroke-linecap="round"/>
            <ellipse cx="96.5" cy="92.5" rx="4.6" ry="2.6" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.85"/>
            <path d="M 72 67 L 68 51 L 81 61 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>
            <path d="M 85 65 L 94 52 L 95 69 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>
            <ellipse cx="83" cy="74" rx="14" ry="11.5" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
            <ellipse cx="85" cy="79" rx="7.5" ry="4.8" fill="${b.belly}" opacity="0.86"/>
            <circle cx="78.5" cy="73.2" r="4.1" fill="#18100B"/><circle cx="77.2" cy="71.6" r="1.4" fill="#FFF"/>
            <circle cx="89" cy="73.2" r="4.1" fill="#18100B"/><circle cx="87.7" cy="71.6" r="1.4" fill="#FFF"/>
            <path d="M 84.5 77.2 L 87.6 77.2 L 86 79.2 Z" fill="#E38983"/>
          </g>
        </svg>`;
    }

    // POSE 7C: Cat Instinct — Belly Roll (Upside-Down Happy Wiggle Showing Soft Cream Tummy!)
    if (pose === "belly_roll") {
      return `
        <svg class="wn-pet-svg is-cat is-belly-roll" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="96" rx="36" ry="6.2" fill="rgba(38, 22, 10, 0.18)"/>
          <g class="wn-roll-rock" style="transform-origin: 56px 86px;">
            <path d="M 84 85 C 97 82 101 70 93 64" fill="none" stroke="${b.body}" stroke-width="6.5" stroke-linecap="round"/>
            <path d="M 24 85 C 24 68 42 66 64 68 C 82 70 89 79 84 89 C 77 96 30 96 24 85 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            <ellipse cx="58" cy="77" rx="19" ry="9.5" fill="${b.belly}" opacity="0.94"/>
            <g class="wn-paw-kick-a" style="transform-origin: 48px 70px;">
              <path d="M 48 70 Q 44 58 49 52" fill="none" stroke="${b.body}" stroke-width="5.6" stroke-linecap="round"/>
              <ellipse cx="49.5" cy="51.5" rx="4.2" ry="3.2" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
              <circle cx="49.5" cy="51.8" r="1.4" fill="#F09C92"/>
            </g>
            <g class="wn-paw-kick-b" style="transform-origin: 67px 70px;">
              <path d="M 67 70 Q 70 57 65 52" fill="none" stroke="${b.body}" stroke-width="5.6" stroke-linecap="round"/>
              <ellipse cx="64.5" cy="51.5" rx="4.2" ry="3.2" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
              <circle cx="64.5" cy="51.8" r="1.4" fill="#F09C92"/>
            </g>
            <g transform="translate(32, 78) rotate(-18)">
              <path d="M -11 -7 L -16 -20 L -3 -12 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.1"/>
              <path d="M 7 -11 L 15 -22 L 13 -7 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.1"/>
              <ellipse cx="0" cy="0" rx="14.5" ry="12" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
              <ellipse cx="0" cy="4.5" rx="8" ry="4.6" fill="${b.belly}" opacity="0.86"/>
              <path d="M -8 -1 Q -5 -4.5 -2 -1 M 3 -1 Q 6 -4.5 9 -1" fill="none" stroke="#2A1D15" stroke-width="1.8" stroke-linecap="round"/>
              <path d="M -1.5 2.5 L 1.8 2.5 L 0.2 4.5 Z" fill="#E38983"/>
              <path d="M -3.5 6 Q -1.5 8 0.2 5.8 Q 2 8 4 6" fill="none" stroke="#3B2B22" stroke-width="1.2" stroke-linecap="round"/>
            </g>
          </g>
        </svg>`;
    }

    // POSE 7D: Cat Instinct — Batting a Bouncing Coral Yarn Ball!
    if (pose === "bat_yarn") {
      return `
        <svg class="wn-pet-svg is-cat is-bat-yarn" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="52" cy="96" rx="28" ry="6.2" fill="rgba(38, 22, 10, 0.19)"/>
          <g class="wn-pet-tail" style="transform-origin: 30px 82px;">
            <path d="M 30 82 C 13 78 10 56 20 45 C 25 40 30 45 27 51" fill="none" stroke="${b.body}" stroke-width="6.8" stroke-linecap="round"/>
          </g>
          <g class="wn-pet-body">
            <path d="M 29 86 C 28 65 40 56 54 57 C 68 58 74 68 70 86 C 67 94 31 94 29 86 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            <path d="M 43 66 Q 53 63 62 67 C 63 78 58 90 52 90 C 46 90 42 78 43 66 Z" fill="${b.belly}" opacity="0.92"/>
            <ellipse cx="43" cy="92" rx="6" ry="3.6" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.95"/>
            <g class="wn-paw-swat" style="transform-origin: 64px 72px;">
              <path d="M 64 72 Q 77 73 84 82" fill="none" stroke="${b.body}" stroke-width="6.4" stroke-linecap="round"/>
              <ellipse cx="85" cy="83" rx="4.8" ry="3.5" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            </g>
            <g class="wn-head-tilt" style="transform-origin: 55px 54px;">
              <path d="M 39 41 L 35 20 L 50 31 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.15" stroke-linejoin="round"/>
              <path d="M 71 41 L 76 21 L 60 31 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.15" stroke-linejoin="round"/>
              <path d="M 37 48 C 37 33 46 29 56 29 C 66 29 75 33 75 48 C 75 59 66 64 56 64 C 46 64 37 59 37 48 Z" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
              ${foreheadMark}
              <ellipse cx="56" cy="55.5" rx="10.5" ry="6.2" fill="${b.belly}" opacity="0.86"/>
              ${renderAlmondCatEyes(48.5, 64.5, 48, false, false)}
              <path d="M 54.5 52.2 L 58 52.2 L 56.2 54.4 Z" fill="#E38983"/>
              <path d="M 52 56 Q 54 58.2 56.2 56 Q 58.2 58.2 60 56" fill="none" stroke="#3B2B22" stroke-width="1.3" stroke-linecap="round"/>
              ${renderWhiskers(56, 54, 0.9)}
            </g>
          </g>
          <g class="wn-yarn-bounce" style="transform-origin: 94px 89px;">
            <circle cx="94" cy="89" r="7.5" fill="#D9735B" stroke="#9B4633" stroke-width="1.1"/>
            <path d="M 88 86 Q 94 82 100 87 M 87.5 91 Q 94 88 100.5 92 M 90 83 Q 95 90 92 96" fill="none" stroke="#F8C8B8" stroke-width="1" opacity="0.85"/>
            <path d="M 101 91 Q 107 95 103 97" fill="none" stroke="#D9735B" stroke-width="1.4" stroke-linecap="round"/>
          </g>
        </svg>`;
    }

    // POSE 7E: Cat Instinct — Blissful Kneading (Alternating Front Paws Making Biscuits!)
    if (pose === "knead") {
      return `
        <svg class="wn-pet-svg is-cat is-knead" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="96" rx="30" ry="6.4" fill="rgba(38, 22, 10, 0.19)"/>
          <g class="wn-pet-tail" style="transform-origin: 76px 85px;">
            <path d="M 76 85 C 94 83 99 68 92 54" fill="none" stroke="${b.body}" stroke-width="7" stroke-linecap="round"/>
          </g>
          <g class="wn-pet-body">
            <path d="M 32 86 C 30 64 41 56 56 56 C 71 56 81 64 79 86 C 77 94 34 94 32 86 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            <path d="M 45 66 Q 56 63 67 66 C 68 78 63 90 56 90 C 49 90 44 78 45 66 Z" fill="${b.belly}" opacity="0.92"/>
            <g class="wn-knead-l" style="transform-origin: 48px 80px;">
              <path d="M 48 79 L 47 91" stroke="${b.body}" stroke-width="6.5" stroke-linecap="round"/>
              <ellipse cx="47" cy="92" rx="5.8" ry="3.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
            </g>
            <g class="wn-knead-r" style="transform-origin: 64px 80px;">
              <path d="M 64 79 L 65 91" stroke="${b.body}" stroke-width="6.5" stroke-linecap="round"/>
              <ellipse cx="65" cy="92" rx="5.8" ry="3.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
            </g>
            <g class="wn-ear-l" style="transform-origin: 41px 38px;">
              <path d="M 36 41 L 32 19 L 50 31 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.15" stroke-linejoin="round"/>
              <path d="M 38.4 38.5 L 36 23.8 L 47.4 32.8 Z" fill="${b.earInner}" opacity="0.92"/>
            </g>
            <g class="wn-ear-r" style="transform-origin: 71px 38px;">
              <path d="M 76 41 L 80 19 L 62 31 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.15" stroke-linejoin="round"/>
              <path d="M 73.6 38.5 L 76 23.8 L 64.6 32.8 Z" fill="${b.earInner}" opacity="0.92"/>
            </g>
            <path d="M 35 48 C 35 33 45 28 56 28 C 67 28 77 33 77 48 C 77 59 67 65 56 65 C 45 65 35 59 35 48 Z" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
            ${foreheadMark}
            <ellipse cx="56" cy="56" rx="11.5" ry="6.6" fill="${b.belly}" opacity="0.86"/>
            ${renderAlmondCatEyes(47.2, 64.8, 48, true, false)}
            <ellipse cx="39" cy="53" rx="3.8" ry="2" fill="#F09C92" opacity="0.64"/>
            <ellipse cx="73" cy="53" rx="3.8" ry="2" fill="#F09C92" opacity="0.64"/>
            <path d="M 54 52 L 58 52 L 56 54.4 Z" fill="#E38983"/>
            <path d="M 51.5 56 Q 53.8 58.6 56 55.8 Q 58.2 58.6 60.5 56" fill="none" stroke="#3B2B22" stroke-width="1.4" stroke-linecap="round"/>
            ${renderWhiskers(56, 54.2, 0.96)}
          </g>
        </svg>`;
    }

    // POSE 7F: Cat Instinct — High-Energy Zoomies Gallop (Puffed Tail + Speed Dust!)
    if (pose === "zoomies") {
      return `
        <svg class="wn-pet-svg is-cat is-zoomies" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="98" rx="28" ry="4.8" fill="rgba(38, 22, 10, 0.14)"/>
          <g class="wn-zoomie-bound" style="transform-origin: 56px 72px;">
            <path d="M 6 88 Q 14 84 20 88 M 10 94 Q 17 91 24 94" fill="none" stroke="rgba(220,196,162,0.75)" stroke-width="2" stroke-linecap="round"/>
            <path d="M 27 63 C 12 58 7 42 15 32 C 20 27 26 32 23 39" fill="none" stroke="${b.body}" stroke-width="8.4" stroke-linecap="round"/>
            <path d="M 33 69 Q 20 79 13 87" fill="none" stroke="${b.bodyDark}" stroke-width="5.6" stroke-linecap="round"/>
            <path d="M 39 70 Q 28 83 22 92" fill="none" stroke="${b.body}" stroke-width="5.8" stroke-linecap="round"/>
            <path d="M 27 63 C 34 49 60 47 77 54 C 83 57 82 68 72 72 C 55 76 32 75 27 63 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            <path d="M 73 65 Q 87 68 97 76" fill="none" stroke="${b.body}" stroke-width="5.8" stroke-linecap="round"/>
            <ellipse cx="98" cy="77" rx="4.4" ry="2.5" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.85"/>
            <path d="M 71 39 L 67 21 L 79 32 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>
            <path d="M 82 35 L 92 22 L 93 39 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>
            <ellipse cx="83" cy="45" rx="13.5" ry="11.5" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
            ${renderAlmondCatEyes(78.5, 89, 44, true, false)}
            <path d="M 84.5 48.2 L 87.8 48.2 L 86.2 50.2 Z" fill="#E38983"/>
          </g>
        </svg>`;
    }

    // POSE 8: Elegant Seated Cat (Slim Upright Posture, Tall Pointed Ears, Wrapping Plumed Tail!)
    const isHappy = pose === "happy" || pose === "excited" || pose === "purring" || pose === "playful";
    const isTilt = pose === "curious_tilt";
    const suitcaseSvg = isVisiting
      ? `<g transform="translate(87, 79)"><rect x="-11" y="-8" width="22" height="17" rx="4" fill="#A66542" stroke="#6B3C22" stroke-width="1.2"/><path d="M -5 -8 L -5 -12 L 5 -12 L 5 -8" fill="none" stroke="#6B3C22" stroke-width="1.5"/><line x1="-10" y1="-1" x2="10" y2="-1" stroke="#E8C284" stroke-width="1.4"/></g>`
      : "";

    return `
      <svg class="wn-pet-svg is-cat is-${pose}" viewBox="0 0 112 108" aria-hidden="true">
        ${defs}
        <ellipse cx="56" cy="96" rx="27" ry="6.2" fill="rgba(38, 22, 10, 0.19)"/>
        <g class="wn-pet-tail" style="transform-origin: 73px 85px;">
          <path d="M 73 86 C 93 84 100 66 93 48 C 90 40 83 41 84 48 C 85 56 83 72 72 78" fill="none" stroke="${b.body}" stroke-width="7.2" stroke-linecap="round"/>
          <path d="M 73 86 C 93 84 100 66 93 48" fill="none" stroke="${b.bodyDark}" stroke-width="1" stroke-linecap="round" opacity="0.44"/>
          ${isTabby ? `<path d="M 87 74 L 93 70 M 92 62 L 97 60" stroke="${b.stripe}" stroke-width="2" stroke-linecap="round" opacity="0.62"/>` : ""}
          <circle cx="92.5" cy="47.5" r="3.4" fill="${b.belly}" opacity="0.9"/>
        </g>
        <g class="wn-pet-body">
          <path d="M 35 86 C 33 65 42 56 56 56 C 70 56 79 65 77 86 C 75 94 37 94 35 86 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
          <path d="M 39 63 Q 56 54 73 63" fill="none" stroke="${rimCol}" stroke-width="1.7" stroke-linecap="round"/>
          <path d="M 46 66 Q 56 63 66 66 C 67 78 62 91 56 91 C 50 91 45 78 46 66 Z" fill="${b.belly}" opacity="0.92"/>
          ${
            isHappy
              ? `<g class="wn-paw-wave" style="transform-origin: 46px 74px;"><path d="M 46 74 Q 38 66 36 60" fill="none" stroke="${b.body}" stroke-width="6.8" stroke-linecap="round"/>
                 <ellipse cx="35.5" cy="59.2" rx="4.6" ry="3.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.95"/>
                 <circle cx="35.5" cy="59.8" r="1.5" fill="#F0A59B" opacity="0.82"/></g>
                 <ellipse cx="62.5" cy="91.8" rx="5.8" ry="3.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>`
              : `<ellipse cx="49.5" cy="91.8" rx="5.8" ry="3.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
                 <ellipse cx="62.5" cy="91.8" rx="5.8" ry="3.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
                 <line x1="47.8" y1="92.6" x2="47.8" y2="94.5" stroke="${b.bodyDark}" stroke-width="0.8" opacity="0.45"/>
                 <line x1="51.2" y1="92.6" x2="51.2" y2="94.5" stroke="${b.bodyDark}" stroke-width="0.8" opacity="0.45"/>
                 <line x1="60.8" y1="92.6" x2="60.8" y2="94.5" stroke="${b.bodyDark}" stroke-width="0.8" opacity="0.45"/>
                 <line x1="64.2" y1="92.6" x2="64.2" y2="94.5" stroke="${b.bodyDark}" stroke-width="0.8" opacity="0.45"/>`
          }
          <g class="${isTilt ? "wn-head-tilt" : "wn-pet-head-live"}" style="transform-origin: 56px 56px;">
            <g class="wn-ear-l" style="transform-origin: 41px 37px;">
              <path d="M 36 40 L 32 18 L 50 30 Z" fill="${b.id === "ragdoll" ? b.bodyDark : b.body}" stroke="${b.bodyDark}" stroke-width="1.15" stroke-linejoin="round"/>
              <path d="M 38.4 37.5 L 36 22.8 L 47.4 31.8 Z" fill="${b.earInner}" opacity="0.92"/>
            </g>
            <g class="wn-ear-r" style="transform-origin: 71px 37px;">
              <path d="M 76 40 L 80 18 L 62 30 Z" fill="${b.id === "ragdoll" ? b.bodyDark : b.body}" stroke="${b.bodyDark}" stroke-width="1.15" stroke-linejoin="round"/>
              <path d="M 73.6 37.5 L 76 22.8 L 64.6 31.8 Z" fill="${b.earInner}" opacity="0.92"/>
            </g>
            <path d="M 35 47 C 35 32 45 27 56 27 C 67 27 77 32 77 47 C 77 58 67 65 56 65 C 45 65 35 58 35 47 Z" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
            ${foreheadMark}
            <ellipse cx="56" cy="56" rx="11.5" ry="6.8" fill="${b.belly}" opacity="0.86"/>
            ${renderAlmondCatEyes(47.2, 64.8, 47.2, isHappy, false)}
            <ellipse cx="39" cy="52.6" rx="3.4" ry="1.8" fill="#F09C92" opacity="${isHappy ? 0.62 : 0.4}"/>
            <ellipse cx="73" cy="52.6" rx="3.4" ry="1.8" fill="#F09C92" opacity="${isHappy ? 0.62 : 0.4}"/>
            <path d="M 54 51.8 L 58 51.8 L 56 54.2 Z" fill="#E38983"/>
            <path d="M 51.5 56 Q 53.8 58.6 56 55.8 Q 58.2 58.6 60.5 56" fill="none" stroke="#3B2B22" stroke-width="1.4" stroke-linecap="round"/>
            ${renderWhiskers(56, 54, 0.98)}
            ${buildAccessorySvg(pet?.accessory, "cat", isVisiting, pose)}
          </g>
        </g>
        ${suitcaseSvg}
      </svg>`;
  }

  /* ==================== ANATOMICALLY DISTINCT STORYBOOK DOG SVG (9 POSES) ==================== */
  function buildDogSvg(pet, opts = {}) {
    const b = DOG_BREEDS[pet?.breed] || DOG_BREEDS.shiba;
    const rawPose = opts.pose || pet?.mood || "cozy";
    const pose = rawPose === "sleepy" ? "curled_sleep" : rawPose;
    const isVisiting = Boolean(pet?.visit?.active) || pose === "visiting";
    const holdingMail = Boolean(opts.holdingMail) && pose !== "curled_sleep" && pose !== "eat" && pose !== "drink";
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
          <path d="M ${cx1 - 4.6} ${cy + 1} Q ${cx1} ${cy - 4} ${cx1 + 4.6} ${cy + 1}" fill="none" stroke="#281C14" stroke-width="2.1" stroke-linecap="round"/>
          <path d="M ${cx2 - 4.6} ${cy + 1} Q ${cx2} ${cy - 4} ${cx2 + 4.6} ${cy + 1}" fill="none" stroke="#281C14" stroke-width="2.1" stroke-linecap="round"/>`;
      }
      if (sleepy) {
        return `
          <path d="M ${cx1 - 4.5} ${cy} Q ${cx1} ${cy + 2.6} ${cx1 + 4.5} ${cy}" fill="none" stroke="#281C14" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M ${cx2 - 4.5} ${cy} Q ${cx2} ${cy + 2.6} ${cx2 + 4.5} ${cy}" fill="none" stroke="#281C14" stroke-width="1.8" stroke-linecap="round"/>`;
      }
      const makeEye = (cx) => `
        <g>
          <circle cx="${cx}" cy="${cy + eyeDy}" r="4.2" fill="#2A1D14"/>
          <circle cx="${cx}" cy="${cy + eyeDy + 0.3}" r="2.9" fill="#462F20" opacity="0.65"/>
          <circle cx="${cx}" cy="${cy + eyeDy}" r="2.1" fill="#18100A"/>
          <circle cx="${cx - 1.3}" cy="${cy + eyeDy - 1.4}" r="1.4" fill="#FFFFFF"/>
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
      // Classic thick Shiba triangular forward-tilted ears
      return `
        <g class="wn-ear-l" style="transform-origin: 39px 36px;">
          <path d="M 33 41 L 29 21 Q 40 21 48 31 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.2" stroke-linejoin="round"/>
          <path d="M 35.5 38 L 33 25.5 L 44.5 32.2 Z" fill="${b.belly}" opacity="0.92"/>
        </g>
        <g class="wn-ear-r" style="transform-origin: 73px 36px;">
          <path d="M 79 41 L 83 21 Q 72 21 64 31 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.2" stroke-linejoin="round"/>
          <path d="M 76.5 38 L 79 25.5 L 67.5 32.2 Z" fill="${b.belly}" opacity="0.92"/>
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
      // Wider plush Shiba cheeks tapering to sturdy muzzle
      return `<path d="M 30 49 C 29 33 41 26 56 26 C 71 26 83 33 82 49 C 83 61 71 67 56 67 C 41 67 29 61 30 49 Z" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.2"/>`;
    };

    const renderFacialMarkings = () => {
      if (b.id === "shiba") {
        return `
          <path d="M 31 51 Q 44 46 56 52 Q 68 46 81 51 C 81 62 70 67 56 67 C 42 67 31 62 31 51 Z" fill="${b.belly}" opacity="0.96"/>
          <ellipse cx="56" cy="55.5" rx="11.5" ry="7.8" fill="#FFFDF7" opacity="0.9"/>
          <ellipse cx="46.5" cy="40" rx="3.4" ry="2.2" fill="${b.belly}"/>
          <ellipse cx="65.5" cy="40" rx="3.4" ry="2.2" fill="${b.belly}"/>`;
      }
      if (b.id === "corgi" || b.id === "border") {
        return `
          <path d="M 52 27 Q 56 26 60 27 L 58.5 52 L 53.5 52 Z" fill="${b.belly}" opacity="0.96"/>
          <path d="M 36 53 Q 56 48 76 53 C 76 64 67 68 56 68 C 45 68 36 64 36 53 Z" fill="${b.belly}" opacity="0.95"/>`;
      }
      return `<ellipse cx="56" cy="56.5" rx="14.5" ry="9" fill="${b.belly}" opacity="0.9"/>`;
    };

    const renderDogTail = (originX = 78, originY = 78, flip = false) => {
      const dir = flip ? -1 : 1;
      if (b.id === "corgi") {
        return `<ellipse cx="${originX + 4 * dir}" cy="${originY + 2}" rx="6.5" ry="5.5" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>`;
      }
      if (b.id === "shiba") {
        return `
          <g class="wn-pet-tail-dog" style="transform-origin: ${originX}px ${originY}px;">
            <path d="M ${originX} ${originY + 2} C ${originX + 17 * dir} ${originY - 2} ${originX + 18 * dir} ${originY - 23} ${originX + 5 * dir} ${originY - 19} C ${originX + 1 * dir} ${originY - 16} ${originX + 3 * dir} ${originY - 10} ${originX + 8 * dir} ${originY - 12}" fill="none" stroke="${b.body}" stroke-width="9.2" stroke-linecap="round"/>
            <path d="M ${originX + 2 * dir} ${originY - 1} C ${originX + 13 * dir} ${originY - 4} ${originX + 14 * dir} ${originY - 17} ${originX + 6 * dir} ${originY - 16}" fill="none" stroke="${b.belly}" stroke-width="4" stroke-linecap="round" opacity="0.88"/>
          </g>`;
      }
      return `
        <g class="wn-pet-tail-dog" style="transform-origin: ${originX}px ${originY}px;">
          <path d="M ${originX} ${originY + 4} C ${originX + 17 * dir} ${originY + 1} ${originX + 21 * dir} ${originY - 15} ${originX + 13 * dir} ${originY - 22}" fill="none" stroke="${b.body}" stroke-width="8.5" stroke-linecap="round"/>
          <path d="M ${originX} ${originY + 4} C ${originX + 17 * dir} ${originY + 1} ${originX + 21 * dir} ${originY - 15} ${originX + 13 * dir} ${originY - 22}" fill="none" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linecap="round" opacity="0.45"/>
        </g>`;
    };

    const renderProfileDogHead = (cx = 81, cy = 48, happy = false, sniff = false) => {
      const earSvg = b.id === "golden"
        ? `<path d="M ${cx - 8} ${cy - 8} C ${cx - 17} ${cy - 2} ${cx - 16} ${cy + 12} ${cx - 8} ${cy + 11} Z" fill="${b.bodyDark}" stroke="#8D6124" stroke-width="1"/>`
        : `<path d="M ${cx - 12} ${cy - 7} L ${cx - 15} ${cy - 23} L ${cx - 2} ${cy - 12} Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>
           <path d="M ${cx + 2} ${cy - 10} L ${cx + 9} ${cy - 22} L ${cx + 10} ${cy - 7} Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.1" stroke-linejoin="round"/>`;
      return `
        <g>
          ${earSvg}
          <ellipse cx="${cx}" cy="${cy}" rx="15" ry="13.5" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
          <!-- Distinct protruding canine snout/muzzle! -->
          <path d="M ${cx + 7} ${cy - 3} Q ${cx + 22} ${cy - 1} ${cx + 22} ${cy + 5.5} Q ${cx + 21} ${cy + 11.5} ${cx + 7} ${cy + 10.5} Z" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1.1"/>
          <ellipse cx="${cx + 4}" cy="${cy + 6}" rx="9.5" ry="6.2" fill="${b.belly}" opacity="0.94"/>
          ${b.id === "shiba" ? `<ellipse cx="${cx + 2}" cy="${cy - 6.5}" rx="2.6" ry="1.6" fill="${b.belly}"/>` : ""}
          ${happy
            ? `<path d="M ${cx + 1} ${cy - 1} Q ${cx + 5} ${cy - 5} ${cx + 9} ${cy - 1}" fill="none" stroke="#281C14" stroke-width="2" stroke-linecap="round"/>`
            : `<circle cx="${cx + 4.5}" cy="${cy - 1.5}" r="3.4" fill="#241810"/><circle cx="${cx + 3.4}" cy="${cy - 2.6}" r="1.2" fill="#FFF"/>`}
          <ellipse cx="${cx + 20.5}" cy="${cy + 3}" rx="3.8" ry="2.8" fill="#231914"/>
          <circle cx="${cx + 19.5}" cy="${cy + 2.1}" r="1" fill="rgba(255,255,255,0.65)"/>
          <path d="M ${cx + 11} ${cy + 7.5} Q ${cx + 16} ${cy + 10.2} ${cx + 19.5} ${cy + 7.8}" fill="none" stroke="#3B2B22" stroke-width="1.3" stroke-linecap="round"/>
          ${!sniff ? `<path d="M ${cx + 13.5} ${cy + 9} Q ${cx + 15.8} ${cy + 15} ${cx + 17.8} ${cy + 9} Z" fill="#EC8C87" stroke="#C5615C" stroke-width="0.7"/>` : ""}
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

    // POSE 1: Curled Sleeping Dog (Distinct Snout, Black Nose & Fluffy Cream Ruff!)
    if (pose === "curled_sleep") {
      return `
        <svg class="wn-pet-svg is-dog is-sleepy" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="96" rx="37" ry="7.8" fill="rgba(38, 22, 10, 0.21)"/>
          <g class="wn-pet-body">
            <path d="M 24 83 C 23 61 45 54 67 58 C 86 62 93 74 88 86 C 83 95 34 96 24 83 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.25"/>
            <path d="M 33 63 Q 58 53 83 66" fill="none" stroke="${rimCol}" stroke-width="1.9" stroke-linecap="round"/>
            <path d="M 82 78 C 94 74 95 60 83 61 C 76 62 76 70 82 71" fill="none" stroke="${b.body}" stroke-width="8.5" stroke-linecap="round"/>
            <ellipse cx="44" cy="76" rx="18" ry="14" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.15"/>
            <path d="M 29 67 L 26 54 L 39 60 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.1"/>
            <path d="M 55 62 L 60 52 L 48 57 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.1"/>
            <path d="M 26 78 Q 37 74 52 78 Q 52 88 38 89 Q 25 88 26 78 Z" fill="${b.belly}" opacity="0.95"/>
            <path d="M 35 74.5 Q 39 78 42.5 74.5 M 48 74.5 Q 52 78 55.5 74.5" fill="none" stroke="#281C14" stroke-width="1.75" stroke-linecap="round"/>
            <ellipse cx="38" cy="82" rx="4.2" ry="3" fill="#231914"/>
            <circle cx="36.8" cy="81" r="1" fill="rgba(255,255,255,0.65)"/>
            <ellipse cx="26" cy="87" rx="7.5" ry="4" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.95"/>
          </g>
        </svg>`;
    }

    // POSE 2: Energetic Side-Profile Trotting Shiba / Puppy (Protruding Snout + Curled Tail!)
    if (pose === "walk") {
      return `
        <svg class="wn-pet-svg is-dog is-walk" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="97" rx="34" ry="6.5" fill="rgba(38, 22, 10, 0.18)"/>
          ${renderDogTail(27, 63, true)}
          <g class="wn-leg-b" style="transform-origin: 34px 75px;">
            <path d="M 34 74 Q 30 85 26 94" fill="none" stroke="${b.bodyDark}" stroke-width="7.4" stroke-linecap="round"/>
            <ellipse cx="25.5" cy="94.5" rx="4.8" ry="2.8" fill="${b.belly}"/>
          </g>
          <g class="wn-leg-b" style="transform-origin: 65px 74px;">
            <path d="M 65 74 Q 61 84 59 94" fill="none" stroke="${b.bodyDark}" stroke-width="7" stroke-linecap="round"/>
            <ellipse cx="58.5" cy="94.5" rx="4.6" ry="2.6" fill="${b.belly}"/>
          </g>
          <g class="wn-pet-body">
            <path d="M 26 68 C 28 52 57 52 73 59 C 80 63 80 77 71 81 C 54 84 30 83 26 68 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            <path d="M 38 78 Q 56 83 72 76" fill="none" stroke="${b.belly}" stroke-width="6.5" stroke-linecap="round" opacity="0.92"/>
            <g class="wn-leg-a" style="transform-origin: 39px 75px;">
              <path d="M 39 75 Q 43 85 47 94" fill="none" stroke="${b.body}" stroke-width="7.6" stroke-linecap="round"/>
              <ellipse cx="48" cy="94.5" rx="5.2" ry="2.9" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            </g>
            <g class="wn-leg-a" style="transform-origin: 70px 73px;">
              <path d="M 70 74 Q 75 84 79 94" fill="none" stroke="${b.body}" stroke-width="7.4" stroke-linecap="round"/>
              <ellipse cx="80" cy="94.5" rx="5.2" ry="2.9" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            </g>
            <g class="wn-pet-head">
              ${renderProfileDogHead(77, 48, false, false)}
            </g>
            ${buildAccessorySvg(pet?.accessory, "dog", isVisiting, pose)}
          </g>
        </svg>`;
    }

    // POSE 3: Classic Dog Play-Bow (Front Elbows Down, Rump High, Tail Wagging Wildly!)
    if (pose === "play_bow") {
      return `
        <svg class="wn-pet-svg is-dog is-playbow" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="96" rx="36" ry="6.5" fill="rgba(38, 22, 10, 0.19)"/>
          ${renderDogTail(25, 50, true)}
          <g class="wn-pet-body">
            <path d="M 28 58 Q 25 76 25 93" fill="none" stroke="${b.bodyDark}" stroke-width="7.2" stroke-linecap="round"/>
            <path d="M 35 60 Q 35 77 37 93" fill="none" stroke="${b.body}" stroke-width="7.4" stroke-linecap="round"/>
            <ellipse cx="38" cy="94" rx="5.2" ry="2.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            <path d="M 23 58 C 25 43 44 43 56 59 C 67 74 75 79 81 82 C 83 88 73 91 59 87 C 43 82 23 72 23 58 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            <path d="M 68 85 Q 83 90 95 92" fill="none" stroke="${b.body}" stroke-width="7" stroke-linecap="round"/>
            <ellipse cx="96.5" cy="92.5" rx="5.2" ry="2.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            <g class="wn-pet-head">
              ${renderProfileDogHead(79, 69, true, false)}
            </g>
          </g>
        </svg>`;
    }

    // POSE 4: Curious Sniffing on the Wool Rug!
    if (pose === "sniff") {
      return `
        <svg class="wn-pet-svg is-dog is-sniff" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="96" rx="35" ry="6.5" fill="rgba(38, 22, 10, 0.18)"/>
          ${renderDogTail(25, 62, true)}
          <g class="wn-pet-body">
            <path d="M 33 74 Q 30 85 28 94" fill="none" stroke="${b.bodyDark}" stroke-width="7" stroke-linecap="round"/>
            <path d="M 40 75 Q 42 85 43 94" fill="none" stroke="${b.body}" stroke-width="7.4" stroke-linecap="round"/>
            <ellipse cx="44" cy="94.5" rx="5" ry="2.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            <path d="M 65 75 Q 67 85 69 94" fill="none" stroke="${b.body}" stroke-width="7.2" stroke-linecap="round"/>
            <ellipse cx="70" cy="94.5" rx="5" ry="2.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            <path d="M 24 67 C 27 52 54 53 71 62 C 78 66 78 78 69 81 C 52 84 28 82 24 67 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            <g class="wn-eat-head" style="transform-origin: 73px 70px;">
              ${renderProfileDogHead(82, 74, false, true)}
            </g>
          </g>
        </svg>`;
    }

    // POSE 5: Eating / Drinking at Dog Bowl!
    if (pose === "eat" || pose === "drink") {
      return `
        <svg class="wn-pet-svg is-dog is-eat" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="54" cy="96" rx="34" ry="6.5" fill="rgba(38, 22, 10, 0.19)"/>
          ${renderDogTail(24, 65, true)}
          <g class="wn-pet-body">
            <path d="M 32 75 Q 29 85 28 94" fill="none" stroke="${b.bodyDark}" stroke-width="7" stroke-linecap="round"/>
            <path d="M 39 76 Q 41 85 42 94" fill="none" stroke="${b.body}" stroke-width="7.4" stroke-linecap="round"/>
            <ellipse cx="43" cy="94.5" rx="5" ry="2.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            <path d="M 64 76 Q 66 85 67 94" fill="none" stroke="${b.body}" stroke-width="7.2" stroke-linecap="round"/>
            <ellipse cx="68" cy="94.5" rx="5" ry="2.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            <path d="M 23 68 C 26 53 53 54 70 63 C 77 67 77 79 68 82 C 51 85 27 83 23 68 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            <g class="wn-eat-head" style="transform-origin: 72px 72px;">
              ${renderProfileDogHead(82, 75, true, pose === "eat")}
            </g>
          </g>
        </svg>`;
    }

    // POSE 6: Chin-Resting Relaxed Dog Lying Down (Outstretched Sturdy Front Paws!)
    if (pose === "loaf") {
      return `
        <svg class="wn-pet-svg is-dog is-loaf" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="95" rx="37" ry="7.4" fill="rgba(38, 22, 10, 0.19)"/>
          ${renderDogTail(83, 81)}
          <g class="wn-pet-body">
            <path d="M 24 85 C 22 65 37 56 56 56 C 75 56 90 65 88 85 C 86 93 26 93 24 85 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.25"/>
            <ellipse cx="56" cy="83" rx="20" ry="9" fill="${b.belly}" opacity="0.92"/>
            <ellipse cx="41" cy="89" rx="11" ry="4.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1.05"/>
            <ellipse cx="71" cy="89" rx="11" ry="4.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1.05"/>
            ${renderDogEars()}
            ${renderHeadShape()}
            ${renderFacialMarkings()}
            ${renderGlossyDogEyes(46.2, 65.8, 48.2, false, true)}
            <ellipse cx="56" cy="54" rx="4.4" ry="3.1" fill="#231914"/>
            <circle cx="54.8" cy="53" r="1.05" fill="rgba(255,255,255,0.68)"/>
            <path d="M 50.2 58 Q 53.5 60.5 56 58 Q 58.5 60.5 61.8 58" fill="none" stroke="#3B2B22" stroke-width="1.4" stroke-linecap="round"/>
            ${buildAccessorySvg(pet?.accessory, "dog", isVisiting, pose)}
          </g>
        </svg>`;
    }

    // POSE 6B: Dog Instinct — Tail Chase Spin (Energetic Playful Spin Chasing Curled Tail!)
    if (pose === "tail_chase") {
      return `
        <svg class="wn-pet-svg is-dog is-tail-chase" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="96" rx="34" ry="6.4" fill="rgba(38, 22, 10, 0.19)"/>
          <g class="wn-dog-spin" style="transform-origin: 56px 76px;">
            <path d="M 18 76 A 38 14 0 0 1 94 76" fill="none" stroke="rgba(218,176,112,0.55)" stroke-width="1.8" stroke-dasharray="6 5" stroke-linecap="round"/>
            ${renderDogTail(82, 68)}
            <path d="M 27 78 C 28 56 56 53 76 62 C 86 67 86 81 74 86 C 55 91 31 90 27 78 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            <ellipse cx="42" cy="91.5" rx="6.2" ry="3.4" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            <ellipse cx="70" cy="91.5" rx="6.2" ry="3.4" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            <g transform="translate(46, 56) rotate(16)">
              ${renderProfileDogHead(0, 0, true, false)}
            </g>
          </g>
        </svg>`;
    }

    // POSE 6C: Dog Instinct — Belly Rub Roll (Upside-Down Fluffy Belly + Kicking Paws!)
    if (pose === "belly_rub") {
      return `
        <svg class="wn-pet-svg is-dog is-belly-rub" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="96" rx="37" ry="6.4" fill="rgba(38, 22, 10, 0.19)"/>
          <g class="wn-roll-rock" style="transform-origin: 56px 86px;">
            ${renderDogTail(86, 82)}
            <path d="M 23 85 C 23 67 42 64 65 67 C 84 70 90 79 85 89 C 78 96 29 96 23 85 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.25"/>
            <ellipse cx="58" cy="76" rx="21" ry="10.5" fill="${b.belly}" opacity="0.96"/>
            <g class="wn-paw-kick-a" style="transform-origin: 48px 68px;">
              <path d="M 48 68 Q 43 56 48 50" fill="none" stroke="${b.body}" stroke-width="7.2" stroke-linecap="round"/>
              <ellipse cx="48.5" cy="49.5" rx="5" ry="3.6" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.95"/>
            </g>
            <g class="wn-paw-kick-b" style="transform-origin: 68px 68px;">
              <path d="M 68 68 Q 73 56 68 50" fill="none" stroke="${b.body}" stroke-width="7.2" stroke-linecap="round"/>
              <ellipse cx="67.5" cy="49.5" rx="5" ry="3.6" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.95"/>
            </g>
            <g transform="translate(32, 77) rotate(-16)">
              <path d="M -12 -6 L -15 -20 L -2 -12 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.15"/>
              <path d="M 7 -11 L 15 -21 L 13 -6 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.15"/>
              <ellipse cx="0" cy="0" rx="16" ry="13.5" fill="url(#${hgid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
              <ellipse cx="0" cy="5" rx="10" ry="6" fill="${b.belly}" opacity="0.95"/>
              <path d="M -8 -1 Q -5 -4.5 -2 -1 M 3 -1 Q 6 -4.5 9 -1" fill="none" stroke="#281C14" stroke-width="1.9" stroke-linecap="round"/>
              <ellipse cx="0" cy="3.5" rx="3.8" ry="2.6" fill="#231914"/>
              <path d="M -2.5 6.5 Q 0 12.5 2.5 6.5 Z" fill="#EF8C87" stroke="#C5625D" stroke-width="0.7"/>
            </g>
          </g>
        </svg>`;
    }

    // POSE 6D: Dog Instinct — Digging Rug / Hunting Buried Bone!
    if (pose === "dig_rug") {
      return `
        <svg class="wn-pet-svg is-dog is-dig-rug" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="96" rx="36" ry="6.4" fill="rgba(38, 22, 10, 0.19)"/>
          ${renderDogTail(24, 52, true)}
          <g class="wn-pet-body">
            <path d="M 28 58 Q 25 76 25 93" fill="none" stroke="${b.bodyDark}" stroke-width="7.2" stroke-linecap="round"/>
            <path d="M 35 60 Q 35 77 37 93" fill="none" stroke="${b.body}" stroke-width="7.4" stroke-linecap="round"/>
            <ellipse cx="38" cy="94" rx="5.2" ry="2.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            <path d="M 23 59 C 25 45 45 45 57 60 C 68 74 75 79 81 82 C 83 88 73 91 59 87 C 43 82 23 73 23 59 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            <g class="wn-dig-paw-a" style="transform-origin: 68px 82px;">
              <path d="M 68 82 Q 77 89 86 92" fill="none" stroke="${b.body}" stroke-width="7" stroke-linecap="round"/>
              <ellipse cx="87.5" cy="92.5" rx="5" ry="2.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            </g>
            <g class="wn-dig-paw-b" style="transform-origin: 65px 84px;">
              <path d="M 65 84 Q 73 91 81 94" fill="none" stroke="${b.bodyDark}" stroke-width="6.5" stroke-linecap="round"/>
              <ellipse cx="82.5" cy="94.5" rx="4.8" ry="2.6" fill="${b.belly}"/>
            </g>
            <g class="wn-eat-head" style="transform-origin: 74px 72px;">
              ${renderProfileDogHead(80, 74, true, true)}
            </g>
            <circle cx="96" cy="88" r="2.2" fill="#E6C38A" opacity="0.8"/>
            <circle cx="101" cy="83" r="1.6" fill="#E6C38A" opacity="0.65"/>
          </g>
        </svg>`;
    }

    // POSE 6E: Dog Instinct — Fetch Hop (Bouncing Joyfully with Tennis Ball!)
    if (pose === "fetch_hop") {
      return `
        <svg class="wn-pet-svg is-dog is-fetch-hop" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="98" rx="28" ry="5.5" fill="rgba(38, 22, 10, 0.16)"/>
          <g class="wn-dog-bounce" style="transform-origin: 56px 88px;">
            ${renderDogTail(77, 78)}
            <path d="M 29 85 C 27 64 38 55 56 55 C 74 55 85 64 83 85 C 81 94 31 94 29 85 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.25"/>
            <path d="M 38 66 Q 56 61 74 66 C 75 79 67 91 56 91 C 45 91 37 79 38 66 Z" fill="${b.belly}" opacity="0.96"/>
            <g class="wn-paw-wave" style="transform-origin: 42px 74px;">
              <path d="M 42 74 Q 33 65 32 58" fill="none" stroke="${b.body}" stroke-width="8" stroke-linecap="round"/>
              <ellipse cx="31.5" cy="57.5" rx="5.2" ry="4" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
            </g>
            <g class="wn-paw-wave-r" style="transform-origin: 70px 74px;">
              <path d="M 70 74 Q 79 65 80 58" fill="none" stroke="${b.body}" stroke-width="8" stroke-linecap="round"/>
              <ellipse cx="80.5" cy="57.5" rx="5.2" ry="4" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
            </g>
            ${renderDogEars()}
            ${renderHeadShape()}
            ${renderFacialMarkings()}
            ${renderGlossyDogEyes(46.2, 65.8, 46.2, true, false)}
            <ellipse cx="56" cy="53" rx="4.5" ry="3.1" fill="#231914"/>
            <path d="M 52.8 57 Q 56 65.5 59.2 57 Z" fill="#EF8C87" stroke="#C5625D" stroke-width="0.85"/>
          </g>
          <g class="wn-ball-hop" style="transform-origin: 84px 30px;">
            <circle cx="84" cy="30" r="7.2" fill="#B5DF48" stroke="#6E931F" stroke-width="1.15"/>
            <path d="M 79 25 Q 84 30 79 35 M 89 25 Q 84 30 89 35" fill="none" stroke="#F8FFDF" stroke-width="1.2"/>
          </g>
        </svg>`;
    }

    // POSE 6F: Dog Instinct — High-Energy Zoomies Sprint (Flying Ears + Happy Tongue!)
    if (pose === "zoomies") {
      return `
        <svg class="wn-pet-svg is-dog is-zoomies" viewBox="0 0 112 108" aria-hidden="true">
          ${defs}
          <ellipse cx="56" cy="98" rx="31" ry="5.2" fill="rgba(38, 22, 10, 0.14)"/>
          <g class="wn-zoomie-bound" style="transform-origin: 56px 72px;">
            <path d="M 5 88 Q 13 84 19 88 M 9 94 Q 16 91 23 94" fill="none" stroke="rgba(220,196,162,0.75)" stroke-width="2" stroke-linecap="round"/>
            ${renderDogTail(26, 61, true)}
            <path d="M 33 72 Q 20 82 13 89" fill="none" stroke="${b.bodyDark}" stroke-width="7.2" stroke-linecap="round"/>
            <path d="M 39 73 Q 28 85 23 93" fill="none" stroke="${b.body}" stroke-width="7.4" stroke-linecap="round"/>
            <path d="M 26 66 C 30 50 58 49 75 56 C 82 59 81 73 72 77 C 55 81 31 80 26 66 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.2"/>
            <path d="M 72 68 Q 86 73 96 81" fill="none" stroke="${b.body}" stroke-width="7.4" stroke-linecap="round"/>
            <ellipse cx="97" cy="82" rx="5.2" ry="2.8" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="0.9"/>
            ${renderProfileDogHead(80, 47, true, false)}
          </g>
        </svg>`;
    }

    // POSE 7: Loyal Seated Shiba / Dog (Fluffy Cream Chest Ruff, Clear Muzzle, Curled Tail!)
    const isHappy = pose === "happy" || pose === "excited" || pose === "purring" || pose === "playful";
    const isTilt = pose === "head_tilt";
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
        <ellipse cx="56" cy="96" rx="32" ry="7" fill="rgba(38, 22, 10, 0.2)"/>
        ${renderDogTail(77, 78)}
        <g class="wn-pet-body">
          <path d="M 29 85 C 27 64 38 55 56 55 C 74 55 85 64 83 85 C 81 94 31 94 29 85 Z" fill="url(#${gid})" stroke="${b.bodyDark}" stroke-width="1.25"/>
          <path d="M 35 62 Q 56 53 77 62" fill="none" stroke="${rimCol}" stroke-width="1.8" stroke-linecap="round"/>
          <!-- Broad fluffy cream Shiba chest ruff -->
          <path d="M 38 66 Q 56 61 74 66 C 75 79 67 91 56 91 C 45 91 37 79 38 66 Z" fill="${b.belly}" opacity="0.96"/>
          ${
            isHappy
              ? `<g class="wn-paw-wave" style="transform-origin: 43px 74px;"><path d="M 43 74 Q 35 66 33 60" fill="none" stroke="${b.body}" stroke-width="8.5" stroke-linecap="round"/>
                 <ellipse cx="32.5" cy="59.5" rx="5.5" ry="4.5" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/></g>
                 <ellipse cx="64.5" cy="91.5" rx="7.4" ry="4.5" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1.05"/>`
              : `<ellipse cx="46" cy="91.5" rx="7.4" ry="4.5" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1.05"/>
                 <ellipse cx="66" cy="91.5" rx="7.4" ry="4.5" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1.05"/>`
          }
          <g class="${isTilt ? "wn-head-tilt" : "wn-pet-head-live"}" style="transform-origin: 56px 56px;">
            ${renderDogEars()}
            ${renderHeadShape()}
            ${renderFacialMarkings()}
            ${renderGlossyDogEyes(46.2, 65.8, 47.2, isHappy, false)}
            <ellipse cx="37.2" cy="54" rx="4" ry="2.1" fill="#F09C92" opacity="${isHappy ? 0.65 : 0.42}"/>
            <ellipse cx="74.8" cy="54" rx="4" ry="2.1" fill="#F09C92" opacity="${isHappy ? 0.65 : 0.42}"/>
            <ellipse cx="56" cy="53.2" rx="4.5" ry="3.2" fill="#231914"/>
            <circle cx="54.8" cy="52.2" r="1.1" fill="rgba(255,255,255,0.7)"/>
          <path d="M 50 57.2 Q 53.3 60.2 56 57.2 Q 58.7 60.2 62 57.2" fill="none" stroke="#3B2B22" stroke-width="1.5" stroke-linecap="round"/>
          ${tongue}
          ${mailSvg}
          ${buildAccessorySvg(pet?.accessory, "dog", isVisiting, pose)}
          </g>
        </g>
        ${suitcaseSvg}
      </svg>`;
  }

  /* ==================== PERSPECTIVE-GROUNDED CERAMIC SHARED DOUBLE BOWLS ==================== */
  function buildPetBowlSvg(species = "shared", foodLevel = 2, waterLevel = 2) {
    const isCat = species === "cat";
    const isShared = species === "shared";
    const f = Math.max(0, Math.min(2, Number(foodLevel) || 0));
    const w = Math.max(0, Math.min(2, Number(waterLevel) || 0));
    const trayFill = isShared ? "#845A37" : isCat ? "#8D623C" : "#9C6E45";
    const trayStroke = isShared ? "#54361C" : isCat ? "#5E3E22" : "#6B4728";
    const bowlBody = isShared ? "#F1E9DC" : isCat ? "#EAE0D1" : "#F3ECE0";
    const bowlRim = isShared ? "#D4C5AF" : isCat ? "#CFC0AA" : "#D6C8B3";
    const bowlShade = isShared ? "#BEA98E" : isCat ? "#BFA98E" : "#C5B297";

    const kibbleArt = f === 2
      ? `<path d="M 11 21 Q 22 10 33 21 Q 22 25 11 21 Z" fill="#9E5E2E"/>
         <circle cx="17" cy="18.5" r="2.2" fill="#B8733D"/><circle cx="22" cy="15.8" r="2.3" fill="#C47E44"/>
         <circle cx="26.5" cy="18.2" r="2.1" fill="#A86532"/><circle cx="21" cy="20.2" r="2" fill="#8B4D20"/>
         ${!isCat ? `<path d="M 19 15 L 25 15" stroke="#EAD4A6" stroke-width="2.2" stroke-linecap="round"/>` : ""}`
      : f === 1
        ? `<ellipse cx="22" cy="21" rx="9" ry="3.2" fill="#9E5E2E"/>
           <circle cx="19" cy="20.2" r="1.8" fill="#B8733D"/><circle cx="24.5" cy="20.4" r="1.8" fill="#C47E44"/>`
        : `<ellipse cx="22" cy="21.5" rx="9.5" ry="3.2" fill="#D5C7B3" opacity="0.65"/>`;

    const waterArt = w === 2
      ? `<ellipse cx="62" cy="20.5" rx="11.2" ry="4.4" fill="#8AC5DF"/>
         <ellipse cx="62" cy="20.2" rx="8.6" ry="2.8" fill="#B6E1F4" opacity="0.82"/>
         <path d="M 56.5 19.6 Q 60 18.4 63.5 19.4" fill="none" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round" opacity="0.88"/>`
      : w === 1
        ? `<ellipse cx="62" cy="21.6" rx="9.2" ry="3.4" fill="#8AC5DF" opacity="0.82"/>
           <path d="M 58 21 Q 61 20.2 64 21" fill="none" stroke="#FFFFFF" stroke-width="1" stroke-linecap="round" opacity="0.72"/>`
        : `<ellipse cx="62" cy="21.8" rx="9.5" ry="3.2" fill="#D5C7B3" opacity="0.65"/>`;

    const emblem = isShared
      ? `<circle cx="22" cy="31.2" r="1.7" fill="#8C6D4F" opacity="0.56"/><circle cx="19.3" cy="29.3" r="0.9" fill="#8C6D4F" opacity="0.56"/><circle cx="22" cy="28.5" r="0.9" fill="#8C6D4F" opacity="0.56"/><circle cx="24.7" cy="29.3" r="0.9" fill="#8C6D4F" opacity="0.56"/>`
      : isCat
        ? `<path d="M 19.5 31.5 L 18.5 29 L 21 30.2 L 23 30.2 L 25.5 29 L 24.5 31.5 Q 22 33 19.5 31.5 Z" fill="#8C6D4F" opacity="0.58"/>`
        : `<circle cx="20" cy="30.5" r="1.4" fill="#8C6D4F" opacity="0.58"/><circle cx="24" cy="30.5" r="1.4" fill="#8C6D4F" opacity="0.58"/><line x1="20" y1="30.5" x2="24" y2="30.5" stroke="#8C6D4F" stroke-width="1.5" opacity="0.58"/>`;

    return `
      <svg class="wn-bowl-svg" viewBox="0 0 84 42" aria-hidden="true">
        <!-- Soft ambient floor contact shadow + tight occlusion seam so bowls sit firmly on the hardwood floor -->
        <ellipse cx="42" cy="38.2" rx="40" ry="3.8" fill="rgba(20, 11, 4, 0.34)"/>
        <ellipse cx="42" cy="37.4" rx="36" ry="2.2" fill="rgba(16, 8, 3, 0.42)"/>
        <rect x="4" y="29" width="76" height="8.5" rx="4" fill="${trayFill}" stroke="${trayStroke}" stroke-width="1"/>
        <line x1="8" y1="31.2" x2="76" y2="31.2" stroke="rgba(255,244,224,0.24)" stroke-width="0.9"/>
        <!-- Left Food Bowl -->
        <path d="M 9 20 L 11.5 33.2 C 12 35.8 32 35.8 32.5 33.2 L 35 20 Z" fill="${bowlBody}" stroke="${bowlShade}" stroke-width="1.05"/>
        <ellipse cx="22" cy="20.2" rx="13" ry="4.8" fill="${bowlRim}" stroke="${bowlShade}" stroke-width="1"/>
        <ellipse cx="22" cy="20.5" rx="11" ry="3.8" fill="#DDD0BE"/>
        ${kibbleArt}
        ${emblem}
        <!-- Right Water Bowl -->
        <path d="M 49 20 L 51.5 33.2 C 52 35.8 72 35.8 72.5 33.2 L 75 20 Z" fill="${bowlBody}" stroke="${bowlShade}" stroke-width="1.05"/>
        <ellipse cx="62" cy="20.2" rx="13" ry="4.8" fill="${bowlRim}" stroke="${bowlShade}" stroke-width="1"/>
        <ellipse cx="62" cy="20.5" rx="11" ry="3.8" fill="#DDD0BE"/>
        ${waterArt}
        <path d="M 60 31.2 Q 62 28.4 64 31.2 Q 62 33 60 31.2 Z" fill="#5D9CB8" opacity="0.6"/>
      </svg>`;
  }

  /* ==================== MINIMALIST SHALLOW-PERSPECTIVE WALNUT VINYL DECK ==================== */
  function buildVinylTurntableSvg() {
    return `
      <svg class="wn-vt-svg" viewBox="0 0 120 44" aria-hidden="true">
        <defs>
          <linearGradient id="wnVtTop" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#765940"/>
            <stop offset="58%" stop-color="#5B412D"/>
            <stop offset="100%" stop-color="#483221"/>
          </linearGradient>
          <linearGradient id="wnVtFront" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#4B3423"/>
            <stop offset="100%" stop-color="#312014"/>
          </linearGradient>
          <radialGradient id="wnVtVinyl" cx="42%" cy="35%" r="65%">
            <stop offset="0%" stop-color="#35302C"/>
            <stop offset="55%" stop-color="#1D1A18"/>
            <stop offset="100%" stop-color="#12100F"/>
          </radialGradient>
        </defs>
        <!-- Soft diffused contact shadow flush with travertine coffee table -->
        <ellipse cx="60" cy="37.2" rx="54" ry="5.6" fill="rgba(26, 17, 9, 0.30)"/>
        <ellipse cx="60" cy="36.2" rx="48" ry="3.2" fill="rgba(18, 11, 5, 0.32)"/>
        <!-- Ultra-slim minimalist walnut plinth matching room camera angle -->
        <path d="M 10 29.5 L 110 29.5 L 108.6 34.8 C 108.2 36 106.5 36.6 104 36.6 L 16 36.6 C 13.5 36.6 11.8 36 11.4 34.8 Z" fill="url(#wnVtFront)"/>
        <path d="M 20 13.5 L 100 13.5 C 103 13.5 105 14.5 105.8 16.4 L 110.5 28.4 C 111 29.7 109.4 30.8 106.8 30.8 L 13.2 30.8 C 10.6 30.8 9 29.7 9.5 28.4 L 14.2 16.4 C 15 14.5 17 13.5 20 13.5 Z" fill="url(#wnVtTop)"/>
        <line x1="14" y1="30.3" x2="106" y2="30.3" stroke="rgba(244, 224, 196, 0.22)" stroke-width="0.8"/>
        <circle class="wn-vt-led" cx="98" cy="33.4" r="1.4" fill="#8A725B"/>
        <!-- Shallow-perspective vinyl disc (ry/rx = 0.29 matches real coffee-table plane!) -->
        <g transform="translate(50, 22.4) scale(1, 0.29)">
          <circle cx="0" cy="3" r="32" fill="#9E825B" opacity="0.72"/>
          <g class="wn-vt-disc-spin">
            <circle cx="0" cy="0" r="30.2" fill="url(#wnVtVinyl)"/>
            <circle cx="0" cy="0" r="24.5" fill="none" stroke="rgba(255,246,232,0.10)" stroke-width="1"/>
            <circle cx="0" cy="0" r="19" fill="none" stroke="rgba(255,246,232,0.09)" stroke-width="0.9"/>
            <path d="M -22 -14 A 26 26 0 0 1 -5 -25" fill="none" stroke="rgba(255,244,226,0.26)" stroke-width="2.4" stroke-linecap="round"/>
            <path d="M 11 22 A 25 25 0 0 0 23 8" fill="none" stroke="rgba(255,244,226,0.16)" stroke-width="2" stroke-linecap="round"/>
            <!-- Harmonized warm linen/oatmeal minimalist center label -->
            <circle cx="0" cy="0" r="10" fill="#C7B296" stroke="#8C7154" stroke-width="1"/>
            <circle cx="0" cy="-4.5" r="1.2" fill="#5A4330" opacity="0.65"/>
          </g>
          <circle cx="0" cy="0" r="2.2" fill="#D8C2A2"/>
        </g>
        <!-- Slim understated brushed-bronze tonearm -->
        <ellipse cx="95.5" cy="18.2" rx="4.2" ry="1.8" fill="#B29670"/>
        <g class="wn-vt-arm">
          <path d="M 95.5 18.2 L 85.5 25.4" fill="none" stroke="#CBB28D" stroke-width="1.6" stroke-linecap="round"/>
          <rect x="81.6" y="24.2" width="4.8" height="2.2" rx="0.8" transform="rotate(-22 84 25.4)" fill="#382B20"/>
        </g>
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
  const MUSIC_PREFS_LS_KEY = "withnana-music-prefs-v2";
  const DEFAULT_MUSIC_VOL = 0.28;

  function loadLocalMusicPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem(MUSIC_PREFS_LS_KEY) || "null");
      if (raw && typeof raw === "object") {
        return {
          volume: Number.isFinite(Number(raw.volume)) ? Math.max(0, Math.min(1, Number(raw.volume))) : DEFAULT_MUSIC_VOL,
          loopMode: ["list", "single", "shuffle"].includes(raw.loopMode) ? raw.loopMode : "shuffle",
          backgroundPlay: raw.backgroundPlay !== false,
          autoPlayDaily: raw.autoPlayDaily === true,
          favorites: Array.isArray(raw.favorites) ? [...new Set(raw.favorites.filter(Boolean))] : [],
          favoritesOnly: raw.favoritesOnly === true,
          hasLocal: true
        };
      }
      // Migrate volume/loop/backgroundPlay from v1 while forcing autoPlayDaily OFF by default
      const legacy = JSON.parse(localStorage.getItem("withnana-music-prefs-v1") || "null");
      if (legacy && typeof legacy === "object") {
        const migrated = {
          volume: Number.isFinite(Number(legacy.volume)) ? Math.max(0, Math.min(1, Number(legacy.volume))) : DEFAULT_MUSIC_VOL,
          loopMode: ["list", "single", "shuffle"].includes(legacy.loopMode) ? legacy.loopMode : "shuffle",
          backgroundPlay: legacy.backgroundPlay !== false,
          autoPlayDaily: false,
          favorites: [],
          favoritesOnly: false,
          hasLocal: true
        };
        saveLocalMusicPrefs(migrated);
        return migrated;
      }
    } catch {}
    return { volume: DEFAULT_MUSIC_VOL, loopMode: "shuffle", backgroundPlay: true, autoPlayDaily: false, favorites: [], favoritesOnly: false, hasLocal: false };
  }

  function saveLocalMusicPrefs(prefs) {
    try {
      localStorage.setItem(
        MUSIC_PREFS_LS_KEY,
        JSON.stringify({
          volume: Math.max(0, Math.min(1, Number(prefs.volume ?? DEFAULT_MUSIC_VOL))),
          loopMode: ["list", "single", "shuffle"].includes(prefs.loopMode) ? prefs.loopMode : "shuffle",
          backgroundPlay: prefs.backgroundPlay !== false,
          autoPlayDaily: prefs.autoPlayDaily === true,
          favorites: Array.isArray(prefs.favorites) ? [...new Set(prefs.favorites.filter(Boolean))].slice(0, 500) : [],
          favoritesOnly: prefs.favoritesOnly === true
        })
      );
    } catch {}
  }

  const _initMusicPrefs = loadLocalMusicPrefs();
  const IS_IOS_AUDIO =
    typeof navigator !== "undefined" &&
    (/iPad|iPhone|iPod/i.test(navigator.userAgent || "") ||
      (navigator.platform === "MacIntel" && Number(navigator.maxTouchPoints || 0) > 1));

  let _vinylArtworkUrl = "";
  function getVinylArtworkUrl() {
    if (_vinylArtworkUrl) return _vinylArtworkUrl;
    try {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 256;
      const g = c.getContext("2d");
      if (g) {
        const bg = g.createLinearGradient(0, 0, 256, 256);
        bg.addColorStop(0, "#FAF4E8");
        bg.addColorStop(1, "#EDE0CE");
        g.fillStyle = bg;
        g.fillRect(0, 0, 256, 256);
        g.beginPath();
        g.arc(128, 128, 94, 0, Math.PI * 2);
        g.fillStyle = "#1B1714";
        g.fill();
        [82, 70, 58].forEach((r) => {
          g.beginPath();
          g.arc(128, 128, r, 0, Math.PI * 2);
          g.strokeStyle = "rgba(255,240,218,0.14)";
          g.lineWidth = 1.5;
          g.stroke();
        });
        g.beginPath();
        g.arc(128, 128, 34, 0, Math.PI * 2);
        g.fillStyle = "#C86752";
        g.fill();
        g.beginPath();
        g.arc(128, 128, 8, 0, Math.PI * 2);
        g.fillStyle = "#FAF4E8";
        g.fill();
        _vinylArtworkUrl = c.toDataURL("image/png");
      }
    } catch {}
    return _vinylArtworkUrl;
  }

  const CottageAudio = {
    ctx: null,
    isPlaying: false,
    levels: { fireplace: 0.45, rain: 0, purr: 0, piano: 0.35 },
    channelGains: {},
    nodes: [],
    timers: [],
    musicEl: null,
    nativeMusicEl: null,
    gainMusicEl: null,
    musicSourceNode: null,
    musicGainNode: null,
    musicLimiterNode: null,
    mixerMasterGain: null,
    musicTrack: null,
    musicPlaying: false,
    musicVolume: _initMusicPrefs.volume,
    lastNonZeroVol: _initMusicPrefs.volume > 0.02 ? _initMusicPrefs.volume : DEFAULT_MUSIC_VOL,
    musicLoopMode: _initMusicPrefs.loopMode,
    backgroundPlay: _initMusicPrefs.backgroundPlay,
    autoPlayDaily: _initMusicPrefs.autoPlayDaily,
    favoriteIds: new Set(_initMusicPrefs.favorites || []),
    favoritesOnly: _initMusicPrefs.favoritesOnly === true,
    hasLocalPrefs: _initMusicPrefs.hasLocal,
    pausedByBackground: false,
    fadeRaf: 0,
    musicListeners: new Set(),
    musicEndedHandler: null,
    musicNavHandler: null,
    lastPosSyncAt: 0,
    pendingSeekAudio: null,
    pendingSeekHandler: null,

    clearPendingSeek() {
      if (this.pendingSeekAudio && this.pendingSeekHandler) {
        try {
          this.pendingSeekAudio.removeEventListener("loadedmetadata", this.pendingSeekHandler);
        } catch {}
      }
      this.pendingSeekAudio = null;
      this.pendingSeekHandler = null;
    },

    isIOSDevice() {
      return IS_IOS_AUDIO;
    },

    usesNativeBackgroundEngine() {
      // On iOS Safari, createMediaElementSource() hijacks audio into AudioContext which iOS suspends
      // immediately when backgrounded or locked. Using an untainted native <audio> element with
      // audioSession.type="playback" keeps background & lock-screen playback 100% alive like Apple Music.
      return Boolean(IS_IOS_AUDIO && this.backgroundPlay);
    },

    ensurePlaybackAudioSession() {
      try {
        if (typeof navigator !== "undefined" && "audioSession" in navigator && navigator.audioSession) {
          if (navigator.audioSession.type !== "playback") {
            navigator.audioSession.type = "playback";
          }
        }
      } catch {}
    },

    hydrateServerMusicPrefs(serverMusic) {
      if (!serverMusic || typeof serverMusic !== "object") return;
      // Always merge shared couple favorites from server so both partners stay synced!
      if (Array.isArray(serverMusic.favorites)) {
        this.favoriteIds = new Set(serverMusic.favorites.filter(Boolean));
      }
      if (!this.hasLocalPrefs) {
        if (Number.isFinite(Number(serverMusic.volume))) {
          this.musicVolume = Math.max(0, Math.min(1, Number(serverMusic.volume)));
          if (this.musicVolume > 0.02) this.lastNonZeroVol = this.musicVolume;
        }
        if (["list", "single", "shuffle"].includes(serverMusic.loopMode)) {
          this.musicLoopMode = serverMusic.loopMode;
        }
        if (serverMusic.backgroundPlay !== undefined) {
          this.backgroundPlay = Boolean(serverMusic.backgroundPlay);
        }
        if (serverMusic.favoritesOnly !== undefined) {
          this.favoritesOnly = serverMusic.favoritesOnly === true;
        }
        // Never resurrect legacy server autoPlayDaily:true unless explicitly opted in locally
        this.autoPlayDaily = false;
        this.applyEffectiveVolume(this.musicVolume, false);
        this.hasLocalPrefs = true;
      }
      saveLocalMusicPrefs({
        volume: this.musicVolume,
        loopMode: this.musicLoopMode,
        backgroundPlay: this.backgroundPlay,
        autoPlayDaily: this.autoPlayDaily,
        favorites: [...this.favoriteIds],
        favoritesOnly: this.favoritesOnly
      });
      this.notifyMusicListeners("state");
    },

    persistLocalPrefs() {
      this.hasLocalPrefs = true;
      saveLocalMusicPrefs({
        volume: this.musicVolume,
        loopMode: this.musicLoopMode,
        backgroundPlay: this.backgroundPlay,
        autoPlayDaily: this.autoPlayDaily,
        favorites: [...this.favoriteIds],
        favoritesOnly: this.favoritesOnly
      });
    },

    isFavoriteTrack(trackId) {
      return Boolean(trackId && this.favoriteIds.has(String(trackId)));
    },

    getFavoriteTrackIds() {
      return [...this.favoriteIds];
    },

    setFavoriteTracks(ids, silent = false) {
      if (!Array.isArray(ids)) return;
      const next = new Set(ids.filter(Boolean).map(String));
      const changed = next.size !== this.favoriteIds.size || [...next].some((x) => !this.favoriteIds.has(x));
      if (!changed) return;
      this.favoriteIds = next;
      this.persistLocalPrefs();
      if (!silent) this.notifyMusicListeners("state");
    },

    toggleFavoriteTrack(trackId) {
      const id = String(trackId || "").trim();
      if (!id) return false;
      const nowFav = !this.favoriteIds.has(id);
      if (nowFav) this.favoriteIds.add(id);
      else this.favoriteIds.delete(id);
      this.persistLocalPrefs();
      this.notifyMusicListeners("state");
      return nowFav;
    },

    setFavoritesOnly(enabled) {
      this.favoritesOnly = Boolean(enabled);
      this.persistLocalPrefs();
      this.notifyMusicListeners("state");
    },

    handleVisibilityChange(isHidden) {
      if (isHidden) {
        if (!this.backgroundPlay && this.musicPlaying) {
          this.pausedByBackground = true;
          this.pauseCloudTrack();
        }
      } else {
        if (this.musicPlaying && this.ctx && (this.ctx.state === "suspended" || this.ctx.state === "interrupted")) {
          this.ctx.resume().catch(() => {});
        }
        if (this.pausedByBackground) {
          this.pausedByBackground = false;
          if (this.musicTrack) {
            this.playCloudTrack(this.musicTrack, { fadeIn: true }).catch(() => {});
          }
        }
      }
    },

    syncMediaPositionState(force = false) {
      try {
        if (!("mediaSession" in navigator) || typeof navigator.mediaSession.setPositionState !== "function") return;
        const a = this.musicEl;
        if (!a || !Number.isFinite(a.duration) || a.duration <= 0) return;
        const now = Date.now();
        if (!force && now - this.lastPosSyncAt < 3500) return;
        this.lastPosSyncAt = now;
        navigator.mediaSession.setPositionState({
          duration: a.duration,
          playbackRate: a.playbackRate || 1,
          position: Math.max(0, Math.min(a.duration, a.currentTime || 0))
        });
      } catch {}
    },

    updateMediaSession() {
      try {
        if (!("mediaSession" in navigator) || !this.musicTrack) return;
        if (typeof window.MediaMetadata === "function") {
          const artUrl = getVinylArtworkUrl();
          navigator.mediaSession.metadata = new window.MediaMetadata({
            title: this.musicTrack.title || "客厅黑胶",
            artist: this.musicTrack.artist || "千里暖居 · 栖光",
            album: "千里暖居 · 黑胶唱片机",
            artwork: artUrl ? [{ src: artUrl, sizes: "256x256", type: "image/png" }] : []
          });
        }
        navigator.mediaSession.playbackState = this.musicPlaying ? "playing" : "paused";
        navigator.mediaSession.setActionHandler("play", () => { if (this.musicTrack) this.playCloudTrack(this.musicTrack, { fadeIn: false }); });
        navigator.mediaSession.setActionHandler("pause", () => this.pauseCloudTrack());
        navigator.mediaSession.setActionHandler("previoustrack", () => { if (typeof this.musicNavHandler === "function") this.musicNavHandler(-1); });
        navigator.mediaSession.setActionHandler("nexttrack", () => { if (typeof this.musicNavHandler === "function") this.musicNavHandler(1); });
        navigator.mediaSession.setActionHandler("seekto", (details) => {
          if (details && Number.isFinite(details.seekTime)) {
            this.seekCloudTrack(details.seekTime);
            this.syncMediaPositionState(true);
          }
        });
        this.syncMediaPositionState(true);
      } catch {}
    },

    createDomAudioElement(role) {
      const audio = document.createElement("audio");
      audio.preload = "auto";
      audio.playsInline = true;
      audio.setAttribute("playsinline", "");
      audio.setAttribute("webkit-playsinline", "");
      audio.setAttribute("x-webkit-airplay", "allow");
      audio.dataset.wnAudioRole = role;
      audio.hidden = true;
      try {
        let host = document.getElementById("wn-audio-host");
        if (!host && document.body) {
          host = document.createElement("div");
          host.id = "wn-audio-host";
          host.hidden = true;
          host.setAttribute("aria-hidden", "true");
          document.body.appendChild(host);
        }
        if (host) host.appendChild(audio);
      } catch {}

      audio.addEventListener("play", () => {
        if (audio !== this.musicEl) return;
        this.ensurePlaybackAudioSession();
        if (audio === this.gainMusicEl && this.ctx && (this.ctx.state === "suspended" || this.ctx.state === "interrupted")) {
          this.ctx.resume().catch(() => {});
        }
        this.musicPlaying = true;
        this.syncMixerDucking(true);
        this.updateMediaSession();
        this.notifyMusicListeners("state");
      });
      audio.addEventListener("pause", () => {
        if (audio !== this.musicEl) return;
        this.musicPlaying = false;
        this.syncMixerDucking(true);
        this.updateMediaSession();
        this.notifyMusicListeners("state");
      });
      audio.addEventListener("timeupdate", () => {
        if (audio !== this.musicEl) return;
        this.syncMediaPositionState(false);
        this.notifyMusicListeners("time");
      });
      audio.addEventListener("loadedmetadata", () => {
        if (audio !== this.musicEl) return;
        this.syncMediaPositionState(true);
        this.notifyMusicListeners("time");
      });
      audio.addEventListener("ended", () => {
        if (audio !== this.musicEl) return;
        this.musicPlaying = false;
        if (this.musicLoopMode === "single" && this.musicTrack) {
          audio.currentTime = 0;
          audio.play().catch(() => {});
          return;
        }
        this.notifyMusicListeners("state");
        if (typeof this.musicEndedHandler === "function") this.musicEndedHandler();
      });
      return audio;
    },

    ensureMusicEl() {
      const useNative = this.usesNativeBackgroundEngine();
      if (useNative) {
        if (!this.nativeMusicEl) this.nativeMusicEl = this.createDomAudioElement("native-bg");
        if (this.gainMusicEl && this.musicEl === this.gainMusicEl) {
          try { this.gainMusicEl.pause(); } catch {}
        }
        this.musicEl = this.nativeMusicEl;
        return this.nativeMusicEl;
      }
      if (!this.gainMusicEl) this.gainMusicEl = this.createDomAudioElement("webaudio-gain");
      if (this.nativeMusicEl && this.musicEl === this.nativeMusicEl) {
        try { this.nativeMusicEl.pause(); } catch {}
      }
      this.musicEl = this.gainMusicEl;
      return this.gainMusicEl;
    },

    perceptualGain(v) {
      const clamped = Math.max(0, Math.min(1, Number(v) || 0));
      if (clamped <= 0.005) return 0;
      // Hearing-safe smooth perceptual loudness curve (caps cleanly at 0.92x, zero harsh overdrive!)
      return Number((Math.pow(clamped, 1.48) * 0.92).toFixed(4));
    },

    ensureMusicGainChain() {
      // Never attach Web Audio MediaElementSource in iOS background mode (preserves native AVPlayer background audio!)
      if (this.usesNativeBackgroundEngine()) return false;
      const a = this.ensureMusicEl();
      if (this.musicGainNode && this.musicSourceNode) {
        if (this.ctx && (this.ctx.state === "suspended" || this.ctx.state === "interrupted")) {
          this.ctx.resume().catch(() => {});
        }
        return true;
      }
      const ctx = this.ensureCtx();
      if (!ctx || typeof ctx.createMediaElementSource !== "function") return false;
      try {
        const src = ctx.createMediaElementSource(a);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(this.perceptualGain(this.musicVolume), ctx.currentTime);
        src.connect(gain);
        if (typeof ctx.createDynamicsCompressor === "function") {
          const limiter = ctx.createDynamicsCompressor();
          limiter.threshold.setValueAtTime(-8, ctx.currentTime);
          limiter.knee.setValueAtTime(18, ctx.currentTime);
          limiter.ratio.setValueAtTime(2.5, ctx.currentTime);
          limiter.attack.setValueAtTime(0.005, ctx.currentTime);
          limiter.release.setValueAtTime(0.16, ctx.currentTime);
          gain.connect(limiter);
          limiter.connect(ctx.destination);
          this.musicLimiterNode = limiter;
        } else {
          gain.connect(ctx.destination);
        }
        this.musicSourceNode = src;
        this.musicGainNode = gain;
        try { a.volume = 1; } catch {}
        return true;
      } catch {
        return false;
      }
    },

    computeMixerMasterTarget(v = this.musicVolume) {
      if (this.localMuted) return 0.0001;
      const clamped = Math.max(0, Math.min(1, Number(v) || 0));
      if (clamped <= 0.005) return 0.0001;
      const gain = this.usesNativeBackgroundEngine() ? 0.85 : this.perceptualGain(clamped);
      const base = Math.min(1.25, Math.max(0.04, gain * 0.88));
      const musicActive = Boolean(this.musicPlaying && this.musicEl && !this.musicEl.paused);
      // Auto-duck fireplace / ambient white noise deeply (-15 dB, 0.18x) when vinyl music is playing so it sits softly in the background!
      return musicActive ? Math.max(0.012, Number((base * 0.18).toFixed(4))) : Number(base.toFixed(4));
    },

    syncMixerDucking(smooth = true) {
      if (!this.mixerMasterGain || !this.ctx) return;
      const target = this.computeMixerMasterTarget(this.musicVolume);
      const tc = smooth ? 0.16 : 0.01;
      try {
        this.mixerMasterGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.mixerMasterGain.gain.setTargetAtTime(target, this.ctx.currentTime, tc);
      } catch {
        this.mixerMasterGain.gain.value = target;
      }
    },

    applyEffectiveVolume(v, smooth = true) {
      const clamped = Math.max(0, Math.min(1, Number(v) || 0));
      const gain = this.perceptualGain(clamped);
      const a = this.musicEl;
      if (a) {
        a.muted = Boolean(this.localMuted) || clamped <= 0.005;
        if (!this.usesNativeBackgroundEngine() && a === this.gainMusicEl && this.musicGainNode && this.ctx) {
          if (this.ctx.state === "suspended" || this.ctx.state === "interrupted") {
            this.ctx.resume().catch(() => {});
          }
          try {
            this.musicGainNode.gain.cancelScheduledValues(this.ctx.currentTime);
            this.musicGainNode.gain.setTargetAtTime(this.localMuted ? 0.0001 : gain, this.ctx.currentTime, smooth ? 0.025 : 0.004);
          } catch {
            this.musicGainNode.gain.value = this.localMuted ? 0.0001 : gain;
          }
          try { a.volume = 1; } catch {}
        } else {
          // Native <audio>: full 1.0 native loudness on iOS background mode, scaled on non-iOS fallback
          try { a.volume = this.localMuted ? 0 : (IS_IOS_AUDIO ? 1 : Math.min(1, gain)); } catch {}
        }
      }
      if (this.mixerMasterGain && this.ctx) {
        const mixGain = this.computeMixerMasterTarget(clamped);
        try {
          this.mixerMasterGain.gain.cancelScheduledValues(this.ctx.currentTime);
          this.mixerMasterGain.gain.setTargetAtTime(mixGain, this.ctx.currentTime, smooth ? 0.05 : 0.008);
        } catch {
          this.mixerMasterGain.gain.value = mixGain;
        }
      }
    },

    onMusicChange(fn) {
      if (typeof fn !== "function") return () => {};
      this.musicListeners.add(fn);
      return () => this.musicListeners.delete(fn);
    },

    notifyMusicListeners(reason = "state") {
      const snap = this.getMusicState();
      this.musicListeners.forEach((fn) => { try { fn(snap, reason); } catch {} });
    },

    getMusicState() {
      const a = this.musicEl;
      return {
        track: this.musicTrack,
        playing: Boolean(this.musicPlaying && a && !a.paused),
        currentTime: a && Number.isFinite(a.currentTime) ? a.currentTime : 0,
        duration: a && Number.isFinite(a.duration) ? a.duration : 0,
        volume: this.musicVolume,
        loopMode: this.musicLoopMode,
        backgroundPlay: this.backgroundPlay,
        autoPlayDaily: this.autoPlayDaily,
        favorites: [...this.favoriteIds],
        favoritesOnly: this.favoritesOnly,
        localMuted: Boolean(this.localMuted),
        nativeVolumeManaged: this.usesNativeBackgroundEngine()
      };
    },

    setLocalMute(muted) {
      this.localMuted = Boolean(muted);
      try { sessionStorage.setItem("withnana-vinyl-local-muted", this.localMuted ? "1" : "0"); } catch {}
      this.applyEffectiveVolume(this.musicVolume, true);
      this.notifyMusicListeners("state");
      return this.localMuted;
    },

    fadeVolumeTo(targetVol, durationMs = 550) {
      if (this.fadeRaf) { cancelAnimationFrame(this.fadeRaf); this.fadeRaf = 0; }
      if (this.usesNativeBackgroundEngine()) {
        this.applyEffectiveVolume(targetVol, false);
        return;
      }
      const a = this.musicEl;
      if (!a) return;
      const startVol = Math.min(0.05, targetVol);
      const t0 = performance.now();
      const step = (now) => {
        const p = Math.min(1, (now - t0) / durationMs);
        const eased = 1 - Math.pow(1 - p, 2);
        const curV = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * eased));
        this.applyEffectiveVolume(curV, false);
        if (p < 1 && this.musicPlaying) {
          this.fadeRaf = requestAnimationFrame(step);
        } else {
          this.applyEffectiveVolume(targetVol, false);
          this.fadeRaf = 0;
        }
      };
      this.fadeRaf = requestAnimationFrame(step);
    },

    async playCloudTrack(track, opts = {}) {
      if (!track || !track.streamUrl) return false;
      this.clearPendingSeek();
      this.ensurePlaybackAudioSession();
      const a = this.ensureMusicEl();
      const useNative = this.usesNativeBackgroundEngine();
      if (!useNative) {
        this.ensureMusicGainChain();
        if (this.ctx && (this.ctx.state === "suspended" || this.ctx.state === "interrupted")) {
          // Never block-await ctx.resume() before a.play(): suspended AudioContexts hang indefinitely without user gesture!
          this.ctx.resume().catch(() => {});
        }
      }
      const same = this.musicTrack && this.musicTrack.id === track.id && a.src && a.src.includes(track.streamUrl);
      this.musicTrack = track;
      this.pausedByBackground = false;
      if (!same) {
        a.src = track.streamUrl;
        a.load();
      }
      const desiredStart = Number.isFinite(opts.startTime) && opts.startTime > 0 ? opts.startTime : 0;
      if (desiredStart > 0) {
        const applyStartSeek = () => {
          this.clearPendingSeek();
          try {
            const dur = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 0;
            const targetSec = dur > 0 ? (desiredStart % dur) : desiredStart;
            if (Math.abs((a.currentTime || 0) - targetSec) > 1.2) {
              a.currentTime = Math.max(0, dur > 0 ? Math.min(dur - 0.5, targetSec) : targetSec);
            }
          } catch {}
        };
        if (same && a.readyState >= 1) {
          applyStartSeek();
        } else {
          try { a.currentTime = desiredStart; } catch {}
          this.pendingSeekAudio = a;
          this.pendingSeekHandler = applyStartSeek;
          a.addEventListener("loadedmetadata", applyStartSeek, { once: true });
        }
      }
      const targetVol = this.musicVolume;
      const useFade = !useNative && Boolean(opts.fadeIn) && targetVol > 0.05;
      this.applyEffectiveVolume(useFade ? Math.min(0.05, targetVol) : targetVol, false);
      try {
        await a.play();
        if (!useNative && this.ctx && (this.ctx.state === "suspended" || this.ctx.state === "interrupted")) {
          this.ctx.resume().catch(() => {});
        }
        this.musicPlaying = true;
        if (useFade) this.fadeVolumeTo(targetVol, 550);
        else this.applyEffectiveVolume(targetVol, false);
        this.syncMixerDucking(true);
        this.updateMediaSession();
        this.notifyMusicListeners("state");
        return true;
      } catch {
        this.applyEffectiveVolume(targetVol, false);
        this.musicPlaying = false;
        this.notifyMusicListeners("state");
        return false;
      }
    },

    pauseCloudTrack() {
      if (this.fadeRaf) { cancelAnimationFrame(this.fadeRaf); this.fadeRaf = 0; }
      if (this.musicEl) {
        try { this.musicEl.pause(); } catch {}
      }
      this.musicPlaying = false;
      this.syncMixerDucking(true);
      this.notifyMusicListeners("state");
    },

    stopCloudTrack() {
      this.clearPendingSeek();
      if (this.fadeRaf) { cancelAnimationFrame(this.fadeRaf); this.fadeRaf = 0; }
      [this.nativeMusicEl, this.gainMusicEl].forEach((el) => {
        if (!el) return;
        try { el.pause(); el.currentTime = 0; } catch {}
      });
      this.musicPlaying = false;
      this.pausedByBackground = false;
      this.syncMixerDucking(true);
      this.notifyMusicListeners("state");
    },

    setMusicVolume(v) {
      if (this.fadeRaf) { cancelAnimationFrame(this.fadeRaf); this.fadeRaf = 0; }
      this.musicVolume = Math.max(0, Math.min(1, Number(v) || 0));
      if (this.musicVolume > 0.02) this.lastNonZeroVol = this.musicVolume;
      if (this.musicEl && !this.usesNativeBackgroundEngine()) this.ensureMusicGainChain();
      this.applyEffectiveVolume(this.musicVolume, true);
      this.persistLocalPrefs();
      this.notifyMusicListeners("state");
    },

    toggleMute() {
      if (this.musicVolume > 0.01) {
        this.lastNonZeroVol = this.musicVolume;
        this.setMusicVolume(0);
      } else {
        this.setMusicVolume(this.lastNonZeroVol > 0.05 ? this.lastNonZeroVol : DEFAULT_MUSIC_VOL);
      }
      return this.musicVolume;
    },

    setMusicLoopMode(mode) {
      if (["list", "single", "shuffle"].includes(mode)) this.musicLoopMode = mode;
      this.persistLocalPrefs();
      this.notifyMusicListeners("state");
    },

    setBackgroundPlay(enabled) {
      const prevNative = this.usesNativeBackgroundEngine();
      this.backgroundPlay = Boolean(enabled);
      const nextNative = this.usesNativeBackgroundEngine();
      this.persistLocalPrefs();

      // Seamless live engine handoff on iOS when toggling background mode mid-track!
      if (IS_IOS_AUDIO && prevNative !== nextNative && this.musicTrack) {
        const wasPlaying = this.musicPlaying;
        const pos = this.musicEl && Number.isFinite(this.musicEl.currentTime) ? this.musicEl.currentTime : 0;
        if (this.musicEl) { try { this.musicEl.pause(); } catch {} }
        const nextEl = this.ensureMusicEl();
        if (wasPlaying) {
          this.playCloudTrack(this.musicTrack, { fadeIn: false, startTime: pos }).catch(() => {});
          return;
        } else if (nextEl && this.musicTrack.streamUrl) {
          nextEl.src = this.musicTrack.streamUrl;
          this.applyEffectiveVolume(this.musicVolume, false);
        }
      }
      this.notifyMusicListeners("state");
    },

    setAutoPlayDaily(enabled) {
      this.autoPlayDaily = Boolean(enabled);
      this.persistLocalPrefs();
      this.notifyMusicListeners("state");
    },

    seekCloudTrack(sec) {
      if (!this.musicEl || !Number.isFinite(this.musicEl.duration)) return;
      this.musicEl.currentTime = Math.max(0, Math.min(this.musicEl.duration, Number(sec) || 0));
      this.syncMediaPositionState(true);
      this.notifyMusicListeners("time");
    },

    ensureCtx() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!this.ctx) {
        this.ctx = new AC();
        try {
          this.ctx.addEventListener("statechange", () => {
            if (
              !document.hidden &&
              this.musicPlaying &&
              !this.usesNativeBackgroundEngine() &&
              (this.ctx.state === "suspended" || this.ctx.state === "interrupted")
            ) {
              this.ctx.resume().catch(() => {});
            }
          });
        } catch {}
      }
      if (this.ctx.state === "suspended" || this.ctx.state === "interrupted") {
        this.ctx.resume().catch(() => {});
      }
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

    stopMixer() {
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
      this.mixerMasterGain = null;
      this.isPlaying = false;
      this.notifyMusicListeners("state");
    },

    stopAll() {
      this.stopMixer();
      this.pauseCloudTrack();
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
        this.syncMixerDucking(true);
        return true;
      }
      const ctx = this.ensureCtx();
      if (!ctx) return false;

      const master = ctx.createGain();
      const targetMaster = this.computeMixerMasterTarget(this.musicVolume);
      master.gain.setValueAtTime(0.001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(Math.max(0.001, targetMaster), ctx.currentTime + 0.55);
      master.connect(ctx.destination);
      this.mixerMasterGain = master;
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
        const musicActive = Boolean(this.musicPlaying && this.musicEl && !this.musicEl.paused);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(musicActive ? 0.08 : 0.24, now + 0.004);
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
      this.notifyMusicListeners("state");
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
      return Boolean(
        (this.isPlaying && Object.values(this.levels).some((v) => v > 0.02)) ||
        (this.musicPlaying && this.musicEl && !this.musicEl.paused)
      );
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
        if (kind === "kibble") {
          [680, 920, 760, 1080, 840].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = "triangle";
            osc.frequency.value = freq;
            const t = now + i * 0.045;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(0.032, t + 0.006);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
            osc.connect(g); g.connect(ctx.destination);
            osc.start(t); osc.stop(t + 0.06);
          });
          return;
        }
        if (kind === "water") {
          [480, 640, 820].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = "sine";
            const t = now + i * 0.085;
            osc.frequency.setValueAtTime(freq * 0.78, t);
            osc.frequency.exponentialRampToValueAtTime(freq * 1.25, t + 0.09);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(0.03, t + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
            osc.connect(g); g.connect(ctx.destination);
            osc.start(t); osc.stop(t + 0.15);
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

    const shellEl = sceneEl?.closest(".wn-cottage-shell") || null;
    const isNightish = Boolean(
      shellEl?.classList.contains("is-night-glow") ||
      shellEl?.classList.contains("is-goodnight") ||
      document.body.classList.contains("is-candlelight")
    );
    ctx.fillStyle = isNightish ? "#201712" : "#EAE0D0";
    ctx.fillRect(frameX, frameY, frameW, frameH);

    const sceneRect = sceneEl?.getBoundingClientRect?.() || null;
    const hasSceneRect = Boolean(sceneRect && sceneRect.width > 10 && sceneRect.height > 10);
    const mapBox = (el, fb) => {
      if (el && hasSceneRect) {
        const r = el.getBoundingClientRect();
        if (r && r.width > 2 && r.height > 2) {
          return {
            x: frameX + ((r.left - sceneRect.left) / sceneRect.width) * frameW,
            y: frameY + ((r.top - sceneRect.top) / sceneRect.height) * frameH,
            w: (r.width / sceneRect.width) * frameW,
            h: (r.height / sceneRect.height) * frameH
          };
        }
      }
      return {
        x: frameX + fb.rx * frameW,
        y: frameY + fb.ry * frameH,
        w: fb.rw * frameW,
        h: fb.rh * frameH
      };
    };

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

    const drawCoverImage = (img, dx, dy, dw, dh, objPos = "50% 50%") => {
      const iw = img.naturalWidth || img.width || 1;
      const ih = img.naturalHeight || img.height || 1;
      const scale = Math.max(dw / iw, dh / ih);
      const sw = dw / scale;
      const sh = dh / scale;
      const parts = String(objPos || "50% 50%").trim().split(/\s+/);
      const parsePct = (tok, def) => {
        if (!tok) return def;
        if (tok === "left" || tok === "top") return 0;
        if (tok === "right" || tok === "bottom") return 1;
        if (tok === "center") return 0.5;
        const n = parseFloat(tok);
        return Number.isFinite(n) ? Math.max(0, Math.min(1, n / 100)) : def;
      };
      const px = parsePct(parts[0], 0.5);
      const py = parsePct(parts[1] || parts[0], 0.5);
      const sx = Math.max(0, Math.min(iw - sw, (iw - sw) * px));
      const sy = Math.max(0, Math.min(ih - sh, (ih - sh) * py));
      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    };

    // Layer 0: Painted Twin-City Window Vista Canvas
    const vistaCv = sceneEl?.querySelector("#wn-window-vista-canvas");
    if (vistaCv && vistaCv.width > 0 && vistaCv.height > 0) {
      const vb = mapBox(vistaCv, { rx: 0.352, ry: 0.122, rw: 0.302, rh: 0.502 });
      try { ctx.drawImage(vistaCv, vb.x, vb.y, vb.w, vb.h); } catch {}
    }

    // Layer 1: Active visible photorealistic WebP room plates (day, night, lamp-off patch, festival)
    const svgLayer = sceneEl?.querySelector(".wn-room-svg-layer");
    const layerFilter = svgLayer && typeof getComputedStyle === "function" ? getComputedStyle(svgLayer).filter : "none";
    const photoEls = [...(sceneEl?.querySelectorAll(".wn-room-photo") || [])];
    const rankPhoto = (el) => {
      if (el.classList.contains("is-festival")) return 3;
      if (el.classList.contains("is-lamp-off-patch")) return 2;
      if (el.classList.contains("is-night")) return 1;
      return 0;
    };
    photoEls.sort((a, b) => rankPhoto(a) - rankPhoto(b));

    let drewRoomPhoto = false;
    for (const imgEl of photoEls) {
      if (!imgEl || imgEl.hidden) continue;
      const src = imgEl.currentSrc || imgEl.getAttribute("src") || "";
      if (!src) continue;
      let opacity = 1;
      if (typeof getComputedStyle === "function") {
        const cs = getComputedStyle(imgEl);
        if (cs.display === "none" || cs.visibility === "hidden") continue;
        const parsedOp = parseFloat(cs.opacity);
        if (Number.isFinite(parsedOp)) opacity = parsedOp;
      }
      if (opacity <= 0.01) continue;
      const drawable = imgEl.complete && imgEl.naturalWidth > 0 ? imgEl : await loadImgUrl(src);
      if (!drawable) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
      if (layerFilter && layerFilter !== "none") {
        try { ctx.filter = layerFilter; } catch {}
      }
      try {
        ctx.drawImage(drawable, frameX, frameY, frameW, frameH);
        drewRoomPhoto = true;
      } catch {}
      ctx.restore();
    }

    if (!drewRoomPhoto) {
      const roomImg = await loadSvgImg(sceneEl?.querySelector(".wn-room-svg"));
      if (roomImg) ctx.drawImage(roomImg, frameX, frameY, frameW, frameH);
    }

    // Layer 2: Mounted wall photo frames (respecting live CSS placement & object-position)
    const wfSpecs = [
      { frameSel: ".wn-wf-1", rx: 0.741, ry: 0.312, rw: 0.067, rh: 0.090 },
      { frameSel: ".wn-wf-3", rx: 0.819, ry: 0.312, rw: 0.067, rh: 0.090 },
      { frameSel: ".wn-wf-2", rx: 0.174, ry: 0.276, rw: 0.082, rh: 0.175 }
    ];
    for (const sp of wfSpecs) {
      const frameEl = sceneEl?.querySelector(sp.frameSel);
      const imgEl = frameEl?.querySelector("img");
      const src = imgEl?.currentSrc || imgEl?.getAttribute("src") || "";
      if (frameEl && imgEl && src) {
        const loaded = imgEl.complete && imgEl.naturalWidth > 0 ? imgEl : await loadImgUrl(src);
        if (loaded) {
          const b = mapBox(frameEl, sp);
          ctx.save();
          ctx.fillStyle = "#4A3321";
          ctx.fillRect(b.x, b.y, b.w, b.h);
          ctx.fillStyle = "#EFE7DA";
          ctx.fillRect(b.x + 2, b.y + 2, Math.max(2, b.w - 4), Math.max(2, b.h - 4));
          const pad = 4;
          const iw = Math.max(2, b.w - pad * 2);
          const ih = Math.max(2, b.h - pad * 2);
          const objPos = imgEl.style?.objectPosition || (typeof getComputedStyle === "function" ? getComputedStyle(imgEl).objectPosition : "50% 50%");
          drawCoverImage(loaded, b.x + pad, b.y + pad, iw, ih, objPos);
          ctx.restore();
        }
      }
    }

    // Layer 4: Atmospheric FX Canvas (hearth firelight, dust, rain, snow, fireworks)
    const fxCv = sceneEl?.querySelector("#wn-cottage-fx");
    if (fxCv && fxCv.width > 0 && fxCv.height > 0) {
      try { ctx.drawImage(fxCv, frameX, frameY, frameW, frameH); } catch {}
    }

    // Layer 5: Optional Plant + Live Cat & Dog SVGs at their actual scene positions & facing direction
    const plantEl = sceneEl?.querySelector(".wn-hs-plant svg");
    const plantImg = await loadSvgImg(plantEl);
    if (plantImg) {
      const pb = mapBox(plantEl, { rx: 0.662, ry: 0.455, rw: 0.064, rh: 0.19 });
      ctx.drawImage(plantImg, pb.x, pb.y, pb.w, pb.h);
    }

    const drawPetActor = async (actorSel, fb) => {
      const actorEl = sceneEl?.querySelector(actorSel);
      const svgEl = actorEl?.querySelector("svg");
      const petImg = await loadSvgImg(svgEl);
      if (!petImg) return;
      const b = mapBox(svgEl || actorEl, fb);
      const flip = Boolean(actorEl?.classList.contains("is-facing-left"));
      ctx.save();
      if (flip) {
        ctx.translate(b.x + b.w / 2, b.y);
        ctx.scale(-1, 1);
        ctx.drawImage(petImg, -b.w / 2, 0, b.w, b.h);
      } else {
        ctx.drawImage(petImg, b.x, b.y, b.w, b.h);
      }
      ctx.restore();
    };
    await drawPetActor("#wn-pet-actor-cat", { rx: 0.52, ry: 0.59, rw: 0.095, rh: 0.155 });
    await drawPetActor("#wn-pet-actor-dog", { rx: 0.12, ry: 0.77, rw: 0.11, rh: 0.17 });

    // Subtle warm golden glow overlay if night/goodnight
    if (shellEl?.classList.contains("is-goodnight") || document.body.classList.contains("is-candlelight")) {
      const g = ctx.createRadialGradient(frameX + frameW * 0.76, frameY + frameH * 0.64, 10, frameX + frameW * 0.5, frameY + frameH * 0.5, frameW * 0.72);
      g.addColorStop(0, "rgba(255, 206, 128, 0.10)");
      g.addColorStop(1, "rgba(18, 12, 8, 0.24)");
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
    buildPetBowlSvg,
    buildVinylTurntableSvg,
    buildNestSvg,
    buildPlantSvg,
    buildSouvenirSvg,
    buildPetDailyDiary,
    renderCottagePolaroid,
    CottageAudio
  };
})();
