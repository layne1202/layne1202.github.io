/* ==========================================================================
   With Nana (/withnana/) — All-China 34-Province & Multi-Landmark
   2x HiDPI Real-Time Window Vista & Astronomical Optics Engine
   - Full 34 Chinese Provincial Regions (100% Real Landmark Photography)
   - Shanghai (4 Rotating Iconic Landmarks) & Shanxi (4 Rotating Iconic Landmarks)
   - Smart City/Province Resolution + Session Random Rotation + Manual Preview
   - True Astronomical Dawn / Day / Dusk / Night Optical Grading per Pane
   - Live Raindrops, 3-Depth Snow, Fog Haze, Twinkling Stars & Crescent Moon
   - Bounded LRU Bitmap Cache (max 4 plates in RAM) · Zero Unused Downloads
   ========================================================================== */

(function () {
  "use strict";

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function classifyWeather(w) {
    const fx = String(w?.fx || w?.icon || "").toLowerCase();
    const lbl = String(w?.label || "");
    const rawDetail = String(w?.detail || "").toLowerCase();
    const code = Number(w?.weatherCode);
    const numOrNull = (v) => (v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
    const precip = numOrNull(w?.precipitation);
    const snowCm = numOrNull(w?.snowfallCm ?? w?.snowfall);
    const visM = numOrNull(w?.visibilityM ?? w?.visibility);
    const hum = numOrNull(w?.humidity);
    const windKmh = Math.max(0, Math.min(72, numOrNull(w?.windKmh) ?? 10));
    const tempC = numOrNull(w?.tempC);

    // Derive fine-grained meteorological detail & intensity (honors Worker detail OR infers from WMO + physical metrics)
    let detail = rawDetail;
    if (!detail || detail === "fog" || detail === "drizzle") {
      if (detail === "fog" || code === 45 || code === 48 || /[雾霾]/u.test(lbl)) {
        if (code === 48 || /冻雾|雾凇/u.test(lbl) || (tempC !== null && tempC <= 0 && (visM === null || visM < 900))) detail = "rime-fog";
        else if (/浓雾/u.test(lbl) || (visM !== null && visM < 500)) detail = "fog-dense";
        else if (/淡雾|轻雾/u.test(lbl) || (visM !== null && visM >= 1500)) detail = "fog-light";
        else detail = "fog-moderate";
      } else if (detail === "drizzle" || [51, 53, 55].includes(code) || /毛毛雨|微雨/u.test(lbl)) {
        if (code === 51 || /毛毛雨/u.test(lbl) || (precip !== null && precip > 0 && precip < 0.2)) detail = "drizzle-light";
        else detail = "drizzle-moderate";
      } else if ([95, 96, 99].includes(code) || /雷/u.test(lbl)) {
        detail = "thunder";
      } else if ([56, 57, 66, 67].includes(code) || /雨夹雪|冻雨/u.test(lbl)) {
        detail = "sleet";
      } else if ([75, 86].includes(code) || /暴雪|大雪/u.test(lbl)) {
        detail = (/暴雪/u.test(lbl) || (snowCm !== null && snowCm >= 4.5)) ? "blizzard" : "heavy-snow";
      } else if (code === 73 || /中雪/u.test(lbl)) {
        detail = "snow";
      } else if (code === 77 || /零星/u.test(lbl)) {
        detail = "snow-flurry";
      } else if ([71, 85].includes(code) || /小雪|雪/u.test(lbl) || fx.includes("snow")) {
        detail = "light-snow";
      } else if ([65, 82].includes(code) || /暴雨|大雨/u.test(lbl)) {
        detail = (/暴雨/u.test(lbl) || (precip !== null && precip >= 16)) ? "downpour" : "heavy-rain";
      } else if ([63, 81].includes(code) || /中雨/u.test(lbl)) {
        detail = "rain";
      } else if ([61, 80].includes(code) || /小雨|小阵雨/u.test(lbl)) {
        detail = "light-rain";
      } else if (fx.includes("rain") || fx.includes("storm") || lbl.includes("雨")) {
        detail = "rain";
      } else if (visM !== null && visM < 4500 && (hum === null || hum >= 76)) {
        detail = visM < 500 ? "fog-dense" : visM < 1500 ? "fog-moderate" : "fog-light";
      } else if (code === 3 || /阴/u.test(lbl)) {
        detail = "overcast";
      } else if (code === 2 || /多云/u.test(lbl)) {
        detail = "partly-cloudy";
      } else if (code === 1 || /少云/u.test(lbl)) {
        detail = "few-clouds";
      } else {
        detail = "clear";
      }
    }

    const isThunder = detail === "thunder";
    const isSleet = detail === "sleet";
    const isDrizzleLight = detail === "drizzle-light";
    const isDrizzleMod = detail === "drizzle-moderate";
    const isLightRain = detail === "light-rain";
    const isDownpour = detail === "downpour" || isThunder;
    const isHeavyRain = detail === "heavy-rain" || isDownpour;
    const isRain =
      isThunder || isSleet || isDrizzleLight || isDrizzleMod || isLightRain || isHeavyRain || detail === "rain" ||
      fx.includes("rain") || fx.includes("storm") || fx.includes("drizzle") || lbl.includes("雨") ||
      (Number.isFinite(code) && ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95));

    const isSnowFlurry = detail === "snow-flurry";
    const isLightSnow = detail === "light-snow";
    const isBlizzard = detail === "blizzard";
    const isHeavySnow = detail === "heavy-snow" || isBlizzard;
    const isSnow =
      isSnowFlurry || isLightSnow || isHeavySnow || detail === "snow" ||
      fx.includes("snow") || lbl.includes("雪") ||
      (Number.isFinite(code) && ((code >= 71 && code <= 77) || code === 85 || code === 86));

    const isRimeFog = detail === "rime-fog";
    const isFogLight = detail === "fog-light";
    const isFogDense = detail === "fog-dense" || isRimeFog;
    const isFog = isFogLight || isFogDense || detail === "fog-moderate" || fx.includes("fog") || /[雾霾]/u.test(lbl) || code === 45 || code === 48;
    const isOvercast = detail === "overcast";
    const isCloudy =
      isRain || isSnow || isFog || isOvercast || detail === "partly-cloudy" ||
      fx.includes("cloud") || fx.includes("overcast") || /[云阴]/u.test(lbl) ||
      (Number.isFinite(Number(w?.cloudCover)) && Number(w.cloudCover) >= 55);

    const intensity = numOrNull(w?.intensity) ?? (
      isThunder || isDownpour || isBlizzard ? 1.0 :
      isHeavyRain || isHeavySnow || isFogDense ? 0.92 :
      detail === "rain" || detail === "snow" || detail === "fog-moderate" || isSleet ? 0.72 :
      isLightRain || isLightSnow ? 0.48 :
      isDrizzleMod || isFogLight ? 0.34 :
      isDrizzleLight || isSnowFlurry ? 0.20 : 0
    );

    return {
      detail,
      intensity: clamp(intensity, 0, 1),
      isRain,
      isDrizzleLight,
      isDrizzleMod,
      isLightRain,
      isHeavyRain,
      isDownpour,
      isThunder,
      isSleet,
      isSnow,
      isSnowFlurry,
      isLightSnow,
      isHeavySnow,
      isBlizzard,
      isFog,
      isFogLight,
      isFogDense,
      isRimeFog,
      isOvercast,
      isCloudy,
      windKmh,
      visibilityM: visM
    };
  }

  function resolveSolarContext(weatherObj = null) {
    const nowMs = Date.now();
    const offsetSec = Number.isFinite(Number(weatherObj?.utcOffsetSeconds))
      ? Number(weatherObj.utcOffsetSeconds)
      : 28800;
    const localDate = new Date(nowMs + offsetSec * 1000);
    const localMinutes = localDate.getUTCHours() * 60 + localDate.getUTCMinutes();

    const parseMin = (iso) => {
      if (!iso || typeof iso !== "string") return null;
      const m = iso.match(/T(\d{2}):(\d{2})/);
      return m ? Number(m[1]) * 60 + Number(m[2]) : null;
    };
    const sr = parseMin(weatherObj?.sunriseIso);
    const ss = parseMin(weatherObj?.sunsetIso);

    let phase = "night";
    let sunProgress = 0.5;
    if (sr !== null && ss !== null && ss > sr) {
      if (localMinutes >= sr - 35 && localMinutes < sr + 55) phase = "dawn";
      else if (localMinutes >= sr + 55 && localMinutes < ss - 65) phase = "day";
      else if (localMinutes >= ss - 65 && localMinutes < ss + 35) phase = "dusk";
      else phase = "night";
      sunProgress = clamp((localMinutes - sr) / Math.max(60, ss - sr), 0, 1);
    } else if (weatherObj && (weatherObj.isDay === 0 || weatherObj.isDay === 1)) {
      if (weatherObj.isDay === 0) {
        if (localMinutes >= 315 && localMinutes < 420) phase = "dawn";
        else if (localMinutes >= 1030 && localMinutes < 1140) phase = "dusk";
        else phase = "night";
      } else {
        if (localMinutes < 480) phase = "dawn";
        else if (localMinutes >= 1010) phase = "dusk";
        else phase = "day";
      }
      sunProgress = clamp((localMinutes - 390) / (1070 - 390), 0, 1);
    } else {
      const srFb = 390; // ~06:30 fallback
      const ssFb = 1070; // ~17:50 fallback
      if (localMinutes >= srFb - 35 && localMinutes < srFb + 55) phase = "dawn";
      else if (localMinutes >= srFb + 55 && localMinutes < ssFb - 65) phase = "day";
      else if (localMinutes >= ssFb - 65 && localMinutes < ssFb + 35) phase = "dusk";
      else phase = "night";
      sunProgress = clamp((localMinutes - srFb) / (ssFb - srFb), 0, 1);
    }

    return { phase, localMinutes, sunProgress, isNight: phase === "night" };
  }

  function getSkyStops(phase, wc) {
    if (phase === "night") {
      if (wc.isSnow) return ["#111C30", "#1E304E", "#374E70", "#556E8F"];
      if (wc.isRain) return ["#0C1320", "#172336", "#273850", "#3D4E66"];
      return ["#081020", "#12213F", "#1F365E", "#364F77"];
    }
    if (phase === "dawn") {
      if (wc.isRain) return ["#536781", "#858F9E", "#C6B6B0", "#DFCFC6"];
      return ["#3F699D", "#7C97BC", "#DFA092", "#FCE2BC"];
    }
    if (phase === "dusk") {
      if (wc.isRain) return ["#384664", "#6B6878", "#A5837A", "#CCAE9B"];
      return ["#27386B", "#6D547C", "#CE7A6B", "#F9C589"];
    }
    if (wc.isSnow) return ["#7F99B3", "#A7BDCE", "#CFDBE5", "#ECF2F7"];
    if (wc.isRain) return ["#536A82", "#7C91A6", "#A9B9C8", "#D0DAE2"];
    if (wc.isFog) return ["#8FA4B8", "#B7C6D4", "#D8E1E9", "#EEF3F7"];
    if (wc.isCloudy) return ["#5D8EC0", "#8BB4DA", "#BCD5EB", "#E8F1F8"];
    return ["#2F77C4", "#5EA3DF", "#9CCBF1", "#E6F4FE"];
  }

  function seeded(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  /* ==================== COMPLETE 34-PROVINCE + 40-LANDMARK CHINA VISTA ATLAS ==================== */
  const VISTA_BOUNDS = Object.freeze({
    MAX_CACHED_CLASSIC: 3,
    MAX_CACHED_PLATES: 5,
    CLASSIC_VERSION: "20261207s",
    NEAR_VERSION: "20261209c",
    PLATE_VERSION: "20261208s",
    NIGHT_STAR_COUNT: 22
  });

  const VISTA_TIER_STORAGE_KEY = "withnana-vista-tier-v1";

  const PROVINCE_VISTAS = Object.freeze({
    shanghai: {
      province: "上海市",
      short: "上海",
      region: "华东",
      landmarks: [
        { id: "shanghai_far", name: "陆家嘴外滩远眺", type: "suite", suite: "far", side: "shanghai" }
      ]
    },
    shanxi: {
      province: "山西省",
      short: "山西",
      region: "华北",
      landmarks: [
        { id: "shanxi_far", name: "永祚寺双塔远眺", type: "suite", suite: "far", side: "taiyuan" }
      ]
    },
    beijing: {
      province: "北京市", short: "北京", region: "华北",
      landmarks: [{ id: "beijing", name: "故宫角楼", src: "art/vistas/beijing.webp" }]
    },
    tianjin: {
      province: "天津市", short: "天津", region: "华北",
      landmarks: [{ id: "tianjin", name: "海河天津之眼", src: "art/vistas/tianjin.webp" }]
    },
    hebei: {
      province: "河北省", short: "河北", region: "华北",
      landmarks: [{ id: "hebei", name: "金山岭长城", src: "art/vistas/hebei.webp" }]
    },
    neimenggu: {
      province: "内蒙古自治区", short: "内蒙古", region: "华北",
      landmarks: [{ id: "neimenggu", name: "呼伦贝尔草原", src: "art/vistas/neimenggu.webp" }]
    },
    liaoning: {
      province: "辽宁省", short: "辽宁", region: "东北",
      landmarks: [{ id: "liaoning", name: "大连星海湾大桥", src: "art/vistas/liaoning.webp" }]
    },
    jilin: {
      province: "吉林省", short: "吉林", region: "东北",
      landmarks: [{ id: "jilin", name: "长白山天池", src: "art/vistas/jilin.webp" }]
    },
    heilongjiang: {
      province: "黑龙江省", short: "黑龙江", region: "东北",
      landmarks: [{ id: "heilongjiang", name: "哈尔滨圣索菲亚", src: "art/vistas/heilongjiang.webp" }]
    },
    jiangsu: {
      province: "江苏省", short: "江苏", region: "华东",
      landmarks: [{ id: "jiangsu", name: "苏州山塘水乡", src: "art/vistas/jiangsu.webp" }]
    },
    zhejiang: {
      province: "浙江省", short: "浙江", region: "华东",
      landmarks: [{ id: "zhejiang", name: "杭州西湖雷峰塔", src: "art/vistas/zhejiang.webp" }]
    },
    anhui: {
      province: "安徽省", short: "安徽", region: "华东",
      landmarks: [{ id: "anhui", name: "黄山云海奇峰", src: "art/vistas/anhui.webp" }]
    },
    fujian: {
      province: "福建省", short: "福建", region: "华东",
      landmarks: [{ id: "fujian", name: "厦门鼓浪屿", src: "art/vistas/fujian.webp" }]
    },
    jiangxi: {
      province: "江西省", short: "江西", region: "华东",
      landmarks: [{ id: "jiangxi", name: "南昌滕王阁", src: "art/vistas/jiangxi.webp" }]
    },
    shandong: {
      province: "山东省", short: "山东", region: "华东",
      landmarks: [{ id: "shandong", name: "青岛红瓦栈桥", src: "art/vistas/shandong.webp" }]
    },
    henan: {
      province: "河南省", short: "河南", region: "华中",
      landmarks: [{ id: "henan", name: "老君山云海金顶", src: "art/vistas/henan.webp" }]
    },
    hubei: {
      province: "湖北省", short: "湖北", region: "华中",
      landmarks: [{ id: "hubei", name: "武汉黄鹤楼", src: "art/vistas/hubei.webp" }]
    },
    hunan: {
      province: "湖南省", short: "湖南", region: "华中",
      landmarks: [{ id: "hunan", name: "张家界武陵源", src: "art/vistas/hunan.webp" }]
    },
    guangdong: {
      province: "广东省", short: "广东", region: "华南",
      landmarks: [{ id: "guangdong", name: "广州塔珠江", src: "art/vistas/guangdong.webp" }]
    },
    guangxi: {
      province: "广西壮族自治区", short: "广西", region: "华南",
      landmarks: [{ id: "guangxi", name: "桂林漓江山水", src: "art/vistas/guangxi.webp" }]
    },
    hainan: {
      province: "海南省", short: "海南", region: "华南",
      landmarks: [{ id: "hainan", name: "三亚亚龙湾", src: "art/vistas/hainan.webp" }]
    },
    chongqing: {
      province: "重庆市", short: "重庆", region: "西南",
      landmarks: [{ id: "chongqing", name: "重庆千厮门江景", src: "art/vistas/chongqing.webp" }]
    },
    sichuan: {
      province: "四川省", short: "四川", region: "西南",
      landmarks: [{ id: "sichuan", name: "雪山下的成都", src: "art/vistas/sichuan.webp" }]
    },
    guizhou: {
      province: "贵州省", short: "贵州", region: "西南",
      landmarks: [{ id: "guizhou", name: "西江千户苗寨", src: "art/vistas/guizhou.webp" }]
    },
    yunnan: {
      province: "云南省", short: "云南", region: "西南",
      landmarks: [{ id: "yunnan", name: "大理崇圣寺三塔", src: "art/vistas/yunnan.webp" }]
    },
    tibet: {
      province: "西藏自治区", short: "西藏", region: "西南",
      landmarks: [{ id: "tibet", name: "拉萨布达拉宫", src: "art/vistas/tibet.webp" }]
    },
    shaanxi: {
      province: "陕西省", short: "陕西", region: "西北",
      landmarks: [{ id: "shaanxi", name: "西安大雁塔", src: "art/vistas/shaanxi.webp" }]
    },
    gansu: {
      province: "甘肃省", short: "甘肃", region: "西北",
      landmarks: [{ id: "gansu", name: "敦煌鸣沙山月牙泉", src: "art/vistas/gansu.webp" }]
    },
    qinghai: {
      province: "青海省", short: "青海", region: "西北",
      landmarks: [{ id: "qinghai", name: "青海茶卡盐湖", src: "art/vistas/qinghai.webp" }]
    },
    ningxia: {
      province: "宁夏回族自治区", short: "宁夏", region: "西北",
      landmarks: [{ id: "ningxia", name: "宁夏黄河峡谷", src: "art/vistas/ningxia.webp" }]
    },
    xinjiang: {
      province: "新疆维吾尔自治区", short: "新疆", region: "西北",
      landmarks: [{ id: "xinjiang", name: "新疆赛里木湖", src: "art/vistas/xinjiang.webp" }]
    },
    hongkong: {
      province: "香港特别行政区", short: "香港", region: "港澳台",
      landmarks: [{ id: "hongkong", name: "香港维多利亚港", src: "art/vistas/hongkong.webp" }]
    },
    macau: {
      province: "澳门特别行政区", short: "澳门", region: "港澳台",
      landmarks: [{ id: "macau", name: "澳门大三巴牌坊", src: "art/vistas/macau.webp" }]
    },
    taiwan: {
      province: "台湾省", short: "台湾", region: "港澳台",
      landmarks: [{ id: "taiwan", name: "台北 101 远眺", src: "art/vistas/taiwan.webp" }]
    }
  });

  // Comprehensive Province & City Alias Lookup (34 Provinces + 260+ Prefecture Cities & Landmarks!)
  const PROVINCE_MATCH_RULES = [
    ["shanghai", ["上海", "沪", "浦东", "徐汇", "静安", "黄浦", "虹口", "杨浦", "闵行", "松江", "青浦", "嘉定", "崇明", "奉贤", "金山", "长宁", "普陀", "宝山", "武康", "外滩", "豫园"]],
    ["shanxi", ["山西", "晋", "太原", "大同", "平遥", "晋中", "运城", "临汾", "忻州", "五台", "长治", "阳泉", "晋城", "朔州", "吕梁", "恒山", "云冈", "悬空寺"]],
    ["beijing", ["北京", "京", "故宫", "海淀", "朝阳区", "北京朝阳", "东城", "西城", "通州", "昌平", "延庆", "怀柔", "密云", "八达岭"]],
    ["tianjin", ["天津", "津", "滨海", "塘沽", "蓟州", "海河"]],
    ["hebei", ["河北", "冀", "石家庄", "秦皇岛", "北戴河", "承德", "保定", "唐山", "邯郸", "邢台", "张家口", "崇礼", "沧州", "廊坊", "衡水", "雄安", "正定", "金山岭"]],
    ["neimenggu", ["内蒙古", "内蒙", "呼和浩特", "呼伦贝尔", "包头", "鄂尔多斯", "赤峰", "通辽", "锡林郭勒", "阿拉善", "乌兰察布", "满洲里", "海拉尔", "阿尔山"]],
    ["liaoning", ["辽宁", "辽", "沈阳", "大连", "鞍山", "抚顺", "本溪", "丹东", "锦州", "营口", "阜新", "辽阳", "盘锦", "铁岭", "辽宁朝阳", "朝阳市", "朝阳", "葫芦岛"]],
    ["jilin", ["吉林", "长春", "延吉", "延边", "长白山", "四平", "辽源", "通化", "白山", "松原", "白城"]],
    ["heilongjiang", ["黑龙江", "黑", "哈尔滨", "漠河", "齐齐哈尔", "牡丹江", "雪乡", "佳木斯", "大庆", "伊春", "黑河", "绥化", "鸡西", "鹤岗", "双鸭山", "七台河", "大兴安岭"]],
    ["jiangsu", ["江苏", "苏", "南京", "苏州", "无锡", "扬州", "常州", "南通", "徐州", "镇江", "泰州", "盐城", "淮安", "连云港", "宿迁", "昆山", "周庄", "同里"]],
    ["zhejiang", ["浙江", "浙", "杭州", "宁波", "舟山", "普陀山", "绍兴", "嘉兴", "乌镇", "西塘", "湖州", "莫干山", "温州", "金华", "义乌", "衢州", "台州", "丽水", "千岛湖"]],
    ["anhui", ["安徽", "皖", "合肥", "黄山", "宏村", "芜湖", "蚌埠", "淮南", "马鞍山", "淮北", "铜陵", "安庆", "滁州", "阜阳", "宿州", "六安", "亳州", "池州", "九华山", "宣城"]],
    ["fujian", ["福建", "闽", "福州", "厦门", "鼓浪屿", "泉州", "平潭", "漳州", "莆田", "三明", "南平", "武夷山", "龙岩", "宁德", "霞浦"]],
    ["jiangxi", ["江西", "赣", "南昌", "景德镇", "婺源", "九江", "庐山", "萍乡", "新余", "鹰潭", "赣州", "吉安", "井冈山", "宜春", "抚州", "上饶", "三清山"]],
    ["shandong", ["山东", "鲁", "济南", "青岛", "威海", "烟台", "蓬莱", "泰安", "泰山", "曲阜", "济宁", "淄博", "枣庄", "东营", "潍坊", "日照", "临沂", "德州", "聊城", "滨州", "菏泽"]],
    ["henan", ["河南", "豫", "郑州", "洛阳", "开封", "老君山", "登封", "少林", "安阳", "鹤壁", "新乡", "焦作", "云台山", "濮阳", "许昌", "漯河", "三门峡", "南阳", "商丘", "信阳", "周口", "驻马店"]],
    ["hubei", ["湖北", "鄂", "武汉", "宜昌", "恩施", "襄阳", "十堰", "武当山", "荆州", "荆门", "鄂州", "孝感", "黄冈", "咸宁", "随州", "神农架"]],
    ["hunan", ["湖南", "湘", "长沙", "张家界", "凤凰", "湘西", "株洲", "湘潭", "衡阳", "衡山", "邵阳", "岳阳", "常德", "益阳", "郴州", "永州", "怀化", "娄底"]],
    ["guangdong", ["广东", "粤", "广州", "深圳", "珠海", "汕头", "佛山", "顺德", "东莞", "惠州", "中山", "江门", "湛江", "茂名", "肇庆", "梅州", "汕尾", "河源", "阳江", "清远", "潮州", "揭阳", "云浮", "韶关"]],
    ["guangxi", ["广西", "桂", "南宁", "桂林", "阳朔", "北海", "涠洲岛", "柳州", "梧州", "防城港", "钦州", "贵港", "玉林", "百色", "贺州", "河池", "来宾", "崇左"]],
    ["qinghai", ["青海", "青", "西宁", "青海湖", "茶卡", "海东", "海北", "黄南", "海南州", "海南藏族自治州", "果洛", "玉树", "海西", "格尔木", "德令哈", "茫崖", "门源"]],
    ["hainan", ["海南", "琼", "海口", "三亚", "万宁", "陵水", "文昌", "琼海", "儋州", "五指山", "亚龙湾", "蜈支洲"]],
    ["chongqing", ["重庆", "渝", "洪崖洞", "武隆", "万州", "涪陵", "永川", "合川", "南川", "仙女山"]],
    ["sichuan", ["四川", "川", "蜀", "成都", "乐山", "峨眉", "九寨沟", "甘孜", "稻城", "亚丁", "阿坝", "川西", "绵阳", "德阳", "自贡", "攀枝花", "泸州", "遂宁", "内江", "南充", "眉山", "宜宾", "广安", "达州", "雅安", "巴中", "资阳", "凉山", "西昌", "都江堰", "青城山"]],
    ["guizhou", ["贵州", "黔", "贵阳", "安顺", "黄果树", "遵义", "六盘水", "毕节", "铜仁", "梵净山", "黔东南", "西江", "苗寨", "荔波", "镇远", "兴义"]],
    ["yunnan", ["云南", "滇", "昆明", "大理", "洱海", "丽江", "玉龙雪山", "香格里拉", "西双版纳", "腾冲", "保山", "曲靖", "玉溪", "抚仙湖", "普洱", "红河", "建水", "弥勒", "文山", "普者黑", "楚雄", "德宏", "芒市", "怒江", "迪庆", "泸沽湖"]],
    ["tibet", ["西藏", "藏", "拉萨", "林芝", "日喀则", "昌都", "山南", "那曲", "阿里", "珠峰", "纳木错", "羊卓雍错"]],
    ["shaanxi", ["陕西", "陕", "秦", "西安", "咸阳", "延安", "华山", "渭南", "宝鸡", "铜川", "汉中", "榆林", "安康", "商洛"]],
    ["gansu", ["甘肃", "甘", "陇", "兰州", "敦煌", "张掖", "嘉峪关", "酒泉", "天水", "武威", "白银", "平凉", "庆阳", "定西", "陇南", "甘南", "临夏", "月牙泉"]],
    ["ningxia", ["宁夏", "宁", "银川", "中卫", "沙坡头", "石嘴山", "吴忠", "固原", "贺兰"]],
    ["xinjiang", ["新疆", "新", "乌鲁木齐", "阿勒泰", "喀纳斯", "禾木", "伊犁", "赛里木湖", "那拉提", "喀什", "吐鲁番", "克拉玛依", "哈密", "昌吉", "天池", "博尔塔拉", "巴音郭楞", "库尔勒", "阿克苏", "和田", "塔城", "独库"]],
    ["hongkong", ["香港", "港", "九龙", "新界", "维多利亚", "尖沙咀", "中环"]],
    ["macau", ["澳门", "澳", "氹仔", "路环", "大三巴"]],
    ["taiwan", ["台湾", "台", "台北", "高雄", "台中", "台南", "花莲", "垦丁", "日月潭", "阿里山", "九份", "基隆", "新竹", "澎湖"]]
  ];

  function resolveProvinceByCoords(lat, lon) {
    const la = Number(lat);
    const lo = Number(lon);
    if (!Number.isFinite(la) || !Number.isFinite(lo)) return "";
    // Reject coordinates clearly outside China bounding box
    if (la < 17 || la > 54.5 || lo < 72.5 || lo > 136) return "";
    const atlas = window.WithNanaData?.CITY_ATLAS;
    if (!Array.isArray(atlas) || !atlas.length) return "";
    let bestProv = "";
    let bestDist2 = Infinity;
    for (const c of atlas) {
      if (c.region !== "cn" || !Number.isFinite(c.lat) || !Number.isFinite(c.lon)) continue;
      const d2 = (c.lat - la) * (c.lat - la) + (c.lon - lo) * (c.lon - lo);
      if (d2 < bestDist2) {
        bestDist2 = d2;
        bestProv = c.province || "";
      }
    }
    if (bestProv) {
      for (const [key, cfg] of Object.entries(PROVINCE_VISTAS)) {
        if (bestProv.includes(cfg.short) || cfg.province === bestProv) return key;
      }
    }
    return "";
  }

  function resolveProvinceKey(cityOrProvince = "", fallbackKey = "shanghai", lat = null, lon = null) {
    const raw = String(cityOrProvince || "").trim();
    if (raw) {
      if (PROVINCE_VISTAS[raw]) return raw;

      // 1. Check shared WithNanaData CITY_ATLAS exact/fuzzy province first
      try {
        const hit = window.WithNanaData?.lookupCityCoords?.(raw);
        if (hit?.province) {
          for (const [key, cfg] of Object.entries(PROVINCE_VISTAS)) {
            if (hit.province.includes(cfg.short) || cfg.province === hit.province) return key;
          }
        }
      } catch {}

      // 2. Match against comprehensive 34-province + 260-city alias table
      // Single-char abbreviations (e.g. 鲁/晋/沪/新/台) only match exact 1-char strings, never substrings of county names like 平鲁区!
      // Prefer longest exact/substring token match so "海南州" beats "海南" and "朝阳区" vs "朝阳市"/"辽宁朝阳" never collide.
      const norm = raw.replace(/(特别行政区|自治区|市|省|县|区)$/u, "");
      let bestKey = "";
      let bestScore = 0;
      for (const [key, tokens] of PROVINCE_MATCH_RULES) {
        for (const tk of tokens) {
          let score = 0;
          if (raw === tk) score = 1000 + tk.length;
          else if (norm === tk) score = 500 + tk.length;
          else if (tk.length >= 2 && raw.includes(tk)) score = 100 + tk.length;
          if (score > bestScore) {
            bestScore = score;
            bestKey = key;
          }
        }
      }
      if (bestKey) return bestKey;
    }

    // 3. Nearest-province GPS coordinate fallback (guarantees even rural counties/townships map accurately!)
    const byCoord = resolveProvinceByCoords(lat, lon);
    if (byCoord) return byCoord;

    return fallbackKey;
  }

  class TwinCityVistaPainter {
    constructor(onArtReady = null) {
      this.onArtReady = typeof onArtReady === "function" ? onArtReady : null;
      const rand = seeded(20261208);
      this.stars = Array.from({ length: 34 }, () => ({
        x: rand(),
        y: 0.04 + rand() * 0.46,
        r: 0.55 + rand() * 1.15,
        phase: rand() * Math.PI * 2,
        speed: 0.0012 + rand() * 0.0022
      }));
      this.clouds = Array.from({ length: 6 }, (_, i) => ({
        x: (i / 6) * 1.3 - 0.15,
        y: 0.16 + (i % 3) * 0.11 + rand() * 0.05,
        w: 0.24 + rand() * 0.22,
        h: 0.07 + rand() * 0.045,
        speed: 0.000008 + rand() * 0.000012,
        seed: i * 13 + 5
      }));
      this.cityLights = Array.from({ length: 40 }, () => ({
        x: 0.06 + rand() * 0.88,
        y: 0.68 + rand() * 0.22,
        w: 1.2 + rand() * 1.8,
        h: 1.2 + rand() * 1.8,
        warm: rand() > 0.22,
        phase: rand() * Math.PI * 2
      }));
      this.precipSeeds = Array.from({ length: 120 }, (_, i) => ({
        x: rand(),
        y: rand(),
        speed: 0.55 + rand() * 0.9,
        depth: i % 3,
        r: 1.0 + rand() * 1.8,
        phase: rand() * Math.PI * 2
      }));
      this.fogBands = [
        { y: 0.78, h: 0.24, speed: 0.00018, phase: 0.7, alpha: 0.28, tier: 1 },
        { y: 0.62, h: 0.22, speed: -0.00015, phase: 2.3, alpha: 0.26, tier: 1 },
        { y: 0.44, h: 0.22, speed: 0.00014, phase: 4.1, alpha: 0.28, tier: 2 },
        { y: 0.26, h: 0.24, speed: -0.00011, phase: 1.4, alpha: 0.30, tier: 3 }
      ];
      this.glassBeads = Array.from({ length: 22 }, () => ({
        x: 0.08 + rand() * 0.84,
        y: 0.08 + rand() * 0.80,
        r: 1.2 + rand() * 1.9,
        speed: 0.014 + rand() * 0.026,
        phase: rand() * Math.PI * 2
      }));

      // Two curated matched twin-city suites: "far" (Bund <-> Twin Pagodas) & "near" (Wukang Mansion <-> Shanxi Lantern Pavilion)
      this.suiteArt = {
        far: { day: null, dusk: null, night: null },
        near: { day: null, dusk: null, night: null }
      };
      this.suiteLoading = {
        far: { day: false, dusk: false, night: false },
        near: { day: false, dusk: false, night: false }
      };
      this.suiteFailed = {
        far: { day: 0, dusk: 0, night: 0 },
        near: { day: 0, dusk: 0, night: 0 }
      };
      // Offscreen scratch canvas for silky feathered cross-window transitions (allocated lazily once)
      this.blendCanvas = null;

      // Bounded LRU cache for all 32 travel province WebP plates
      this.plateCache = new Map(); // id -> { img, loaded, failedAt, lastUsed }
      this.plateVersionTick = 0;

      // Locked session depth tier ("far" | "near") — alternates smoothly on each visit so BOTH windows ALWAYS match scale!
      this.sessionVistaTier = this._initSessionTier();
      this.paneLandmarkMap = { him: null, her: null };
      this.panePreviewOverride = { him: null, her: null };
      this.lastDrawSig = "";

      if (typeof window !== "undefined") {
        window.addEventListener("online", () => {
          this._clearFailedImages();
        });
      }
    }

    _clearFailedImages() {
      let cleared = false;
      ["far", "near"].forEach((sKey) => {
        ["day", "dusk", "night"].forEach((pKey) => {
          if (this.suiteFailed[sKey][pKey]) {
            this.suiteFailed[sKey][pKey] = 0;
            cleared = true;
          }
        });
      });
      for (const [k, v] of this.plateCache.entries()) {
        if (v && v.failedAt && !v.loaded) {
          this.plateCache.delete(k);
          cleared = true;
        }
      }
      if (cleared) {
        this.plateVersionTick += 1;
        this.lastDrawSig = "";
        this.onArtReady?.();
      }
    }

    _initSessionTier() {
      // Close-up building tier ("near") hidden by owner preference; always lock to open panoramic distant view ("far").
      try {
        localStorage.setItem(VISTA_TIER_STORAGE_KEY, "far");
      } catch {}
      return "far";
    }

    getSuiteTier() {
      return this.sessionVistaTier;
    }

    setSuiteTier() {
      this.sessionVistaTier = "far";
      this.paneLandmarkMap = { him: null, her: null };
      this.lastDrawSig = "";
      this.plateVersionTick += 1;
      try { localStorage.setItem(VISTA_TIER_STORAGE_KEY, "far"); } catch {}
      this.onArtReady?.();
    }

    static getProvinceCatalog() {
      return Object.entries(PROVINCE_VISTAS).map(([key, cfg]) => ({
        key,
        province: cfg.province,
        short: cfg.short,
        region: cfg.region,
        landmarks: cfg.landmarks.map((l) => ({
          id: l.id,
          name: l.name,
          isSuite: l.type === "suite",
          suite: l.suite || "",
          src: l.src || (l.suite === "near" ? `art/vista-near-day.webp?v=${VISTA_BOUNDS.NEAR_VERSION}` : `art/vista-day.webp?v=${VISTA_BOUNDS.CLASSIC_VERSION}`)
        }))
      }));
    }

    static resolveProvinceKey(cityName, fallbackKey = "shanghai", lat = null, lon = null) {
      return resolveProvinceKey(cityName, fallbackKey, lat, lon);
    }

    getCacheSig() {
      const f = this.suiteArt.far;
      const n = this.suiteArt.near;
      const suiteSig = `${this.sessionVistaTier}:${Boolean(f.day)}${Boolean(f.dusk)}${Boolean(f.night)}:${Boolean(n.day)}${Boolean(n.dusk)}${Boolean(n.night)}`;
      const hLm = this.paneLandmarkMap.him?.landmarkId || "";
      const rLm = this.paneLandmarkMap.her?.landmarkId || "";
      return `${suiteSig}|${this.plateVersionTick}|${hLm}|${rLm}`;
    }

    resolveLandmarkForPane(paneId = "him", cityName = "", cityKind = "", lat = null, lon = null) {
      const slot = paneId === "her" ? "her" : "him";
      const fallbackKey = cityKind === "taiyuan" || slot === "her" ? "shanxi" : "shanghai";
      const provinceKey = resolveProvinceKey(cityName, fallbackKey, lat, lon);
      const cfg = PROVINCE_VISTAS[provinceKey] || PROVINCE_VISTAS[fallbackKey];
      const citySig = `${provinceKey}|${this.sessionVistaTier}|${String(cityName || "").trim()}`;
      const existing = this.paneLandmarkMap[slot];

      if (existing && existing.citySig === citySig) {
        const found = cfg.landmarks.find((x) => x.id === existing.landmarkId);
        if (found) {
          return { provinceKey, provinceShort: cfg.short, landmark: found, isMulti: cfg.landmarks.length > 1 };
        }
      }

      // Strictly lock both panes to the SAME depth tier ("far" or "near") when matched suite landmarks exist!
      let picked = cfg.landmarks.find((lm) => lm.type === "suite" && lm.suite === this.sessionVistaTier) || cfg.landmarks[0];
      this.paneLandmarkMap[slot] = { citySig, provinceKey, landmarkId: picked.id };
      return { provinceKey, provinceShort: cfg.short, landmark: picked, isMulti: cfg.landmarks.length > 1 };
    }

    _ensureSuiteArt(suite = "far", phase = "day") {
      const sKey = "far";
      const targetKey = phase === "night" ? "night" : phase === "dusk" ? "dusk" : "day";
      const failedAt = Number(this.suiteFailed[sKey][targetKey]) || 0;
      if (this.suiteArt[sKey][targetKey] || this.suiteLoading[sKey][targetKey] || (failedAt && Date.now() - failedAt < 30_000)) {
        return targetKey;
      }
      this.suiteFailed[sKey][targetKey] = 0;
      this.suiteLoading[sKey][targetKey] = true;
      try {
        const img = new Image();
        img.decoding = "async";
        img.fetchPriority = "high";
        const src = `art/vista-${targetKey}.webp?v=${VISTA_BOUNDS.CLASSIC_VERSION}`;
        const commit = () => {
          this.suiteLoading[sKey][targetKey] = false;
          this.suiteFailed[sKey][targetKey] = 0;
          this.suiteArt[sKey][targetKey] = img;
          this.plateVersionTick += 1;
          this.lastDrawSig = "";
          this.onArtReady?.();
        };
        img.onload = () => {
          if (typeof img.decode === "function") img.decode().then(commit, commit);
          else commit();
        };
        img.onerror = () => {
          this.suiteLoading[sKey][targetKey] = false;
          this.suiteFailed[sKey][targetKey] = Date.now();
        };
        img.src = src;
      } catch {
        this.suiteLoading[sKey][targetKey] = false;
      }
      return targetKey;
    }

    _getBlendScratch(w, h) {
      if (!this.blendCanvas) {
        this.blendCanvas = document.createElement("canvas");
      }
      if (this.blendCanvas.width !== w || this.blendCanvas.height !== h) {
        this.blendCanvas.width = w;
        this.blendCanvas.height = h;
      }
      return this.blendCanvas;
    }

    // Draws a continuous 16:9 paired diptych undistorted across BOTH arched windows with seamless sky crown extension!
    _drawContinuousSuite(ctx, img, { x, y, w, h, suite = "far", phase = "day", panX = 0 }) {
      if (!img || !img.naturalWidth) return false;
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const cropFrac = suite === "near" ? 0.88 : 0.86;
      const sw = iw * cropFrac;
      const maxPan = iw * 0.016;
      const sx = clamp((iw - sw) * 0.5 + panX * maxPan, 0, iw - sw);

      // Keep 1:1 photographic aspect ratio (zero skinny vertical stretching!)
      const drawH = Math.min(h * 0.92, w * (ih / sw));
      const topGap = Math.max(0, h - drawH);
      const drawY = y + topGap * (suite === "near" ? 0.72 : 0.68);
      const drawBot = drawY + drawH;

      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();

      // 1. Seamless upper-arch sky extension: sample exact top 6% sky band of the diptych so hue & clouds match 100%!
      if (drawY > y) {
        ctx.drawImage(img, sx, 0, sw, Math.max(8, ih * 0.06), x, y, w, drawY - y + 3);
      }
      // 2. Seamless lower-edge continuation (sits cleanly behind sofa backrest)
      if (drawBot < y + h) {
        const botSliceH = Math.max(8, ih * 0.05);
        ctx.drawImage(img, sx, ih - botSliceH, sw, botSliceH, x, drawBot - 2, w, y + h - drawBot + 3);
      }
      // 3. Main undistorted panoramic diptych spanning left arch -> center transition -> right arch seamlessly!
      ctx.drawImage(img, sx, 0, sw, ih, x, drawY, w, drawH);

      if (phase === "dawn") {
        const dg = ctx.createLinearGradient(x, y, x, y + h);
        dg.addColorStop(0, "rgba(110, 134, 186, 0.18)");
        dg.addColorStop(0.58, "rgba(246, 178, 158, 0.24)");
        dg.addColorStop(1, "rgba(255, 232, 198, 0.26)");
        ctx.fillStyle = dg;
        ctx.fillRect(x, y, w, h);
      }
      ctx.restore();
      return true;
    }

    _ensureLandmarkPlate(landmark) {
      if (!landmark || !landmark.src) return null;
      const hit = this.plateCache.get(landmark.id);
      if (hit) {
        if (hit.loaded) {
          hit.lastUsed = Date.now();
          return hit.img;
        }
        if (hit.failedAt && Date.now() - hit.failedAt >= 30_000) {
          this.plateCache.delete(landmark.id);
        } else {
          hit.lastUsed = Date.now();
          return null;
        }
      }
      const entry = { img: new Image(), loaded: false, failedAt: 0, lastUsed: Date.now() };
      this.plateCache.set(landmark.id, entry);
      entry.img.decoding = "async";
      entry.img.fetchPriority = "high";
      const commit = () => {
        entry.loaded = true;
        entry.failedAt = 0;
        entry.lastUsed = Date.now();
        // Enforce bounded LRU VRAM cap
        if (this.plateCache.size > VISTA_BOUNDS.MAX_CACHED_PLATES) {
          let oldestKey = null;
          let oldestTs = Infinity;
          for (const [k, v] of this.plateCache.entries()) {
            if (k !== landmark.id && v.lastUsed < oldestTs) {
              oldestTs = v.lastUsed;
              oldestKey = k;
            }
          }
          if (oldestKey) {
            const old = this.plateCache.get(oldestKey);
            if (old?.img) old.img.src = "";
            this.plateCache.delete(oldestKey);
          }
        }
        this.plateVersionTick += 1;
        this.lastDrawSig = "";
        this.onArtReady?.();
      };
      entry.img.onload = () => {
        if (typeof entry.img.decode === "function") entry.img.decode().then(commit, commit);
        else commit();
      };
      entry.img.onerror = () => {
        entry.failedAt = Date.now();
      };
      entry.img.src = `${landmark.src}?v=${VISTA_BOUNDS.PLATE_VERSION}`;
      return null;
    }

    _drawClassicSplitCrop(ctx, img, { x, y, w, h, side, alpha = 1, panX = 0 }) {
      if (!img || !img.naturalWidth) return false;
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const srcW = iw * 0.5;
      const maxPan = iw * 0.018;
      const baseSx = side === "shanghai" ? 0 : iw * 0.5;
      const sx = clamp(baseSx + panX * maxPan, 0, iw - srcW);
      const dstAspect = w / Math.max(1, h);
      const srcAspect = srcW / Math.max(1, ih);
      let cw = srcW, ch = ih, cx = sx, cy = 0;
      if (srcAspect > dstAspect) {
        cw = ih * dstAspect;
        cx = sx + (srcW - cw) * (side === "shanghai" ? 0.52 : 0.48);
      } else {
        ch = srcW / dstAspect;
        cy = (ih - ch) * 0.46;
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, cx, cy, cw, ch, x, y, w, h);
      ctx.restore();
      return true;
    }

    _drawSinglePlateCover(ctx, img, { x, y, w, h, panX = 0, phase = "day" }) {
      if (!img || !img.naturalWidth) return false;
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const dstAspect = w / Math.max(1, h);
      const srcAspect = iw / Math.max(1, ih);
      let cw = iw, ch = ih, cx = 0, cy = 0;
      if (srcAspect > dstAspect) {
        cw = ih * dstAspect;
        const slack = Math.max(0, iw - cw);
        cx = clamp(slack * 0.5 + panX * Math.min(slack * 0.35, iw * 0.025), 0, slack);
      } else {
        ch = iw / dstAspect;
        const slack = Math.max(0, ih - ch);
        cy = slack * 0.36;
      }
      ctx.save();
      ctx.drawImage(img, cx, cy, cw, ch, x, y, w, h);

      // Hardware-accelerated Safari-safe optical time-of-day grading via native Canvas2D multiply/overlay!
      if (phase === "night") {
        ctx.globalCompositeOperation = "multiply";
        const mg = ctx.createLinearGradient(x, y, x, y + h);
        mg.addColorStop(0, "#152340");
        mg.addColorStop(0.55, "#233658");
        mg.addColorStop(1, "#182438");
        ctx.fillStyle = mg;
        ctx.fillRect(x, y, w, h);

        ctx.globalCompositeOperation = "source-over";
        const ng = ctx.createLinearGradient(x, y, x, y + h);
        ng.addColorStop(0, "rgba(8, 16, 34, 0.42)");
        ng.addColorStop(0.6, "rgba(12, 22, 42, 0.24)");
        ng.addColorStop(1, "rgba(10, 16, 28, 0.34)");
        ctx.fillStyle = ng;
        ctx.fillRect(x, y, w, h);
      } else if (phase === "dusk") {
        ctx.globalCompositeOperation = "multiply";
        const mg = ctx.createLinearGradient(x, y, x, y + h);
        mg.addColorStop(0, "#B898B4");
        mg.addColorStop(0.52, "#E8B088");
        mg.addColorStop(1, "#B89680");
        ctx.fillStyle = mg;
        ctx.fillRect(x, y, w, h);

        ctx.globalCompositeOperation = "source-over";
        const dg = ctx.createLinearGradient(x, y, x, y + h);
        dg.addColorStop(0, "rgba(48, 42, 86, 0.24)");
        dg.addColorStop(0.5, "rgba(226, 132, 92, 0.24)");
        dg.addColorStop(1, "rgba(40, 28, 36, 0.16)");
        ctx.fillStyle = dg;
        ctx.fillRect(x, y, w, h);
      } else if (phase === "dawn") {
        const rg = ctx.createLinearGradient(x, y, x, y + h);
        rg.addColorStop(0, "rgba(108, 134, 186, 0.18)");
        rg.addColorStop(0.56, "rgba(246, 182, 158, 0.22)");
        rg.addColorStop(1, "rgba(255, 234, 202, 0.18)");
        ctx.fillStyle = rg;
        ctx.fillRect(x, y, w, h);
      }
      ctx.restore();
      return true;
    }

    _drawPanePrecipitation(ctx, { x, y, w, h, wc, ts, isNight }) {
      if (!wc || (!wc.isRain && !wc.isSnow)) return;
      const t = ts * 0.001;
      const windKmh = Number.isFinite(wc.windKmh) ? wc.windKmh : 10;
      ctx.save();

      // 1. 7-Tier Rain / Drizzle / Storm Streaks + Refractive Windowpane Beads + Thunder Lightning!
      if (wc.isRain) {
        if (wc.isThunder) {
          // Authentic organic periodic distant sheet-lightning flash per pane
          const cycle = (t * 0.14 + (x > 10 ? 0.47 : 0)) % 1;
          let flash = 0;
          if (cycle > 0.91 && cycle < 0.935) flash = Math.sin(((cycle - 0.91) / 0.025) * Math.PI);
          else if (cycle > 0.945 && cycle < 0.962) flash = 0.65 * Math.sin(((cycle - 0.945) / 0.017) * Math.PI);
          if (flash > 0.04) {
            const lg = ctx.createRadialGradient(x + w * 0.56, y + h * 0.20, 4, x + w * 0.52, y + h * 0.26, w * 0.9);
            lg.addColorStop(0, `rgba(224, 238, 255, ${(flash * 0.48).toFixed(2)})`);
            lg.addColorStop(0.55, `rgba(176, 200, 238, ${(flash * 0.18).toFixed(2)})`);
            lg.addColorStop(1, "rgba(176, 200, 238, 0)");
            ctx.fillStyle = lg;
            ctx.fillRect(x, y, w, h * 0.72);
          }
        }

        const count = wc.isDrizzleLight
          ? 22
          : wc.isDrizzleMod
            ? 34
            : wc.isLightRain
              ? 48
              : wc.isDownpour
                ? 116
                : wc.isHeavyRain
                  ? 96
                  : 68;
        const speedMul = wc.isDrizzleLight ? 0.42 : wc.isDrizzleMod ? 0.64 : wc.isLightRain ? 0.84 : wc.isHeavyRain ? 1.32 : 1.0;
        const lenMul = wc.isDrizzleLight ? 0.34 : wc.isDrizzleMod ? 0.58 : wc.isLightRain ? 0.80 : wc.isHeavyRain ? 1.28 : 1.0;
        const lwMul = wc.isDrizzleLight ? 0.52 : wc.isDrizzleMod ? 0.70 : wc.isLightRain ? 0.88 : wc.isHeavyRain ? 1.20 : 1.0;
        const alphaMul = wc.isDrizzleLight ? 0.56 : wc.isDrizzleMod ? 0.72 : wc.isLightRain ? 0.88 : wc.isHeavyRain ? 1.15 : 1.0;
        const slant = clamp((wc.isDrizzleLight ? 0.08 : 0.16) + windKmh * 0.0058, 0.08, 0.46);

        ctx.lineCap = "round";
        for (let i = 0; i < Math.min(count, this.precipSeeds.length); i++) {
          const p = this.precipSeeds[i];
          const fall = (p.y + t * (0.95 + p.speed * 0.65) * speedMul) % 1.16 - 0.08;
          const drift = ((p.x - t * slant * 0.75 * p.speed * speedMul + 20) % 1);
          const px = x + drift * w + (wc.isDrizzleLight ? Math.sin(t * 2.4 + p.phase) * 2.2 : 0);
          const py = y + fall * h;
          const len = (0.042 + p.depth * 0.017) * h * lenMul;
          const dx = -len * slant;
          const alpha = Math.min(0.86, (isNight ? 0.42 : 0.54) * (0.55 + p.depth * 0.22) * alphaMul);
          const grad = ctx.createLinearGradient(px, py, px + dx, py + len);
          grad.addColorStop(0, "rgba(218, 236, 252, 0)");
          grad.addColorStop(1, `rgba(226, 242, 255, ${alpha.toFixed(2)})`);
          ctx.strokeStyle = grad;
          ctx.lineWidth = Math.max(0.55, (p.depth === 2 ? 1.35 : 0.92) * lwMul);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + dx, py + len);
          ctx.stroke();
        }

        // Clinging refractive water droplets on the pane for 小雨 / 中雨 / 大雨 / 暴雨 (subtle mist beads only for 毛毛雨!)
        const beadCount = wc.isDrizzleLight ? 4 : wc.isDrizzleMod ? 7 : wc.isLightRain ? 10 : wc.isHeavyRain ? 20 : 14;
        const beadScale = wc.isDrizzleLight ? 0.55 : wc.isDrizzleMod ? 0.72 : wc.isHeavyRain ? 1.15 : 0.92;
        for (let i = 0; i < Math.min(beadCount, this.glassBeads.length); i++) {
          const b = this.glassBeads[i];
          const slide = wc.isDrizzleLight ? 0 : ((t * b.speed * (wc.isHeavyRain ? 1.45 : 0.65) + b.phase) % 1);
          const bx = x + b.x * w + Math.sin(slide * 14 + b.phase) * 1.4;
          const by = y + ((b.y + slide) % 0.92 + 0.04) * h;
          const br = b.r * beadScale * (w / 260);
          ctx.fillStyle = isNight ? "rgba(202, 224, 248, 0.36)" : "rgba(255, 255, 255, 0.44)";
          ctx.beginPath();
          ctx.ellipse(bx, by, Math.max(0.8, br * 0.85), Math.max(1.0, br * 1.25), 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2. 5-Tier Snowfall & Sleet Flakes (零星小雪 14 -> 小雪 30 -> 中雪 56 -> 大雪 92 -> 暴雪 118!)
      if (wc.isSnow || wc.isSleet) {
        const count = wc.isSleet
          ? 24
          : wc.isSnowFlurry
            ? 14
            : wc.isLightSnow
              ? 30
              : wc.isBlizzard
                ? 118
                : wc.isHeavySnow
                  ? 92
                  : 56;
        const sizeMul = wc.isSnowFlurry ? 0.68 : wc.isLightSnow ? 0.84 : wc.isBlizzard ? 1.22 : wc.isHeavySnow ? 1.12 : 1.0;
        const fallMul = wc.isSleet ? 1.65 : wc.isSnowFlurry ? 0.72 : wc.isLightSnow ? 0.86 : wc.isBlizzard ? 1.55 : wc.isHeavySnow ? 1.24 : 1.0;
        const windDrift = windKmh * (wc.isBlizzard ? 0.0085 : wc.isHeavySnow ? 0.0045 : 0.0022);
        for (let i = 0; i < Math.min(count, this.precipSeeds.length); i++) {
          const p = this.precipSeeds[i];
          const speedMul = (p.depth === 0 ? 0.14 : p.depth === 1 ? 0.22 : 0.30) * fallMul;
          const fall = (p.y + t * speedMul * p.speed) % 1.12 - 0.06;
          const sway = Math.sin(t * (0.85 + p.depth * 0.25) + p.phase) * (0.032 + p.depth * 0.015) * (wc.isBlizzard ? 1.35 : 1);
          const px = x + ((p.x - t * windDrift + sway + 40) % 1) * w;
          const py = y + fall * h;
          const radius = (p.depth === 0 ? 1.05 : p.depth === 1 ? 1.85 : 2.75) * (w / 240) * sizeMul;
          const alpha = (isNight ? 0.72 : 0.86) * (0.55 + p.depth * 0.18) * (wc.isSleet ? 0.72 : 1);
          if (p.depth === 2) {
            const rg = ctx.createRadialGradient(px, py, 0, px, py, radius * 1.45);
            rg.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(2)})`);
            rg.addColorStop(0.6, `rgba(235, 245, 255, ${(alpha * 0.42).toFixed(2)})`);
            rg.addColorStop(1, "rgba(235, 245, 255, 0)");
            ctx.fillStyle = rg;
            ctx.beginPath();
            ctx.arc(px, py, radius * 1.45, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = `rgba(246, 251, 255, ${alpha.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(px, py, Math.max(0.8, radius), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }

    _drawPaneAtmosphereOverlays(ctx, { x, y, w, h, wc, solar, lm, ts, curtainsOpen }) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();

      if (wc.isRain) {
        const rainDim = wc.isDrizzleLight ? 0.28 : wc.isDrizzleMod ? 0.48 : wc.isLightRain ? 0.68 : wc.isHeavyRain ? 1.24 : 0.94;
        const rg = ctx.createLinearGradient(x, y, x, y + h);
        rg.addColorStop(0, solar.isNight ? `rgba(14, 22, 36, ${Math.min(0.62, 0.36 * rainDim).toFixed(2)})` : `rgba(84, 106, 128, ${Math.min(0.58, 0.36 * rainDim).toFixed(2)})`);
        rg.addColorStop(1, solar.isNight ? `rgba(22, 34, 52, ${Math.min(0.48, 0.26 * rainDim).toFixed(2)})` : `rgba(148, 166, 184, ${Math.min(0.44, 0.28 * rainDim).toFixed(2)})`);
        ctx.fillStyle = rg;
        ctx.fillRect(x, y, w, h);
        if (wc.isDrizzleLight || wc.isDrizzleMod) {
          const dm = ctx.createLinearGradient(x, y + h * 0.45, x, y + h);
          dm.addColorStop(0, "rgba(226, 236, 244, 0)");
          dm.addColorStop(1, solar.isNight ? "rgba(156, 178, 206, 0.14)" : `rgba(232, 240, 246, ${wc.isDrizzleLight ? 0.18 : 0.14})`);
          ctx.fillStyle = dm;
          ctx.fillRect(x, y + h * 0.45, w, h * 0.55);
        }
      } else if (wc.isSnow) {
        const snowVeil = wc.isSnowFlurry ? 0.22 : wc.isLightSnow ? 0.48 : wc.isBlizzard ? 1.28 : wc.isHeavySnow ? 1.05 : 0.74;
        const sg = ctx.createLinearGradient(x, y, x, y + h);
        sg.addColorStop(0, solar.isNight ? `rgba(32, 48, 76, ${Math.min(0.42, 0.24 * snowVeil).toFixed(2)})` : `rgba(218, 232, 244, ${Math.min(0.56, 0.34 * snowVeil).toFixed(2)})`);
        sg.addColorStop(1, solar.isNight ? `rgba(74, 96, 126, ${Math.min(0.44, 0.26 * snowVeil).toFixed(2)})` : `rgba(242, 248, 255, ${Math.min(0.60, 0.38 * snowVeil).toFixed(2)})`);
        ctx.fillStyle = sg;
        ctx.fillRect(x, y, w, h);
        // Subtle corner frost kiss for 中雪 / 大雪 / 暴雪
        if (!wc.isSnowFlurry && !wc.isLightSnow) {
          const fRgb = solar.isNight ? "186, 210, 240" : "244, 250, 255";
          const fA = wc.isBlizzard ? 0.44 : wc.isHeavySnow ? 0.34 : 0.20;
          const fg = ctx.createRadialGradient(x + w * 0.5, y + h, w * 0.18, x + w * 0.5, y + h, w * 0.78);
          fg.addColorStop(0, `rgba(${fRgb}, ${fA.toFixed(2)})`);
          fg.addColorStop(1, `rgba(${fRgb}, 0)`);
          ctx.fillStyle = fg;
          ctx.fillRect(x, y + h * 0.62, w, h * 0.38);
        }
      } else if (wc.isFog) {
        // 4-Tier Fog & Mist Overlays: 淡雾 (soft translucent horizon haze) -> 薄雾 (rolling mist) -> 浓雾 (thick milky whiteout) -> 冻雾 (icy mist + frost)
        const fRgb = wc.isRimeFog
          ? (solar.isNight ? "148, 174, 208" : "224, 238, 248")
          : (solar.isNight ? "112, 134, 162" : "232, 239, 244");
        const topA = wc.isFogDense ? (solar.isNight ? 0.38 : 0.58) : wc.isFogLight ? (solar.isNight ? 0.04 : 0.06) : (solar.isNight ? 0.14 : 0.22);
        const midA = wc.isFogDense ? (solar.isNight ? 0.54 : 0.72) : wc.isFogLight ? (solar.isNight ? 0.10 : 0.15) : (solar.isNight ? 0.26 : 0.38);
        const botA = wc.isFogDense ? (solar.isNight ? 0.62 : 0.80) : wc.isFogLight ? (solar.isNight ? 0.18 : 0.26) : (solar.isNight ? 0.36 : 0.50);
        const fg = ctx.createLinearGradient(x, y, x, y + h);
        fg.addColorStop(0, `rgba(${fRgb}, ${topA.toFixed(2)})`);
        fg.addColorStop(0.54, `rgba(${fRgb}, ${midA.toFixed(2)})`);
        fg.addColorStop(1, `rgba(${fRgb}, ${botA.toFixed(2)})`);
        ctx.fillStyle = fg;
        ctx.fillRect(x, y, w, h);

        const maxTier = wc.isFogLight ? 1 : wc.isFogDense ? 3 : 2;
        const bandGain = wc.isFogLight ? 0.45 : wc.isFogDense ? 1.35 : 0.85;
        for (const fb of this.fogBands) {
          if (fb.tier > maxTier) continue;
          const drift = Math.sin(ts * fb.speed + fb.phase) * w * 0.22;
          const by = y + fb.y * h;
          const bh = fb.h * h;
          const ba = Math.min(0.55, fb.alpha * bandGain * (solar.isNight ? 0.7 : 1.0));
          const bg = ctx.createRadialGradient(x + w * 0.5 + drift, by, w * 0.06, x + w * 0.5 + drift, by, w * 0.72);
          bg.addColorStop(0, `rgba(${fRgb}, ${ba.toFixed(2)})`);
          bg.addColorStop(0.6, `rgba(${fRgb}, ${(ba * 0.48).toFixed(2)})`);
          bg.addColorStop(1, `rgba(${fRgb}, 0)`);
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.ellipse(x + w * 0.5 + drift, by, w * 0.78, bh * 0.58, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (wc.isOvercast && !solar.isNight) {
        ctx.fillStyle = "rgba(164, 184, 202, 0.24)";
        ctx.fillRect(x, y, w, h);
      } else if (wc.isCloudy && !solar.isNight) {
        ctx.fillStyle = "rgba(178, 198, 216, 0.12)";
        ctx.fillRect(x, y, w, h);
      }

      if (solar.isNight && !wc.isRain && !wc.isSnow) {
        const starN = Math.min(VISTA_BOUNDS.NIGHT_STAR_COUNT, this.stars.length);
        for (let i = 0; i < starN; i++) {
          const st = this.stars[i];
          const tw = 0.28 + 0.72 * Math.sin(ts * st.speed * 1.4 + st.phase);
          ctx.fillStyle = `rgba(255, 250, 232, ${(tw * 0.72).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(x + st.x * w, y + st.y * h * 0.72, st.r * 0.88, 0, Math.PI * 2);
          ctx.fill();
        }
        if (lm?.type !== "suite") {
          for (let i = 0; i < 18; i++) {
            const l = this.cityLights[i];
            const flick = 0.55 + 0.45 * Math.sin(ts * 0.002 + l.phase);
            ctx.fillStyle = l.warm
              ? `rgba(255, 214, 138, ${(flick * 0.48).toFixed(2)})`
              : `rgba(220, 236, 255, ${(flick * 0.32).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(x + l.x * w, y + l.y * h, l.w * 0.75, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      this._drawPanePrecipitation(ctx, { x, y, w, h, wc, ts, isNight: solar.isNight });

      if (curtainsOpen) {
        const sheen = ctx.createLinearGradient(x, y, x + w * 0.72, y + h * 0.65);
        sheen.addColorStop(0, "rgba(255, 255, 255, 0.10)");
        sheen.addColorStop(0.32, "rgba(255, 255, 255, 0.02)");
        sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = sheen;
        ctx.fillRect(x, y, w, h);
      }
      ctx.restore();
    }

    _drawCenterAtmosphericBridge(ctx, w, h, leftSolar, rightSolar) {
      // Soft atmospheric mist/light transition behind the center window mullion so both panes harmonize organically
      const isBothNight = leftSolar.isNight && rightSolar.isNight;
      const isAnyDusk = leftSolar.phase === "dusk" || rightSolar.phase === "dusk";
      const midCol = isBothNight
        ? "rgba(18, 28, 48, 0.24)"
        : isAnyDusk
          ? "rgba(244, 198, 162, 0.16)"
          : "rgba(246, 244, 238, 0.16)";
      const bridge = ctx.createLinearGradient(w * 0.40, 0, w * 0.60, 0);
      bridge.addColorStop(0, "rgba(0, 0, 0, 0)");
      bridge.addColorStop(0.5, midCol);
      bridge.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.save();
      ctx.fillStyle = bridge;
      ctx.fillRect(w * 0.40, 0, w * 0.20, h);
      ctx.restore();
    }

    drawTwinPanes(ctx, { w, h, left, right, ts, curtainsOpen }) {
      const leftRes = this.resolveLandmarkForPane(left.paneId || "him", left.cityName, left.cityKind, left.lat, left.lon);
      const rightRes = this.resolveLandmarkForPane(right.paneId || "her", right.cityName, right.cityKind, right.lat, right.lon);
      const leftLm = leftRes.landmark;
      const rightLm = rightRes.landmark;
      const leftSolar = resolveSolarContext(left.weather);
      const rightSolar = resolveSolarContext(right.weather);
      const leftWc = classifyWeather(left.weather);
      const rightWc = classifyWeather(right.weather);
      const panX = Math.sin(ts * 0.00018) * 0.42;

      // Case 1: Matched Twin-City Suite (Shanghai <-> Shanxi, both "far" OR both "near") -> ONE CONTINUOUS SEAMLESS DIAPTYCH!
      if (
        leftLm?.type === "suite" &&
        rightLm?.type === "suite" &&
        leftLm.suite === rightLm.suite &&
        leftLm.side === "shanghai" &&
        rightLm.side === "taiyuan"
      ) {
        const suite = leftLm.suite;
        const lKey = this._ensureSuiteArt(suite, leftSolar.phase);
        const rKey = this._ensureSuiteArt(suite, rightSolar.phase);
        const lImg = this.suiteArt[suite][lKey] || this.suiteArt[suite].day || this.suiteArt[suite].dusk || this.suiteArt[suite].night;
        const rImg = this.suiteArt[suite][rKey] || this.suiteArt[suite].day || this.suiteArt[suite].dusk || this.suiteArt[suite].night;

        if (lImg && rImg) {
          if (lKey === rKey && leftSolar.phase === rightSolar.phase) {
            this._drawContinuousSuite(ctx, lImg, { x: 0, y: 0, w, h, suite, phase: leftSolar.phase, panX });
          } else {
            // Different real-time solar phases between Shanghai & Taiyuan (e.g., dusk vs night):
            // Draw left's full continuous panorama, then feather right's continuous panorama smoothly across 36%..64%!
            this._drawContinuousSuite(ctx, lImg, { x: 0, y: 0, w, h, suite, phase: leftSolar.phase, panX });
            const scratch = this._getBlendScratch(w, h);
            const sctx = scratch.getContext("2d");
            sctx.clearRect(0, 0, w, h);
            this._drawContinuousSuite(sctx, rImg, { x: 0, y: 0, w, h, suite, phase: rightSolar.phase, panX });
            sctx.save();
            sctx.globalCompositeOperation = "destination-in";
            const mask = sctx.createLinearGradient(w * 0.36, 0, w * 0.64, 0);
            mask.addColorStop(0, "rgba(0,0,0,0)");
            mask.addColorStop(1, "rgba(0,0,0,1)");
            sctx.fillStyle = mask;
            sctx.fillRect(0, 0, w, h);
            sctx.restore();
            ctx.drawImage(scratch, 0, 0);
          }

          const half = Math.floor(w / 2);
          this._drawPaneAtmosphereOverlays(ctx, { x: 0, y: 0, w: half, h, wc: leftWc, solar: leftSolar, lm: leftLm, ts, curtainsOpen });
          this._drawPaneAtmosphereOverlays(ctx, { x: half, y: 0, w: w - half, h, wc: rightWc, solar: rightSolar, lm: rightLm, ts, curtainsOpen });
          this._drawCenterAtmosphericBridge(ctx, w, h, leftSolar, rightSolar);
          return;
        }
      }

      // Case 2: Cross-Province Travel Pair (e.g., Beijing / Sichuan / Tibet) -> Smooth 18% Feathered Center Blend!
      const bleed = Math.round(w * 0.09);
      const half = Math.floor(w / 2);
      // Draw left pane slightly past center (0 .. half + bleed)
      this.drawPane(ctx, { ...left, x: 0, y: 0, w: half + bleed, h, ts, curtainsOpen });
      // Draw right pane onto scratch canvas (half - bleed .. w) and soft-feather its left edge across [half - bleed .. half + bleed]
      const scratch = this._getBlendScratch(w, h);
      const sctx = scratch.getContext("2d");
      sctx.clearRect(0, 0, w, h);
      this.drawPane(sctx, { ...right, x: half - bleed, y: 0, w: w - (half - bleed), h, ts, curtainsOpen });
      sctx.save();
      sctx.globalCompositeOperation = "destination-in";
      const mask = sctx.createLinearGradient(half - bleed, 0, half + bleed, 0);
      mask.addColorStop(0, "rgba(0,0,0,0)");
      mask.addColorStop(1, "rgba(0,0,0,1)");
      sctx.fillStyle = mask;
      sctx.fillRect(0, 0, w, h);
      sctx.restore();
      ctx.drawImage(scratch, 0, 0);
      this._drawCenterAtmosphericBridge(ctx, w, h, leftSolar, rightSolar);
    }

    drawPane(ctx, { x, y, w, h, cityKind, cityName = "", lat = null, lon = null, paneId = "him", weather, ts, curtainsOpen }) {
      const wc = classifyWeather(weather);
      const solar = resolveSolarContext(weather);
      const stops = getSkyStops(solar.phase, wc);

      const resolved = this.resolveLandmarkForPane(paneId, cityName, cityKind, lat, lon);
      const lm = resolved.landmark;
      const panX = Math.sin(ts * 0.00018) * 0.42;

      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();

      let painted = false;
      if (lm?.type === "suite") {
        const suite = lm.suite || "far";
        const activeKey = this._ensureSuiteArt(suite, solar.phase);
        const activeImg = this.suiteArt[suite][activeKey] || this.suiteArt[suite].day || this.suiteArt[suite].dusk || this.suiteArt[suite].night;
        if (activeImg) {
          painted = this._drawClassicSplitCrop(ctx, activeImg, { x, y, w, h, side: lm.side || "shanghai", alpha: 1, panX });
          if (solar.phase === "dawn") {
            const dg = ctx.createLinearGradient(x, y, x, y + h);
            dg.addColorStop(0, "rgba(110, 134, 186, 0.20)");
            dg.addColorStop(0.6, "rgba(246, 178, 158, 0.26)");
            dg.addColorStop(1, "rgba(255, 232, 198, 0.30)");
            ctx.fillStyle = dg;
            ctx.fillRect(x, y, w, h);
          }
        }
      } else if (lm?.src) {
        const plateImg = this._ensureLandmarkPlate(lm);
        if (plateImg) {
          painted = this._drawSinglePlateCover(ctx, plateImg, { x, y, w, h, panX, phase: solar.phase });
        }
      }

      if (painted) {
        this._drawPaneAtmosphereOverlays(ctx, { x, y, w, h, wc, solar, lm, ts, curtainsOpen });
        ctx.restore();
        return { solar, wc, resolved };
      }

      // Instant 0ms Painterly Sky Fallback while WebP plate decodes off-thread
      const skyGrad = ctx.createLinearGradient(x, y, x, y + h);
      skyGrad.addColorStop(0, stops[0]);
      skyGrad.addColorStop(0.42, stops[1]);
      skyGrad.addColorStop(0.76, stops[2]);
      skyGrad.addColorStop(1, stops[3]);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(x, y, w, h);

      const cloudCount = Math.min(this.clouds.length, wc.isCloudy || wc.isRain || wc.isSnow ? 5 : 3);
      for (let i = 0; i < cloudCount; i++) {
        const c = this.clouds[i];
        const driftX = ((c.x + ts * c.speed) % 1.45) - 0.22;
        this.drawPainterlyCloud(ctx, x + driftX * w, y + c.y * h, c.w * w, c.h * h, solar.phase, wc);
      }

      this._drawPanePrecipitation(ctx, { x, y, w, h, wc, ts, isNight: solar.isNight });
      ctx.restore();
      return { solar, wc, resolved };
    }

    drawPainterlyCloud(ctx, cx, cy, cw, ch, phase, wc) {
      let topCol = "rgba(255, 255, 255, 0.86)";
      let botCol = "rgba(196, 216, 236, 0.58)";
      if (phase === "night") {
        topCol = "rgba(130, 152, 188, 0.22)";
        botCol = "rgba(32, 46, 72, 0.24)";
      } else if (phase === "dusk") {
        topCol = "rgba(255, 216, 178, 0.78)";
        botCol = "rgba(162, 108, 128, 0.52)";
      } else if (phase === "dawn") {
        topCol = "rgba(255, 240, 224, 0.82)";
        botCol = "rgba(186, 158, 172, 0.45)";
      } else if (wc.isRain) {
        topCol = "rgba(205, 216, 228, 0.68)";
        botCol = "rgba(128, 144, 162, 0.56)";
      }
      const cg = ctx.createLinearGradient(cx, cy - ch, cx, cy + ch * 0.7);
      cg.addColorStop(0, topCol);
      cg.addColorStop(1, botCol);
      ctx.fillStyle = cg;
      const lobes = [
        { ox: -0.32, oy: 0.14, rx: 0.3, ry: 0.56 },
        { ox: -0.1, oy: -0.14, rx: 0.36, ry: 0.78 },
        { ox: 0.16, oy: -0.05, rx: 0.32, ry: 0.68 },
        { ox: 0.36, oy: 0.16, rx: 0.24, ry: 0.48 }
      ];
      ctx.beginPath();
      for (const l of lobes) {
        ctx.moveTo(cx + l.ox * cw + l.rx * cw, cy + l.oy * ch);
        ctx.ellipse(cx + l.ox * cw, cy + l.oy * ch, l.rx * cw, l.ry * ch, 0, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }

  window.WithNanaResolveSolar = resolveSolarContext;
  window.WithNanaVistaPainter = TwinCityVistaPainter;
})();
