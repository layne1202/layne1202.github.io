/* ==========================================================================
   With Nana (/withnana/) — Cozy Cottage Visual Catalog, Pet SVG Art & Audio
   Pure vector storybook art (zero external textures, Retina sharp) + Web Audio
   ========================================================================== */

(function () {
  "use strict";

  const WALLPAPERS = [
    {
      id: "ivory_french",
      label: "暖象牙法式奶油木屋",
      desc: "奶杏护墙板与暖橡木人字地板，温柔松弛",
      cost: 0,
      swatch: "linear-gradient(135deg, #FBF4E7, #E6D2B7)",
      wallTop: "#FAF2E4",
      wallBot: "#EFE1CC",
      wainscot: "#E7D5BC",
      trim: "#D7BEA0",
      floorTop: "#D9B78E",
      floorBot: "#B88D60",
      floorLine: "rgba(116, 74, 38, 0.14)",
      rugOuter: "#E9D9C3",
      rugInner: "#DFC8AC",
      rugStripe: "rgba(184, 93, 75, 0.28)"
    },
    {
      id: "walnut_hearth",
      label: "深夜胡桃木复古壁炉",
      desc: "烟熏胡桃木护墙与红丝绒地毯，冬日炉火感",
      cost: 45,
      swatch: "linear-gradient(135deg, #4B372B, #2B1E17)",
      wallTop: "#443227",
      wallBot: "#32231B",
      wainscot: "#2A1C15",
      trim: "#6B4E3B",
      floorTop: "#5B3E2A",
      floorBot: "#3B2618",
      floorLine: "rgba(18, 9, 4, 0.24)",
      rugOuter: "#6E3A36",
      rugInner: "#874843",
      rugStripe: "rgba(229, 184, 118, 0.32)"
    },
    {
      id: "kyoto_wood",
      label: "日式原木阳光茶室",
      desc: "浅杉原木与青苔暖垫，清透和煦",
      cost: 55,
      swatch: "linear-gradient(135deg, #F3ECD9, #C9D3BE)",
      wallTop: "#F4EEDC",
      wallBot: "#E6DDC3",
      wainscot: "#D9CCB0",
      trim: "#BEA783",
      floorTop: "#DFC59A",
      floorBot: "#C6A472",
      floorLine: "rgba(118, 86, 46, 0.15)",
      rugOuter: "#CBD5C0",
      rugInner: "#DCE4D2",
      rugStripe: "rgba(92, 124, 96, 0.28)"
    },
    {
      id: "parisian_dusk",
      label: "橘粉落日画室",
      desc: "杏桃柔粉墙面与奶油羊羔绒地毯，落日余晖感",
      cost: 65,
      swatch: "linear-gradient(135deg, #FBE6DC, #DFB3A4)",
      wallTop: "#FBE9E0",
      wallBot: "#F0D2C4",
      wainscot: "#E5BFAF",
      trim: "#CFA390",
      floorTop: "#D9B08E",
      floorBot: "#BA8864",
      floorLine: "rgba(128, 70, 44, 0.14)",
      rugOuter: "#F5EAE0",
      rugInner: "#EEDDD0",
      rugStripe: "rgba(198, 128, 102, 0.28)"
    }
  ];

  const NESTS = [
    { id: "knit_cloud", label: "针织云朵暖窝", desc: "软乎乎的奶油羊羔绒大云朵窝", cost: 0, swatch: "#F7EFE2" },
    { id: "vintage_trunk", label: "复古行李箱改暖窝", desc: "把上海⇄太原的旧皮箱铺成双宠暖床", cost: 40, swatch: "#9A6240" },
    { id: "rattan_cabin", label: "藤编小树洞窝", desc: "手工编织暖藤小窝，带柔软格子垫", cost: 50, swatch: "#C89D6C" },
    { id: "berry_plush", label: "奶油草莓毛绒窝", desc: "淡樱粉软绒围边，贴贴睡超治愈", cost: 60, swatch: "#E5A39B" }
  ];

  const PLANTS = [
    { id: "tulip", label: "奶油郁金香", desc: "窗台上的温柔郁金香，随羁绊绽放", cost: 0, swatch: "#E58B7B" },
    { id: "monstera", label: "晴日龟背竹", desc: "宽大翠绿的北欧风室内绿植", cost: 30, swatch: "#5C8A6D" },
    { id: "osmanthus", label: "秋日金桂枝", desc: "满室金桂甜香，像十月上海的晚风", cost: 45, swatch: "#DDA64B" },
    { id: "sakura", label: "春樱玻璃瓶", desc: "清透玻璃瓶里的早春樱花枝", cost: 55, swatch: "#EFAFC0" }
  ];

  const LAMPS = [
    { id: "pleated_warm", label: "百褶奶油台灯", desc: "法式复古百褶灯罩与黄铜底座", cost: 0, swatch: "#F5DEB3" },
    { id: "wax_warmer", label: "融蜡香薰暖灯", desc: "垂弧黄铜颈与融化中的香薰蜡烛", cost: 35, swatch: "#D9A460" },
    { id: "paper_lantern", label: "和纸月光灯笼", desc: "野口勇风格柔光和纸圆灯", cost: 45, swatch: "#F9F1E1" },
    { id: "star_globe", label: "星河玻璃夜灯", desc: "琥珀玻璃球里浮动着细碎星光", cost: 60, swatch: "#C78E53" }
  ];

  const GARLANDS = [
    { id: "fairy_lights", label: "暖金星星灯串", desc: "轻柔闪烁的暖黄色萤火灯串", cost: 0, swatch: "#F2C66D" },
    { id: "ivy_vine", label: "常春藤干花串", desc: "自然垂坠的绿叶与小干花藤蔓", cost: 30, swatch: "#6B8E6E" },
    { id: "bunting_linen", label: "亚麻手工小旗", desc: "奶油与陶土红相间的手工三角旗", cost: 35, swatch: "#C97D67" },
    { id: "none", label: "留白极简墙面", desc: "干净纯粹的画廊留白", cost: 0, swatch: "#E8DFD1" }
  ];

  const FIREPLACES = [
    { id: "hearth_warm", label: "经典奶油砖壁炉", desc: "法式雕花壁炉架，可陈列相聚城市纪念品", cost: 0, swatch: "#E8DAC7" },
    { id: "cast_iron", label: "复古铸铁小火炉", desc: "北欧木屋铸铁炉膛，火焰跳动更炽热", cost: 50, swatch: "#3E3A37" }
  ];

  const DECOR_SLOTS = [
    { key: "wallpaper", label: "墙面风格", items: WALLPAPERS },
    { key: "nest", label: "猫狗暖窝", items: NESTS },
    { key: "plant", label: "窗台绿植", items: PLANTS },
    { key: "lamp", label: "晚安台灯", items: LAMPS },
    { key: "garland", label: "墙面挂饰", items: GARLANDS },
    { key: "fireplace", label: "暖炉款式", items: FIREPLACES }
  ];

  const CAT_BREEDS = {
    orange: {
      id: "orange",
      label: "橘团小猫",
      desc: "软萌大橘，自带暖洋洋太阳味",
      body: "#E6A15C",
      bodyDark: "#CC7F3B",
      belly: "#FCEFD8",
      earInner: "#F2B6A6",
      eye: "#3D2B1E",
      stripe: "#BA6C2A",
      swatch: "#E6A15C"
    },
    ragdoll: {
      id: "ragdoll",
      label: "海双布偶",
      desc: "奶油长毛与清澈蓝眼睛的小仙女",
      body: "#F7F0E4",
      bodyDark: "#7F6B5D",
      belly: "#FFFDF9",
      earInner: "#DFB8B2",
      eye: "#4A82B5",
      stripe: "#8B7565",
      swatch: "#E7DAC8"
    },
    calico: {
      id: "calico",
      label: "三花招财",
      desc: "白底橘黑三色斑块，灵动又贴心",
      body: "#FAF4EA",
      bodyDark: "#DF8D4A",
      belly: "#FFFDF9",
      earInner: "#F0B7AA",
      eye: "#4B3A26",
      stripe: "#423732",
      swatch: "#F1C498"
    },
    silver: {
      id: "silver",
      label: "银渐层",
      desc: "圆滚滚的雾银毛团与翡翠眼眸",
      body: "#D6D8DC",
      bodyDark: "#9EA4AE",
      belly: "#F4F5F7",
      earInner: "#E7BCC0",
      eye: "#528268",
      stripe: "#8A909A",
      swatch: "#C6CAD0"
    },
    tuxedo: {
      id: "tuxedo",
      label: "礼服奶牛",
      desc: "自带小领结既视感的俏皮黑猫",
      body: "#3A3634",
      bodyDark: "#242120",
      belly: "#FAF6F0",
      earInner: "#D99C9A",
      eye: "#D59C43",
      stripe: "#242120",
      swatch: "#3A3634"
    }
  };

  const DOG_BREEDS = {
    shiba: {
      id: "shiba",
      label: "微笑柴犬",
      desc: "经典赤柴与豆豆眉，最会迎你回家",
      body: "#DB9552",
      bodyDark: "#B87131",
      belly: "#FDF4E4",
      earInner: "#F0BCA8",
      eye: "#2C2119",
      swatch: "#DB9552"
    },
    corgi: {
      id: "corgi",
      label: "短腿柯基",
      desc: "雷达大耳朵与圆滚滚吐司屁股",
      body: "#D98E4B",
      bodyDark: "#B86E2E",
      belly: "#FFF9EE",
      earInner: "#F3B6A6",
      eye: "#2F221A",
      swatch: "#E4A362"
    },
    golden: {
      id: "golden",
      label: "暖阳金毛",
      desc: "垂耳大暖男，永远温柔治愈",
      body: "#E6BC73",
      bodyDark: "#C7964A",
      belly: "#FBF1D9",
      earInner: "#DCA97B",
      eye: "#35261A",
      swatch: "#E6BC73"
    },
    bichon: {
      id: "bichon",
      label: "棉花比熊",
      desc: "圆蓬蓬的白色小云朵，超爱贴贴",
      body: "#FAF7F2",
      bodyDark: "#E4DDD3",
      belly: "#FFFFFF",
      earInner: "#F1C4BE",
      eye: "#251E19",
      swatch: "#F5F0E8"
    },
    border: {
      id: "border",
      label: "灵气边牧",
      desc: "黑白经典花纹，聪明到会叼火漆信",
      body: "#383533",
      bodyDark: "#23201E",
      belly: "#FAF8F4",
      earInner: "#C89D96",
      eye: "#3B2B20",
      swatch: "#43403E"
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

  const PET_WHISPERS = {
    cat: {
      cozy: ["蜷在暖窝里晒太阳，呼噜呼噜～", "窗外的光刚刚好落在胡须上 ✦", "今天也要记得好好喝水呀", "替你们守着墙上的合影呢"],
      purring: ["呼噜呼噜…再摸两下嘛 ♡", "被你顺毛好舒服呀 ✦", "踩奶中，今天暖意值拉满！"],
      playful: ["差点就扑到羽毛逗猫棒啦！", "咻——客厅短跑冠军是我！", "再来一局嘛～"],
      sleepy: ["盖着小被子打个小盹… zZz", "等你忙完随时回来撸我哦"],
      excited: ["冻干小鱼干太香啦！喵呜 ✦", "吃饱喝足，准备去蹭豆包～"],
      visiting: ["背好小书包，正在奔赴另一座城 ✦"]
    },
    dog: {
      cozy: ["摇着尾巴等你推门回家 ✦", "刚刚嗅了嗅糯米，被它轻轻拍了爪爪", "无论隔了多少公里，我都在暖窝等你", "今天也要开开心心的呀！"],
      purring: ["汪呜～最喜欢你摸我脑袋啦 ♡", "尾巴已经摇成小螺旋桨！", "好温暖呀，想一直挨着你们"],
      playful: ["网球叼回来啦！再抛一次！", "蹦蹦跳跳，活力满满 ✦", "和糯米追着光斑跑了一圈！"],
      sleepy: ["靠在糯米旁边一起打呼噜… zZz", "替你们乖乖看着家呢"],
      excited: ["肉骨头真香！谢谢投喂 ✦", "汪！收到思念星啦！"],
      visiting: ["叼着伴手礼坐高铁去串门啦 ✦"]
    }
  };

  function getWallpaper(id) {
    return WALLPAPERS.find((w) => w.id === id) || WALLPAPERS[0];
  }

  function getBeijingHour() {
    const d = new Date(Date.now() + 8 * 3600 * 1000);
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

  function buildAccessorySvg(accId, species, isVisiting) {
    const activeAcc = isVisiting ? "backpack" : accId || "none";
    if (activeAcc === "none") return "";
    if (activeAcc === "scarf_rose") {
      return `
        <g class="wn-pet-acc">
          <path d="M 38 68 Q 56 76 74 68 Q 76 74 72 77 Q 56 83 40 77 Q 36 74 38 68 Z" fill="#C45D4E" stroke="#9B4135" stroke-width="1.2"/>
          <path d="M 62 74 L 68 89 Q 64 91 59 88 L 56 76 Z" fill="#D46E5E" stroke="#9B4135" stroke-width="1.1"/>
          <line x1="60" y1="84" x2="66" y2="83" stroke="#F8E1CE" stroke-width="1.2" opacity="0.7"/>
        </g>`;
    }
    if (activeAcc === "bow_fudan") {
      return `
        <g class="wn-pet-acc" transform="translate(56, 73)">
          <path d="M 0 0 L -11 -5 L -10 6 Z" fill="#235182" stroke="#183A61" stroke-width="1"/>
          <path d="M 0 0 L 11 -5 L 10 6 Z" fill="#235182" stroke="#183A61" stroke-width="1"/>
          <circle cx="0" cy="0.5" r="3.2" fill="#3B72AD" stroke="#183A61" stroke-width="1"/>
        </g>`;
    }
    if (activeAcc === "straw_hat") {
      const y = species === "dog" ? 19 : 21;
      return `
        <g class="wn-pet-acc" transform="translate(56, ${y})">
          <ellipse cx="0" cy="7" rx="22" ry="5.5" fill="#E8C988" stroke="#BC934D" stroke-width="1.2"/>
          <path d="M -12 6 C -11 -5 11 -5 12 6 Z" fill="#F0D69A" stroke="#BC934D" stroke-width="1.2"/>
          <path d="M -11.5 4.5 Q 0 7.5 11.5 4.5" fill="none" stroke="#C45D4E" stroke-width="2.6" stroke-linecap="round"/>
        </g>`;
    }
    if (activeAcc === "crown_star") {
      const y = species === "dog" ? 16 : 18;
      return `
        <g class="wn-pet-acc" transform="translate(56, ${y})">
          <path d="M -10 8 L -12 -2 L -4 3 L 0 -5 L 4 3 L 12 -2 L 10 8 Z" fill="#E8BC5A" stroke="#B68230" stroke-width="1.2" stroke-linejoin="round"/>
          <circle cx="0" cy="-5" r="2" fill="#FFF7D6"/>
          <circle cx="-12" cy="-2" r="1.5" fill="#FFF7D6"/>
          <circle cx="12" cy="-2" r="1.5" fill="#FFF7D6"/>
        </g>`;
    }
    if (activeAcc === "backpack") {
      return `
        <g class="wn-pet-acc" transform="translate(75, 67)">
          <rect x="-8" y="-7" width="16" height="17" rx="5" fill="#C97352" stroke="#8C4930" stroke-width="1.2"/>
          <path d="M -7 -1 Q 0 3 7 -1" fill="none" stroke="#F6DEC2" stroke-width="1.4"/>
          <circle cx="0" cy="2" r="1.8" fill="#F5D08A"/>
        </g>`;
    }
    return "";
  }

  function buildCatSvg(pet, opts = {}) {
    const b = CAT_BREEDS[pet?.breed] || CAT_BREEDS.orange;
    const pose = opts.pose || pet?.mood || "cozy";
    const isSleep = pose === "sleepy";
    const isHappy = pose === "purring" || pose === "excited" || pose === "playful";
    const isVisiting = Boolean(pet?.visit?.active) || pose === "visiting";

    const pattern =
      b.id === "orange"
        ? `<path d="M 48 28 L 50 35 M 56 26 L 56 34 M 64 28 L 62 35" stroke="${b.stripe}" stroke-width="2" stroke-linecap="round" opacity="0.72"/>
           <path d="M 35 79 Q 42 76 47 79 M 65 79 Q 72 76 77 79" stroke="${b.stripe}" stroke-width="2" stroke-linecap="round" opacity="0.55"/>`
        : b.id === "ragdoll"
          ? `<path d="M 34 38 C 36 30 47 32 51 43 C 46 49 35 48 34 38 Z" fill="${b.bodyDark}" opacity="0.55"/>
             <path d="M 78 38 C 76 30 65 32 61 43 C 66 49 77 48 78 38 Z" fill="${b.bodyDark}" opacity="0.55"/>`
          : b.id === "calico"
            ? `<ellipse cx="42" cy="34" rx="11" ry="8" fill="#DF8D4A" opacity="0.88"/>
               <ellipse cx="70" cy="36" rx="9" ry="7" fill="#3D3430" opacity="0.82"/>
               <ellipse cx="72" cy="78" rx="9" ry="7" fill="#DF8D4A" opacity="0.75"/>`
            : b.id === "silver"
              ? `<path d="M 50 28 L 52 34 M 56 27 L 56 34 M 62 28 L 60 34" stroke="${b.stripe}" stroke-width="1.6" stroke-linecap="round" opacity="0.6"/>`
              : `<ellipse cx="56" cy="56" rx="13" ry="9" fill="${b.belly}"/>`;

    const eyes = isSleep
      ? `<path d="M 42 48 Q 46 52 50 48" fill="none" stroke="#3B2A20" stroke-width="2.1" stroke-linecap="round"/>
         <path d="M 62 48 Q 66 52 70 48" fill="none" stroke="#3B2A20" stroke-width="2.1" stroke-linecap="round"/>`
      : isHappy
        ? `<path d="M 42 49 Q 46 44 50 49" fill="none" stroke="#3B2A20" stroke-width="2.2" stroke-linecap="round"/>
           <path d="M 62 49 Q 66 44 70 49" fill="none" stroke="#3B2A20" stroke-width="2.2" stroke-linecap="round"/>`
        : `<g class="wn-pet-eyes">
             <ellipse cx="46" cy="48" rx="3.8" ry="4.4" fill="${b.eye}"/>
             <circle cx="47.3" cy="46.4" r="1.4" fill="#FFFFFF"/>
             <ellipse cx="66" cy="48" rx="3.8" ry="4.4" fill="${b.eye}"/>
             <circle cx="67.3" cy="46.4" r="1.4" fill="#FFFFFF"/>
           </g>`;

    const sleepBubble = isSleep
      ? `<text x="82" y="26" font-size="11" fill="#A68259" font-family="Georgia, serif" class="wn-pet-zzz">zZz</text>`
      : "";

    return `
      <svg class="wn-pet-svg is-cat is-${pose}" viewBox="0 0 112 108" aria-hidden="true">
        <ellipse cx="56" cy="96" rx="28" ry="6.5" fill="rgba(54, 34, 18, 0.14)"/>
        <!-- Swishing Curled Tail -->
        <path class="wn-pet-tail" d="M 78 82 C 98 80 104 62 93 53 C 88 49 84 55 88 60 C 93 66 86 73 75 74"
              fill="none" stroke="${b.bodyDark}" stroke-width="7.5" stroke-linecap="round"/>
        <g class="wn-pet-body">
          <!-- Plush Body -->
          <ellipse cx="56" cy="77" rx="25" ry="20" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.3"/>
          <ellipse cx="56" cy="80" rx="14" ry="13" fill="${b.belly}" opacity="0.92"/>
          <!-- Little Paws -->
          <ellipse cx="43" cy="92" rx="6.5" ry="4.2" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
          <ellipse cx="69" cy="92" rx="6.5" ry="4.2" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
          <!-- Cat Ears -->
          <g class="wn-pet-ears">
            <path d="M 34 38 L 30 18 L 47 28 Z" fill="${b.bodyDark}" stroke="${b.bodyDark}" stroke-width="1.2" stroke-linejoin="round"/>
            <path d="M 35 35 L 33 22 L 44 29 Z" fill="${b.earInner}"/>
            <path d="M 78 38 L 82 18 L 65 28 Z" fill="${b.bodyDark}" stroke="${b.bodyDark}" stroke-width="1.2" stroke-linejoin="round"/>
            <path d="M 77 35 L 79 22 L 68 29 Z" fill="${b.earInner}"/>
          </g>
          <!-- Round Head -->
          <ellipse cx="56" cy="46" rx="24" ry="20" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.3"/>
          ${pattern}
          <!-- Rosy Cheeks -->
          <ellipse cx="38" cy="53" rx="4.6" ry="2.6" fill="#E99187" opacity="${isHappy ? "0.55" : "0.32"}"/>
          <ellipse cx="74" cy="53" rx="4.6" ry="2.6" fill="#E99187" opacity="${isHappy ? "0.55" : "0.32"}"/>
          <!-- Eyes -->
          ${eyes}
          <!-- Nose & Mouth -->
          <polygon points="56,54.8 53.6,52.2 58.4,52.2" fill="#E48D88"/>
          <path d="M 51.5 56.5 Q 54 59 56 56.5 Q 58 59 60.5 56.5" fill="none" stroke="#4D3729" stroke-width="1.5" stroke-linecap="round"/>
          <!-- Whiskers -->
          <g stroke="#7A5F49" stroke-width="1" stroke-linecap="round" opacity="0.55">
            <line x1="25" y1="50" x2="35" y2="51"/>
            <line x1="26" y1="55" x2="35" y2="54.5"/>
            <line x1="87" y1="50" x2="77" y2="51"/>
            <line x1="86" y1="55" x2="77" y2="54.5"/>
          </g>
          ${buildAccessorySvg(pet?.accessory, "cat", isVisiting)}
        </g>
        ${sleepBubble}
      </svg>`;
  }

  function buildDogSvg(pet, opts = {}) {
    const b = DOG_BREEDS[pet?.breed] || DOG_BREEDS.shiba;
    const pose = opts.pose || pet?.mood || "cozy";
    const isSleep = pose === "sleepy";
    const isHappy = pose === "purring" || pose === "excited" || pose === "playful";
    const isVisiting = Boolean(pet?.visit?.active) || pose === "visiting";
    const holdingMail = Boolean(opts.holdingMail) && !isSleep;
    const reunionSoon = Boolean(opts.reunionSoon);

    const ears =
      b.id === "golden" || b.id === "bichon"
        ? `<ellipse cx="31" cy="46" rx="8" ry="14" transform="rotate(14 31 46)" fill="${b.bodyDark}" stroke="${b.bodyDark}" stroke-width="1"/>
           <ellipse cx="81" cy="46" rx="8" ry="14" transform="rotate(-14 81 46)" fill="${b.bodyDark}" stroke="${b.bodyDark}" stroke-width="1"/>`
        : b.id === "corgi"
          ? `<path d="M 34 36 L 22 14 L 47 26 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.3" stroke-linejoin="round"/>
             <path d="M 34 33 L 26 19 L 44 27 Z" fill="${b.earInner}"/>
             <path d="M 78 36 L 90 14 L 65 26 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.3" stroke-linejoin="round"/>
             <path d="M 78 33 L 86 19 L 68 27 Z" fill="${b.earInner}"/>`
          : `<path d="M 35 37 L 29 17 L 48 27 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.3" stroke-linejoin="round"/>
             <path d="M 36 34 L 32 22 L 45 28 Z" fill="${b.earInner}"/>
             <path d="M 77 37 L 83 17 L 64 27 Z" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.3" stroke-linejoin="round"/>
             <path d="M 76 34 L 80 22 L 67 28 Z" fill="${b.earInner}"/>`;

    const faceMask =
      b.id === "shiba" || b.id === "corgi"
        ? `<path d="M 34 48 C 36 42 46 42 52 47 C 54 49 58 49 60 47 C 66 42 76 42 78 48 C 78 60 68 65 56 65 C 44 65 34 60 34 48 Z" fill="${b.belly}"/>
           <ellipse cx="47" cy="39" rx="2.4" ry="1.4" fill="${b.belly}" opacity="0.9"/>
           <ellipse cx="65" cy="39" rx="2.4" ry="1.4" fill="${b.belly}" opacity="0.9"/>`
        : b.id === "border"
          ? `<path d="M 52 26 L 60 26 L 64 62 L 48 62 Z" fill="${b.belly}"/>
             <ellipse cx="56" cy="56" rx="15" ry="9" fill="${b.belly}"/>`
          : `<ellipse cx="56" cy="55" rx="14" ry="9" fill="${b.belly}" opacity="0.85"/>`;

    const eyes = isSleep
      ? `<path d="M 42 47 Q 46 51 50 47" fill="none" stroke="#2D2018" stroke-width="2.1" stroke-linecap="round"/>
         <path d="M 62 47 Q 66 51 70 47" fill="none" stroke="#2D2018" stroke-width="2.1" stroke-linecap="round"/>`
      : isHappy
        ? `<path d="M 42 48 Q 46 43 50 48" fill="none" stroke="#2D2018" stroke-width="2.2" stroke-linecap="round"/>
           <path d="M 62 48 Q 66 43 70 48" fill="none" stroke="#2D2018" stroke-width="2.2" stroke-linecap="round"/>`
        : `<g class="wn-pet-eyes">
             <circle cx="46" cy="47" r="3.6" fill="${b.eye}"/>
             <circle cx="47.2" cy="45.6" r="1.3" fill="#FFFFFF"/>
             <circle cx="66" cy="47" r="3.6" fill="${b.eye}"/>
             <circle cx="67.2" cy="45.6" r="1.3" fill="#FFFFFF"/>
           </g>`;

    const tongue = isHappy && !holdingMail
      ? `<path d="M 53.5 58 Q 56 64.5 58.5 58 Z" fill="#EB8585"/>`
      : "";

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

    const sleepBubble = isSleep
      ? `<text x="82" y="24" font-size="11" fill="#A68259" font-family="Georgia, serif" class="wn-pet-zzz">zZz</text>`
      : "";

    return `
      <svg class="wn-pet-svg is-dog is-${pose}" viewBox="0 0 112 108" aria-hidden="true">
        <ellipse cx="56" cy="96" rx="29" ry="6.5" fill="rgba(54, 34, 18, 0.14)"/>
        <!-- Joyful Wagging Tail -->
        <path class="wn-pet-tail-dog" d="M 79 80 C 95 76 99 62 91 55" fill="none" stroke="${b.body}" stroke-width="8" stroke-linecap="round"/>
        <g class="wn-pet-body">
          <!-- Fluffy Torso -->
          <ellipse cx="56" cy="77" rx="26" ry="20" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.3"/>
          <ellipse cx="56" cy="79" rx="15" ry="14" fill="${b.belly}" opacity="0.95"/>
          <!-- Paws -->
          <ellipse cx="42" cy="92" rx="6.8" ry="4.4" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
          <ellipse cx="70" cy="92" rx="6.8" ry="4.4" fill="${b.belly}" stroke="${b.bodyDark}" stroke-width="1"/>
          <!-- Ears -->
          <g class="wn-pet-ears">${ears}</g>
          <!-- Head -->
          <ellipse cx="56" cy="46" rx="24" ry="20.5" fill="${b.body}" stroke="${b.bodyDark}" stroke-width="1.3"/>
          ${faceMask}
          <!-- Cheeks -->
          <ellipse cx="38" cy="54" rx="4.5" ry="2.4" fill="#EB9286" opacity="${isHappy ? "0.52" : "0.28"}"/>
          <ellipse cx="74" cy="54" rx="4.5" ry="2.4" fill="#EB9286" opacity="${isHappy ? "0.52" : "0.28"}"/>
          ${eyes}
          <!-- Button Nose & Smile -->
          <ellipse cx="56" cy="53" rx="3.8" ry="2.8" fill="#2E221B"/>
          <path d="M 50.5 56.5 Q 53.5 59.5 56 56.5 Q 58.5 59.5 61.5 56.5" fill="none" stroke="#3B2B22" stroke-width="1.5" stroke-linecap="round"/>
          ${tongue}
          ${mailSvg}
          ${buildAccessorySvg(pet?.accessory, "dog", isVisiting)}
        </g>
        ${suitcaseSvg}
        ${sleepBubble}
      </svg>`;
  }

  function buildNestSvg(nestId) {
    if (nestId === "vintage_trunk") {
      return `
        <g class="wn-nest-art">
          <ellipse cx="600" cy="548" rx="152" ry="30" fill="rgba(54, 34, 18, 0.14)"/>
          <rect x="462" y="476" width="276" height="72" rx="18" fill="#8C583A" stroke="#5E3822" stroke-width="2"/>
          <rect x="476" y="486" width="248" height="48" rx="14" fill="#F6EBDC" stroke="#D9C2A3" stroke-width="1.5"/>
          <rect x="510" y="476" width="14" height="72" fill="#B68243" opacity="0.72"/>
          <rect x="676" y="476" width="14" height="72" fill="#B68243" opacity="0.72"/>
          <rect x="582" y="538" width="36" height="10" rx="4" fill="#D5A65E"/>
          <text x="600" y="535" text-anchor="middle" font-size="9" fill="#E8C98F" font-family="ui-monospace, monospace" letter-spacing="2">SH ⇄ TY</text>
        </g>`;
    }
    if (nestId === "rattan_cabin") {
      return `
        <g class="wn-nest-art">
          <ellipse cx="600" cy="552" rx="154" ry="28" fill="rgba(54, 34, 18, 0.14)"/>
          <path d="M 454 510 C 454 472 746 472 746 510 C 746 550 698 558 600 558 C 502 558 454 550 454 510 Z"
                fill="#C79862" stroke="#966A3B" stroke-width="2"/>
          <ellipse cx="600" cy="508" rx="126" ry="28" fill="#F2E2C9" stroke="#C9A87E" stroke-width="1.5"/>
          <path d="M 476 524 Q 600 546 724 524 M 484 536 Q 600 556 716 536" fill="none" stroke="#9B6E3E" stroke-width="1.3" opacity="0.55"/>
        </g>`;
    }
    if (nestId === "berry_plush") {
      return `
        <g class="wn-nest-art">
          <ellipse cx="600" cy="552" rx="152" ry="28" fill="rgba(120, 56, 48, 0.14)"/>
          <path d="M 456 512 C 456 472 744 472 744 512 C 744 550 694 558 600 558 C 506 558 456 550 456 512 Z"
                fill="#E39D94" stroke="#BC7168" stroke-width="2"/>
          <ellipse cx="600" cy="508" rx="124" ry="27" fill="#FFF3EC" stroke="#E5B6AE" stroke-width="1.5"/>
          <circle cx="500" cy="528" r="2.2" fill="#FFF3EC" opacity="0.75"/>
          <circle cx="548" cy="540" r="2.2" fill="#FFF3EC" opacity="0.75"/>
          <circle cx="652" cy="540" r="2.2" fill="#FFF3EC" opacity="0.75"/>
          <circle cx="700" cy="528" r="2.2" fill="#FFF3EC" opacity="0.75"/>
        </g>`;
    }
    // Default: knit_cloud
    return `
      <g class="wn-nest-art">
        <ellipse cx="600" cy="552" rx="154" ry="28" fill="rgba(54, 34, 18, 0.13)"/>
        <path d="M 452 512 C 452 470 748 470 748 512 C 748 552 696 558 600 558 C 504 558 452 552 452 512 Z"
              fill="#F3E8D8" stroke="#D3BEA2" stroke-width="2"/>
        <ellipse cx="600" cy="507" rx="126" ry="27" fill="#FFF9F0" stroke="#DFCBB0" stroke-width="1.4"/>
        <path d="M 472 528 Q 530 544 600 544 Q 670 544 728 528" fill="none" stroke="#D3BEA2" stroke-width="1.5" stroke-dasharray="6 5" opacity="0.7"/>
      </g>`;
  }

  function buildPlantSvg(plantId, stage = 2) {
    const s = Math.max(1, Math.min(5, Number(stage) || 2));
    const pot = `
      <path d="M 22 68 L 54 68 L 49 92 L 27 92 Z" fill="#C97B5D" stroke="#9B563C" stroke-width="1.4"/>
      <rect x="19" y="62" width="38" height="7" rx="3" fill="#D98D6E" stroke="#9B563C" stroke-width="1.3"/>`;

    let foliage = "";
    if (plantId === "monstera") {
      foliage = `
        <path d="M 38 62 Q 36 44 26 36" fill="none" stroke="#4D785B" stroke-width="2.2" stroke-linecap="round"/>
        <ellipse cx="22" cy="33" rx="11" ry="8" transform="rotate(-24 22 33)" fill="#5E916F"/>
        ${s >= 2 ? `<path d="M 38 62 Q 42 42 52 34" fill="none" stroke="#4D785B" stroke-width="2.2" stroke-linecap="round"/>
        <ellipse cx="55" cy="31" rx="12" ry="8.5" transform="rotate(22 55 31)" fill="#4F8261"/>` : ""}
        ${s >= 3 ? `<path d="M 38 62 Q 38 35 38 22" fill="none" stroke="#4D785B" stroke-width="2.2" stroke-linecap="round"/>
        <ellipse cx="38" cy="18" rx="12" ry="9" fill="#69A07B"/>` : ""}`;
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
      // Default: tulip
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

  /* ==================== PROCEDURAL WEB AUDIO SOUNDSCAPE ENGINE ==================== */
  const CottageAudio = {
    ctx: null,
    activeMode: "off",
    nodes: [],
    masterGain: null,
    crackleTimer: 0,

    ensureCtx() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return this.ctx;
    },

    stop() {
      if (this.crackleTimer) {
        clearInterval(this.crackleTimer);
        this.crackleTimer = 0;
      }
      this.nodes.forEach((n) => {
        try {
          if (typeof n.stop === "function") n.stop();
          if (typeof n.disconnect === "function") n.disconnect();
        } catch {}
      });
      this.nodes = [];
      if (this.masterGain) {
        try { this.masterGain.disconnect(); } catch {}
        this.masterGain = null;
      }
      this.activeMode = "off";
    },

    start(mode = "fireplace") {
      if (mode === "off") {
        this.stop();
        return "off";
      }
      this.stop();
      const ctx = this.ensureCtx();
      if (!ctx) return "off";

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(0.065, ctx.currentTime + 0.9);
      master.connect(ctx.destination);
      this.masterGain = master;

      const makeNoiseSource = (seconds = 3) => {
        const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
        const data = buf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < data.length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.95 * b2 + white * 0.048;
          data[i] = (b0 + b1 + b2 + white * 0.08) * 0.45;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        return src;
      };

      if (mode === "rain") {
        const src = makeNoiseSource(3);
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1150;
        bp.Q.value = 0.7;
        src.connect(bp);
        bp.connect(master);
        src.start();
        this.nodes.push(src, bp);
      } else if (mode === "fireplace") {
        const src = makeNoiseSource(3);
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 420;
        src.connect(lp);
        lp.connect(master);
        src.start();
        this.nodes.push(src, lp);
        // Gentle warm ember crackles
        this.crackleTimer = window.setInterval(() => {
          if (this.activeMode !== "fireplace" || !this.ctx || !this.masterGain || document.hidden) return;
          if (Math.random() > 0.55) return;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.value = 800 + Math.random() * 1600;
          g.gain.setValueAtTime(0.0001, ctx.currentTime);
          g.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 0.004);
          g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.032);
          osc.connect(g);
          g.connect(master);
          osc.start();
          osc.stop(ctx.currentTime + 0.04);
        }, 420);
      } else if (mode === "vinyl") {
        const src = makeNoiseSource(3);
        const hp = ctx.createBiquadFilter();
        hp.type = "bandpass";
        hp.frequency.value = 2400;
        hp.Q.value = 1.4;
        const gNoise = ctx.createGain();
        gNoise.gain.value = 0.28;
        src.connect(hp);
        hp.connect(gNoise);
        gNoise.connect(master);
        src.start();
        this.nodes.push(src, hp, gNoise);
        // Soft warm Rhodes-like chord drone
        [261.63, 329.63, 392.0, 493.88].forEach((freq) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = "sine";
          osc.frequency.value = freq;
          g.gain.value = 0.07;
          osc.connect(g);
          g.connect(master);
          osc.start();
          this.nodes.push(osc, g);
        });
      } else if (mode === "purr") {
        // Gentle 26Hz + 52Hz rhythmic feline purr
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const purrGain = ctx.createGain();
        const lp = ctx.createBiquadFilter();
        osc1.type = "sawtooth";
        osc1.frequency.value = 26;
        osc2.type = "triangle";
        osc2.frequency.value = 52;
        lp.type = "lowpass";
        lp.frequency.value = 155;
        purrGain.gain.value = 0.55;
        lfo.frequency.value = 0.42; // calm breathing inhale/exhale cycle
        lfoGain.gain.value = 0.35;
        lfo.connect(lfoGain);
        lfoGain.connect(purrGain.gain);
        osc1.connect(lp);
        osc2.connect(lp);
        lp.connect(purrGain);
        purrGain.connect(master);
        osc1.start();
        osc2.start();
        lfo.start();
        this.nodes.push(osc1, osc2, lfo, lfoGain, purrGain, lp);
      }

      this.activeMode = mode;
      return mode;
    },

    playFoley(kind = "chime") {
      try {
        const ctx = this.ensureCtx();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        if (kind === "purr") {
          osc.type = "sine";
          osc.frequency.setValueAtTime(340, now);
          osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
          g.gain.setValueAtTime(0.001, now);
          g.gain.exponentialRampToValueAtTime(0.032, now + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
          osc.connect(g);
          g.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.22);
        } else if (kind === "lamp") {
          osc.type = "triangle";
          osc.frequency.setValueAtTime(660, now);
          osc.frequency.exponentialRampToValueAtTime(440, now + 0.06);
          g.gain.setValueAtTime(0.03, now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
          osc.connect(g);
          g.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.09);
        } else {
          // Gentle chime
          osc.type = "sine";
          osc.frequency.setValueAtTime(kind === "shake" ? 587.33 : 523.25, now);
          osc.frequency.exponentialRampToValueAtTime(kind === "shake" ? 880 : 783.99, now + 0.16);
          g.gain.setValueAtTime(0.001, now);
          g.gain.exponentialRampToValueAtTime(0.036, now + 0.03);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
          osc.connect(g);
          g.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.32);
        }
      } catch {}
    }
  };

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
    PET_WHISPERS,
    getWallpaper,
    getBeijingHour,
    getSkyPhase,
    buildCatSvg,
    buildDogSvg,
    buildNestSvg,
    buildPlantSvg,
    buildSouvenirSvg,
    CottageAudio
  };
})();
