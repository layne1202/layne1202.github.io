/**
 * 千里暖居 · 栖光 — Shared Geographic Atlas (104 Cities + 34 Provinces + WGS84/GCJ02),
 * Blind Q&A Prompt Bank (36 Questions), JPEG EXIF + Adaptive WebP/JPEG Image Processor,
 * Safari-Safe Canvas Postcard / 4-Strip Film Printer & Unified Candlelight Ambience
 */
(function () {
  "use strict";

  const escapeHtml = (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  /* ==================== 1. RICH CITY COORDINATE ATLAS (104 CITIES + PROVINCES) ==================== */
  const CITY_ATLAS = [
    // Twin Home Bases
    { name: "上海", province: "上海市", lat: 31.2304, lon: 121.4737, region: "cn" },
    { name: "太原", province: "山西省", lat: 37.8706, lon: 112.5489, region: "cn" },
    // Shanxi & North China
    { name: "大同", province: "山西省", lat: 40.0768, lon: 113.3001, region: "cn" },
    { name: "平遥", province: "山西省", lat: 37.1895, lon: 112.1759, region: "cn" },
    { name: "晋中", province: "山西省", lat: 37.687, lon: 112.7527, region: "cn" },
    { name: "运城", province: "山西省", lat: 35.0263, lon: 111.007, region: "cn" },
    { name: "临汾", province: "山西省", lat: 36.088, lon: 111.519, region: "cn" },
    { name: "忻州", province: "山西省", lat: 38.4167, lon: 112.7342, region: "cn" },
    { name: "长治", province: "山西省", lat: 36.1954, lon: 113.1163, region: "cn" },
    { name: "北京", province: "北京市", lat: 39.9042, lon: 116.4074, region: "cn" },
    { name: "天津", province: "天津市", lat: 39.0842, lon: 117.2009, region: "cn" },
    { name: "石家庄", province: "河北省", lat: 38.0428, lon: 114.5149, region: "cn" },
    { name: "秦皇岛", province: "河北省", lat: 39.9354, lon: 119.5996, region: "cn" },
    { name: "承德", province: "河北省", lat: 40.9515, lon: 117.9634, region: "cn" },
    { name: "保定", province: "河北省", lat: 38.8739, lon: 115.4646, region: "cn" },
    { name: "呼和浩特", province: "内蒙古自治区", lat: 40.8426, lon: 111.7492, region: "cn" },
    { name: "呼伦贝尔", province: "内蒙古自治区", lat: 49.2153, lon: 119.7581, region: "cn" },
    // Yangtze River Delta & East China
    { name: "杭州", province: "浙江省", lat: 30.2741, lon: 120.1551, region: "cn" },
    { name: "宁波", province: "浙江省", lat: 29.8683, lon: 121.544, region: "cn" },
    { name: "舟山", province: "浙江省", lat: 30.016, lon: 122.1068, region: "cn" },
    { name: "绍兴", province: "浙江省", lat: 30.0303, lon: 120.5802, region: "cn" },
    { name: "嘉兴", province: "浙江省", lat: 30.7468, lon: 120.7555, region: "cn" },
    { name: "湖州", province: "浙江省", lat: 30.8943, lon: 120.0868, region: "cn" },
    { name: "温州", province: "浙江省", lat: 27.9943, lon: 120.6994, region: "cn" },
    { name: "苏州", province: "江苏省", lat: 31.2989, lon: 120.5853, region: "cn" },
    { name: "南京", province: "江苏省", lat: 32.0603, lon: 118.7969, region: "cn" },
    { name: "无锡", province: "江苏省", lat: 31.4912, lon: 120.3119, region: "cn" },
    { name: "扬州", province: "江苏省", lat: 32.3942, lon: 119.4129, region: "cn" },
    { name: "常州", province: "江苏省", lat: 31.8107, lon: 119.9741, region: "cn" },
    { name: "南通", province: "江苏省", lat: 31.9802, lon: 120.8943, region: "cn" },
    { name: "徐州", province: "江苏省", lat: 34.2044, lon: 117.2841, region: "cn" },
    { name: "合肥", province: "安徽省", lat: 31.8206, lon: 117.2272, region: "cn" },
    { name: "黄山", province: "安徽省", lat: 29.7147, lon: 118.3375, region: "cn" },
    { name: "芜湖", province: "安徽省", lat: 31.3529, lon: 118.4331, region: "cn" },
    { name: "济南", province: "山东省", lat: 36.6512, lon: 117.1201, region: "cn" },
    { name: "青岛", province: "山东省", lat: 36.0671, lon: 120.3826, region: "cn" },
    { name: "威海", province: "山东省", lat: 37.5131, lon: 122.1204, region: "cn" },
    { name: "烟台", province: "山东省", lat: 37.4638, lon: 121.4479, region: "cn" },
    { name: "泰安", province: "山东省", lat: 36.2003, lon: 117.0876, region: "cn" },
    { name: "南昌", province: "江西省", lat: 28.682, lon: 115.8579, region: "cn" },
    { name: "景德镇", province: "江西省", lat: 29.2688, lon: 117.1784, region: "cn" },
    { name: "婺源", province: "江西省", lat: 29.2484, lon: 117.8617, region: "cn" },
    { name: "福州", province: "福建省", lat: 26.0745, lon: 119.2965, region: "cn" },
    { name: "厦门", province: "福建省", lat: 24.4798, lon: 118.0894, region: "cn" },
    { name: "泉州", province: "福建省", lat: 24.8741, lon: 118.6757, region: "cn" },
    { name: "平潭", province: "福建省", lat: 25.5037, lon: 119.7912, region: "cn" },
    // Central & South China
    { name: "郑州", province: "河南省", lat: 34.7466, lon: 113.6253, region: "cn" },
    { name: "洛阳", province: "河南省", lat: 34.6197, lon: 112.454, region: "cn" },
    { name: "开封", province: "河南省", lat: 34.7972, lon: 114.3076, region: "cn" },
    { name: "武汉", province: "湖北省", lat: 30.5928, lon: 114.3055, region: "cn" },
    { name: "宜昌", province: "湖北省", lat: 30.692, lon: 111.2865, region: "cn" },
    { name: "恩施", province: "湖北省", lat: 30.2722, lon: 109.4869, region: "cn" },
    { name: "长沙", province: "湖南省", lat: 28.2282, lon: 112.9388, region: "cn" },
    { name: "张家界", province: "湖南省", lat: 29.1171, lon: 110.4792, region: "cn" },
    { name: "凤凰", province: "湖南省", lat: 27.9483, lon: 109.599, region: "cn" },
    { name: "广州", province: "广东省", lat: 23.1291, lon: 113.2644, region: "cn" },
    { name: "深圳", province: "广东省", lat: 22.5431, lon: 114.0579, region: "cn" },
    { name: "珠海", province: "广东省", lat: 22.271, lon: 113.5767, region: "cn" },
    { name: "汕头", province: "广东省", lat: 23.3541, lon: 116.6819, region: "cn" },
    { name: "佛山", province: "广东省", lat: 23.0215, lon: 113.1214, region: "cn" },
    { name: "南宁", province: "广西壮族自治区", lat: 22.817, lon: 108.3665, region: "cn" },
    { name: "桂林", province: "广西壮族自治区", lat: 25.274, lon: 110.299, region: "cn" },
    { name: "北海", province: "广西壮族自治区", lat: 21.4813, lon: 109.1193, region: "cn" },
    { name: "海口", province: "海南省", lat: 20.044, lon: 110.1999, region: "cn" },
    { name: "三亚", province: "海南省", lat: 18.2528, lon: 109.512, region: "cn" },
    { name: "万宁", province: "海南省", lat: 18.7953, lon: 110.3897, region: "cn" },
    // HK, Macau, Taiwan
    { name: "香港", province: "香港特别行政区", lat: 22.3193, lon: 114.1694, region: "cn" },
    { name: "澳门", province: "澳门特别行政区", lat: 22.1987, lon: 113.5439, region: "cn" },
    { name: "台北", province: "台湾省", lat: 25.033, lon: 121.5654, region: "cn" },
    { name: "高雄", province: "台湾省", lat: 22.6273, lon: 120.3014, region: "cn" },
    // Southwest & Northwest
    { name: "成都", province: "四川省", lat: 30.5728, lon: 104.0668, region: "cn" },
    { name: "乐山", province: "四川省", lat: 29.5521, lon: 103.7656, region: "cn" },
    { name: "九寨沟", province: "四川省", lat: 33.26, lon: 103.9186, region: "cn" },
    { name: "甘孜", province: "四川省", lat: 30.0495, lon: 101.9623, region: "cn" },
    { name: "重庆", province: "重庆市", lat: 29.563, lon: 106.5516, region: "cn" },
    { name: "昆明", province: "云南省", lat: 24.8801, lon: 102.8329, region: "cn" },
    { name: "大理", province: "云南省", lat: 25.6065, lon: 100.2676, region: "cn" },
    { name: "丽江", province: "云南省", lat: 26.8721, lon: 100.233, region: "cn" },
    { name: "香格里拉", province: "云南省", lat: 27.8252, lon: 99.7072, region: "cn" },
    { name: "西双版纳", province: "云南省", lat: 22.0085, lon: 100.7974, region: "cn" },
    { name: "贵阳", province: "贵州省", lat: 26.647, lon: 106.6302, region: "cn" },
    { name: "拉萨", province: "西藏自治区", lat: 29.65, lon: 91.1, region: "cn" },
    { name: "林芝", province: "西藏自治区", lat: 29.6491, lon: 94.3615, region: "cn" },
    { name: "西安", province: "陕西省", lat: 34.3416, lon: 108.9398, region: "cn" },
    { name: "兰州", province: "甘肃省", lat: 36.0611, lon: 103.8343, region: "cn" },
    { name: "敦煌", province: "甘肃省", lat: 40.1421, lon: 94.662, region: "cn" },
    { name: "张掖", province: "甘肃省", lat: 38.9259, lon: 100.4498, region: "cn" },
    { name: "西宁", province: "青海省", lat: 36.6171, lon: 101.7782, region: "cn" },
    { name: "青海湖", province: "青海省", lat: 36.885, lon: 100.193, region: "cn" },
    { name: "银川", province: "宁夏回族自治区", lat: 38.4872, lon: 106.2309, region: "cn" },
    { name: "乌鲁木齐", province: "新疆维吾尔自治区", lat: 43.8256, lon: 87.6168, region: "cn" },
    { name: "阿勒泰", province: "新疆维吾尔自治区", lat: 47.8449, lon: 88.1413, region: "cn" },
    { name: "伊犁", province: "新疆维吾尔自治区", lat: 43.9168, lon: 81.3242, region: "cn" },
    { name: "喀什", province: "新疆维吾尔自治区", lat: 39.4677, lon: 75.9898, region: "cn" },
    // Northeast
    { name: "大连", province: "辽宁省", lat: 38.914, lon: 121.6147, region: "cn" },
    { name: "沈阳", province: "辽宁省", lat: 41.8057, lon: 123.4315, region: "cn" },
    { name: "长春", province: "吉林省", lat: 43.8171, lon: 125.3235, region: "cn" },
    { name: "延吉", province: "吉林省", lat: 42.8913, lon: 129.5089, region: "cn" },
    { name: "长白山", province: "吉林省", lat: 42.0056, lon: 128.055, region: "cn" },
    { name: "哈尔滨", province: "黑龙江省", lat: 45.8038, lon: 126.5349, region: "cn" },
    { name: "漠河", province: "黑龙江省", lat: 52.972, lon: 122.536, region: "cn" },
    // International Dream & Travel Cities
    { name: "东京", province: "日本", lat: 35.6762, lon: 139.6503, region: "intl" },
    { name: "京都", province: "日本", lat: 35.0116, lon: 135.7681, region: "intl" },
    { name: "大阪", province: "日本", lat: 34.6937, lon: 135.5023, region: "intl" },
    { name: "北海道", province: "日本", lat: 43.0618, lon: 141.3545, region: "intl" },
    { name: "首尔", province: "韩国", lat: 37.5665, lon: 126.978, region: "intl" },
    { name: "济州岛", province: "韩国", lat: 33.4996, lon: 126.5312, region: "intl" },
    { name: "新加坡", province: "新加坡", lat: 1.3521, lon: 103.8198, region: "intl" },
    { name: "曼谷", province: "泰国", lat: 13.7563, lon: 100.5018, region: "intl" },
    { name: "清迈", province: "泰国", lat: 18.7883, lon: 98.9853, region: "intl" },
    { name: "巴黎", province: "法国", lat: 48.8566, lon: 2.3522, region: "intl" },
    { name: "伦敦", province: "英国", lat: 51.5074, lon: -0.1278, region: "intl" },
    { name: "苏黎世", province: "瑞士", lat: 47.3769, lon: 8.5417, region: "intl" },
    { name: "雷克雅未克", province: "冰岛", lat: 64.1466, lon: -21.9426, region: "intl" },
    { name: "悉尼", province: "澳大利亚", lat: -33.8688, lon: 151.2093, region: "intl" }
  ];

  const CITY_ATLAS_INDEX = new Map(CITY_ATLAS.map((c) => [c.name, c]));

  function normalizeCityName(name) {
    return String(name || "")
      .trim()
      .replace(/(特别行政区|自治区|市|省)$/u, "");
  }

  function lookupCityCoords(name) {
    const clean = normalizeCityName(name);
    if (!clean) return null;
    const exact = CITY_ATLAS_INDEX.get(clean);
    if (exact) return exact;
    const partial = CITY_ATLAS.find((c) => clean.includes(c.name) || c.name.includes(clean));
    return partial || null;
  }

  function findNearestAtlasCity(lat, lon) {
    let best = null;
    let bestKm = Infinity;
    for (const c of CITY_ATLAS) {
      const d = haversineKm(lat, lon, c.lat, c.lon);
      if (d < bestKm) {
        bestKm = d;
        best = c;
      }
    }
    return best ? { ...best, distanceKm: bestKm } : null;
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    const nums = [lat1, lon1, lat2, lon2].map(Number);
    if (nums.some((n) => !Number.isFinite(n))) return 0;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(nums[2] - nums[0]);
    const dLon = toRad(nums[3] - nums[1]);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(nums[0])) * Math.cos(toRad(nums[2])) * Math.sin(dLon / 2) ** 2;
    return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  /* ==================== 1.5. EXACT WGS-84 <-> GCJ-02 TRANSFORM (FOR AUTONAVI CHINA TILES) ==================== */
  const PI = Math.PI;
  const EARTH_A = 6378245.0;
  const EARTH_EE = 0.00669342162296594323;

  function outOfChina(lat, lon) {
    return lon < 72.004 || lon > 137.8347 || lat < 0.8293 || lat > 55.8271;
  }

  function transformLat(x, y) {
    let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
    ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
    ret += ((20.0 * Math.sin(y * PI) + 40.0 * Math.sin((y / 3.0) * PI)) * 2.0) / 3.0;
    ret += ((160.0 * Math.sin((y / 12.0) * PI) + 320 * Math.sin((y * PI) / 30.0)) * 2.0) / 3.0;
    return ret;
  }

  function transformLon(x, y) {
    let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
    ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
    ret += ((20.0 * Math.sin(x * PI) + 40.0 * Math.sin((x / 3.0) * PI)) * 2.0) / 3.0;
    ret += ((150.0 * Math.sin((x / 12.0) * PI) + 300.0 * Math.sin((x / 30.0) * PI)) * 2.0) / 3.0;
    return ret;
  }

  function wgs84ToGcj02(lat, lon) {
    if (outOfChina(lat, lon)) return [lat, lon];
    let dLat = transformLat(lon - 105.0, lat - 35.0);
    let dLon = transformLon(lon - 105.0, lat - 35.0);
    const radLat = (lat / 180.0) * PI;
    let magic = Math.sin(radLat);
    magic = 1 - EARTH_EE * magic * magic;
    const sqrtMagic = Math.sqrt(magic);
    dLat = (dLat * 180.0) / (((EARTH_A * (1 - EARTH_EE)) / (magic * sqrtMagic)) * PI);
    dLon = (dLon * 180.0) / ((EARTH_A / sqrtMagic) * Math.cos(radLat) * PI);
    return [lat + dLat, lon + dLon];
  }

  function gcj02ToWgs84(lat, lon) {
    if (outOfChina(lat, lon)) return [lat, lon];
    const [mLat, mLon] = wgs84ToGcj02(lat, lon);
    return [lat * 2 - mLat, lon * 2 - mLon];
  }

  /* ==================== 2. BLIND Q&A PROMPT LIBRARY (36 CURATED QUESTIONS) ==================== */
  const PROMPT_LIBRARY = [
    { category: "memory", question: "哪一个瞬间，让你突然觉得「幸好身边是这个人」？" },
    { category: "memory", question: "我们一起吃过最难忘的一顿饭是在哪里、吃了什么？" },
    { category: "memory", question: "每次相聚分别在车站/机场时，你心里最想说却没说出口的话是什么？" },
    { category: "memory", question: "你手机里舍不得删的一张我的抓拍是什么样子的？" },
    { category: "memory", question: "刚认识那会儿，我对你的第一印象和现在反差最大的地方是什么？" },
    { category: "memory", question: "有没有某一次我无意间做的小举动，你其实偷偷记了好久？" },
    { category: "memory", question: "在上海或太原走过的哪一条街，会让你一想起就觉得心里很暖？" },
    { category: "daily", question: "如果现在能瞬间传送到我身边 30 分钟，你最想拉我干嘛？" },
    { category: "daily", question: "今天发生的一件很小但让你嘴角上扬的事是什么？" },
    { category: "daily", question: "异地时收到我的哪一种消息或举动，会最让你有安全感？" },
    { category: "daily", question: "你觉得我最近哪个小习惯特别可爱，或者有点笨笨的？" },
    { category: "daily", question: "下雨的傍晚，你最想和我一起在窗边听哪首歌？" },
    { category: "daily", question: "如果今晚我们只能互相发一张此刻眼前的照片，你会拍什么给我？" },
    { category: "daily", question: "忙碌了一整天回到家，最想听见我对你说哪一句话？" },
    { category: "deep", question: "你理想中我们结束异地后，最普通的周六一天会怎么度过？" },
    { category: "deep", question: "当你感到很累或委屈的时候，你更希望我直接抱抱倾听，还是帮你一起想办法？" },
    { category: "deep", question: "在一起之后，你觉得自己身上哪一点因为对方变得更柔软或更勇敢了？" },
    { category: "deep", question: "有没有一件你一直想感谢我、却觉得太肉麻没正式说过的事？" },
    { category: "deep", question: "你觉得我们俩相处最舒服、最不需要伪装的时刻是什么时候？" },
    { category: "deep", question: "如果遇到意见不一样的时候，你最喜欢我们用什么方式和好？" },
    { category: "deep", question: "对你来说，「家」这个字最有画面感的一个细节是什么？" },
    { category: "future", question: "以后我们布置自己的小家，你最想留出一个怎样的角落？" },
    { category: "future", question: "最想在哪个季节、拉着我去哪一座还没一起去过的城市？" },
    { category: "future", question: "如果 5 年后的今天我们翻开千里暖居，你最想对那时候的我们说什么？" },
    { category: "future", question: "今年剩下的日子里，你最期待我们一起完成哪一件小事？" },
    { category: "future", question: "如果以后真的养一只猫和一只狗，你希望它们分别像糯米还是豆包？" },
    { category: "future", question: "等我们住进同一座城市，第一个周末你最想先去逛超市还是睡懒觉？" },
    { category: "future", question: "有没有一个很远的梦想之地，想在三十岁之前牵手去一次？" },
    { category: "playful", question: "如果把我们俩的恋爱拍成一部电影，你会给它起什么片名？" },
    { category: "playful", question: "如果只能用一种食物和一种天气来形容我，你会选什么？" },
    { category: "playful", question: "下一次见面，你想先去吃一顿大餐、逛夜景，还是先安安静静牵手压马路？" },
    { category: "playful", question: "你觉得我们俩谁更嘴硬、谁更容易先笑场？" },
    { category: "playful", question: "如果我们要互换身份生活 24 小时，你觉得我最容易在哪件事上露馅？" },
    { category: "playful", question: "如果糯米和豆包突然会说话了，你觉得它们第一句会吐槽我们什么？" },
    { category: "playful", question: "给你 100 元惊喜经费，你会给对方挑什么奇奇怪怪又暖心的小礼物？" },
    { category: "playful", question: "我们俩谁更适合当旅行攻略总指挥，谁负责拍照和开心？" }
  ];

  /* ==================== 3. JPEG EXIF DATE+TIME PARSER & ADAPTIVE IMAGE PROCESSOR ==================== */
  function parseExifDateTimeString(raw) {
    const m = String(raw || "").match(/^(\d{4}):(\d{2}):(\d{2})(?:\s+(\d{2}):(\d{2}):(\d{2}))?/);
    if (!m) return null;
    const yr = Number(m[1]), mo = Number(m[2]), dy = Number(m[3]);
    if (yr < 1995 || yr > 2099 || mo < 1 || mo > 12 || dy < 1 || dy > 31) return null;
    const date = `${m[1]}-${m[2]}-${m[3]}`;
    const hh = m[4] ? Number(m[4]) : 12;
    const mm = m[5] ? Number(m[5]) : 0;
    const ss = m[6] ? Number(m[6]) : 0;
    const ts = Date.UTC(yr, mo - 1, dy, hh - 8, mm, ss);
    return { date, ts: Number.isFinite(ts) ? ts : 0 };
  }

  async function extractExifDateTime(file) {
    let fallbackDate = "";
    let fallbackTs = 0;
    if (file && file.lastModified && Number.isFinite(file.lastModified)) {
      const d = new Date(file.lastModified + 8 * 3600 * 1000);
      if (d.getUTCFullYear() >= 2005 && d.getUTCFullYear() <= 2099) {
        fallbackDate = d.toISOString().slice(0, 10);
        fallbackTs = Number(file.lastModified);
      }
    }
    try {
      if (!file || (!/jpe?g/i.test(file.type || "") && !/\.jpe?g$/i.test(file.name || ""))) {
        return { takenDate: fallbackDate, takenTs: fallbackTs, source: fallbackDate ? "file" : "" };
      }
      const slice = file.slice(0, 262144);
      const buf = await slice.arrayBuffer();
      const view = new DataView(buf);
      if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) {
        return { takenDate: fallbackDate, takenTs: fallbackTs, source: fallbackDate ? "file" : "" };
      }
      let offset = 2;
      while (offset + 4 < view.byteLength) {
        const marker = view.getUint16(offset, false);
        offset += 2;
        if (marker === 0xffda || marker === 0xffd9) break;
        if ((marker & 0xff00) !== 0xff00) break;
        const segLen = view.getUint16(offset, false);
        if (segLen < 2) break;
        if (marker === 0xffe1 && offset + 10 < view.byteLength) {
          const exifStr = String.fromCharCode(
            view.getUint8(offset + 2),
            view.getUint8(offset + 3),
            view.getUint8(offset + 4),
            view.getUint8(offset + 5)
          );
          if (exifStr === "Exif") {
            const tiffStart = offset + 8;
            const little = view.getUint16(tiffStart, false) === 0x4949;
            const firstIfd = view.getUint32(tiffStart + 4, little);
            const readAscii = (ptr, len) => {
              if (ptr < 0 || ptr + len > view.byteLength) return "";
              let out = "";
              for (let i = 0; i < len - 1; i++) out += String.fromCharCode(view.getUint8(ptr + i));
              return out;
            };
            const scanIfd = (ifdOffset) => {
              if (!ifdOffset || tiffStart + ifdOffset + 2 > view.byteLength) return { hit: null, exifPtr: 0 };
              const count = view.getUint16(tiffStart + ifdOffset, little);
              let best = null;
              let exifPtr = 0;
              for (let i = 0; i < count; i++) {
                const entry = tiffStart + ifdOffset + 2 + i * 12;
                if (entry + 12 > view.byteLength) break;
                const tag = view.getUint16(entry, little);
                const valCount = view.getUint32(entry + 4, little);
                const valOffset = view.getUint32(entry + 8, little);
                if (tag === 0x8769) exifPtr = valOffset;
                if (tag === 0x9003 || tag === 0x9004 || tag === 0x0132) {
                  const raw = readAscii(tiffStart + valOffset, Math.min(valCount, 24));
                  const parsed = parseExifDateTimeString(raw);
                  if (parsed) {
                    if (tag === 0x9003) return { hit: parsed, exifPtr };
                    if (!best) best = parsed;
                  }
                }
              }
              return { hit: best, exifPtr };
            };
            const root = scanIfd(firstIfd);
            if (root.exifPtr) {
              const sub = scanIfd(root.exifPtr);
              if (sub.hit) return { takenDate: sub.hit.date, takenTs: sub.hit.ts, source: "exif" };
            }
            if (root.hit) return { takenDate: root.hit.date, takenTs: root.hit.ts, source: "exif" };
          }
        }
        offset += segLen;
      }
      return { takenDate: fallbackDate, takenTs: fallbackTs, source: fallbackDate ? "file" : "" };
    } catch {
      return { takenDate: fallbackDate, takenTs: fallbackTs, source: fallbackDate ? "file" : "" };
    }
  }

  async function extractExifDate(file) {
    const info = await extractExifDateTime(file);
    return info.takenDate || "";
  }

  function sortPhotosNewestFirst(list) {
    if (!Array.isArray(list)) return [];
    return list.sort((a, b) => {
      const da = String(a?.takenDate || "").slice(0, 10);
      const db = String(b?.takenDate || "").slice(0, 10);
      if (da !== db) return db.localeCompare(da);
      const ca = String(a?.createdAt || "");
      const cb = String(b?.createdAt || "");
      if (ca !== cb) return cb.localeCompare(ca);
      return String(b?.id || "").localeCompare(String(a?.id || ""));
    });
  }

  function extractDominantColor(ctx, w, h) {
    try {
      const sampleW = Math.min(48, w);
      const sampleH = Math.min(48, h);
      const tmp = document.createElement("canvas");
      tmp.width = sampleW;
      tmp.height = sampleH;
      const tctx = tmp.getContext("2d");
      tctx.drawImage(ctx.canvas, 0, 0, sampleW, sampleH);
      const data = tctx.getImageData(0, 0, sampleW, sampleH).data;
      let rSum = 0, gSum = 0, bSum = 0, wSum = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        const sat = max ? (max - min) / max : 0;
        const lum = (r + g + b) / 3;
        const weight = 0.25 + sat * 1.8 + (lum > 35 && lum < 235 ? 0.5 : 0.05);
        rSum += r * weight;
        gSum += g * weight;
        bSum += b * weight;
        wSum += weight;
      }
      if (!wSum) return "#C59A5B";
      const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
      return `#${toHex(rSum / wSum)}${toHex(gSum / wSum)}${toHex(bSum / wSum)}`.toUpperCase();
    } catch {
      return "#C59A5B";
    }
  }

  function encodeCanvasUnderLimit(makeCanvasFn, initialSide, maxBytes, qualities) {
    let side = initialSide;
    let last = { dataUrl: "", w: 0, h: 0, c: null };
    for (let step = 0; step < 3; step++) {
      const { cv, c, w, h } = makeCanvasFn(side);
      last = { dataUrl: "", w, h, c };
      for (const q of qualities) {
        let out = cv.toDataURL("image/webp", q);
        if (!out.startsWith("data:image/webp")) {
          out = cv.toDataURL("image/jpeg", Math.max(0.55, q - 0.04));
        }
        last.dataUrl = out;
        if (out.length <= maxBytes) return last;
      }
      side = Math.round(side * 0.78);
    }
    return last;
  }

  async function processUploadedPhoto(file) {
    if (!file || !file.type?.startsWith("image/")) {
      throw new Error("请选择图片文件");
    }
    const exifPromise = extractExifDateTime(file);
    const imgData = await new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          URL.revokeObjectURL(url);
          const origW = img.naturalWidth || img.width || 800;
          const origH = img.naturalHeight || img.height || 600;
          const makeCanvas = (maxSide) => {
            const scale = Math.min(1, maxSide / Math.max(origW, origH));
            const w = Math.max(1, Math.round(origW * scale));
            const h = Math.max(1, Math.round(origH * scale));
            const cv = document.createElement("canvas");
            cv.width = w;
            cv.height = h;
            const c = cv.getContext("2d");
            c.imageSmoothingEnabled = true;
            c.imageSmoothingQuality = "high";
            c.drawImage(img, 0, 0, w, h);
            return { cv, c, w, h };
          };

          const full = encodeCanvasUnderLimit(makeCanvas, 1360, 735_000, [0.84, 0.72, 0.60]);
          const thumb = encodeCanvasUnderLimit(makeCanvas, 520, 198_000, [0.78, 0.66, 0.54]);
          const dominantColor = extractDominantColor(thumb.c, thumb.w, thumb.h);
          resolve({
            imageData: full.dataUrl,
            thumbData: thumb.dataUrl,
            width: full.w,
            height: full.h,
            dominantColor
          });
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("无法读取该图片，请换一张重试"));
      };
      img.src = url;
    });

    const exifInfo = await exifPromise;
    return { ...imgData, takenDate: exifInfo.takenDate || "", takenTs: exifInfo.takenTs || 0, dateSource: exifInfo.source || "" };
  }

  /* ==================== 4. SAFARI-SAFE CANVAS POSTCARD & 4-STRIP FILM PRINTER ==================== */
  function drawRoundedRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function wrapCanvasText(ctx, text, maxWidth, maxLines = 2) {
    const chars = [...String(text || "")];
    const lines = [];
    let cur = "";
    for (const ch of chars) {
      const next = cur + ch;
      if (ctx.measureText(next).width > maxWidth && cur) {
        lines.push(cur);
        cur = ch;
        if (lines.length >= maxLines) break;
      } else {
        cur = next;
      }
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    if (lines.length === maxLines && chars.join("").length > lines.join("").length) {
      lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1) + "…";
    }
    return lines;
  }

  function loadImageEl(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  function applyCanvasFilterFallback(ctx, x, y, w, h, filterCss) {
    if (!filterCss || filterCss === "none") return;
    ctx.save();
    if (filterCss.includes("grayscale(1)")) {
      // Lightweight monochrome fallback for browsers without CanvasRenderingContext2D.filter
      ctx.globalCompositeOperation = "saturation";
      ctx.fillStyle = "hsl(0, 0%, 50%)";
      ctx.fillRect(x, y, w, h);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(24, 20, 18, 0.06)";
      ctx.fillRect(x, y, w, h);
    } else if (filterCss.includes("hue-rotate(-10deg)")) {
      // HK cinematic cool-amber tint
      ctx.fillStyle = "rgba(42, 76, 84, 0.12)";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "rgba(218, 168, 108, 0.08)";
      ctx.fillRect(x, y, w, h);
    } else if (filterCss.includes("sepia(0.18)")) {
      // Kodak warm golden tint
      ctx.fillStyle = "rgba(216, 154, 84, 0.14)";
      ctx.fillRect(x, y, w, h);
    } else if (filterCss.includes("brightness(1.06)")) {
      // Cream soft airy highlight
      ctx.fillStyle = "rgba(255, 246, 232, 0.14)";
      ctx.fillRect(x, y, w, h);
    } else if (filterCss.includes("hue-rotate(-5deg)")) {
      // Fuji crisp emerald-warm tint
      ctx.fillStyle = "rgba(74, 138, 122, 0.08)";
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
  }

  function drawCoverImage(ctx, img, x, y, w, h, filterCss) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const supportsFilter = typeof ctx.filter === "string";
    if (supportsFilter && filterCss && filterCss !== "none") ctx.filter = filterCss;
    const ir = img.width / Math.max(1, img.height);
    const br = w / Math.max(1, h);
    let dw = w, dh = h, dx = x, dy = y;
    if (ir > br) {
      dw = h * ir;
      dx = x - (dw - w) / 2;
    } else {
      dh = w / ir;
      dy = y - (dh - h) / 2;
    }
    ctx.drawImage(img, dx, dy, dw, dh);
    if (!supportsFilter && filterCss && filterCss !== "none") {
      applyCanvasFilterFallback(ctx, x, y, w, h, filterCss);
    }
    ctx.restore();
  }

  const LUT_CANVAS_MAP = {
    original: "none",
    fuji: "contrast(1.04) saturate(1.12) sepia(0.08) hue-rotate(-5deg)",
    kodak: "contrast(1.06) saturate(1.15) sepia(0.18) brightness(1.02)",
    hk: "contrast(1.08) saturate(0.92) sepia(0.14) hue-rotate(-10deg) brightness(0.97)",
    cream: "contrast(0.94) saturate(0.92) sepia(0.12) brightness(1.06)",
    mono: "grayscale(1) contrast(1.12) brightness(1.02)"
  };

  async function renderPostcardCanvas(canvas, { mode = "single", theme = "ivory", photos = [], quote = "", profile = null, togetherDays = null }) {
    if (!canvas) return;
    try { await document.fonts?.ready; } catch {}

    const isDark = theme === "walnut";
    const bgCol = isDark ? "#191512" : "#FAF5EB";
    const frameCol = isDark ? "#241E19" : "#FFFDF8";
    const inkCol = isDark ? "#F5EBD9" : "#2D231B";
    const mutedCol = isDark ? "#B4A28E" : "#706256";
    const goldCol = isDark ? "#DFAC69" : "#9E6D32";
    const lineCol = isDark ? "rgba(255,232,198,0.16)" : "rgba(164,132,96,0.28)";

    canvas.width = mode === "strip4" ? 760 : 960;
    canvas.height = mode === "strip4" ? 1780 : 1240;
    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    ctx.fillStyle = bgCol;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 26, W - 52, H - 52);

    const himName = profile?.him?.name || "振国";
    const herName = profile?.her?.name || "娜娜";
    const routeText = `${profile?.him?.city || "上海"} ⇄ ${profile?.her?.city || "太原"}`;
    const brandName = profile?.siteTitle || "千里暖居 · 栖光";

    if (mode === "strip4") {
      ctx.fillStyle = isDark ? "#0D0A08" : "#E8DFCF";
      for (let sy = 70; sy < H - 180; sy += 58) {
        drawRoundedRect(ctx, 42, sy, 24, 34, 6);
        ctx.fill();
        drawRoundedRect(ctx, W - 66, sy, 24, 34, 6);
        ctx.fill();
      }
      ctx.fillStyle = goldCol;
      ctx.font = '600 17px "Courier New", monospace';
      ctx.textAlign = "center";
      ctx.fillText(`ONE WARM LAMP · 35MM ARCHIVE · ${routeText}`, W / 2, 68);

      const picks = photos.slice(0, 4);
      const slotW = W - 184;
      const slotH = 350;
      for (let i = 0; i < 4; i++) {
        const y = 94 + i * (slotH + 28);
        ctx.fillStyle = frameCol;
        ctx.fillRect(92, y, slotW, slotH);
        const p = picks[i];
        if (p && (p.imageData || p.thumbData)) {
          try {
            const img = await loadImageEl(p.imageData || p.thumbData);
            drawCoverImage(ctx, img, 92, y, slotW, slotH, LUT_CANVAS_MAP[p.filterStyle] || "none");
          } catch {}
          ctx.fillStyle = goldCol;
          ctx.font = '600 14px "Courier New", monospace';
          ctx.textAlign = "left";
          ctx.fillText(`0${i + 1}A  ${p.takenDate || ""}  ${p.city || ""}`, 96, y + slotH + 19);
        } else {
          ctx.fillStyle = mutedCol;
          ctx.font = '500 20px "Noto Serif SC", serif';
          ctx.textAlign = "center";
          ctx.fillText(`待选第 ${i + 1} 帧`, W / 2, y + slotH / 2);
        }
      }
      ctx.fillStyle = inkCol;
      ctx.font = '600 25px "Noto Serif SC", Georgia, serif';
      ctx.textAlign = "center";
      const stripLines = wrapCanvasText(ctx, quote || "千里虽远，每一帧奔赴都闪着光", W - 180, 2);
      stripLines.forEach((ln, idx) => {
        ctx.fillText(ln, W / 2, H - (stripLines.length > 1 ? 124 : 104) + idx * 34);
      });
      ctx.fillStyle = mutedCol;
      ctx.font = '500 17px "Noto Serif SC", Georgia, serif';
      ctx.fillText(
        `${brandName} · ${himName} & ${herName}${togetherDays ? ` · 第 ${togetherDays} 天` : ""}`,
        W / 2,
        H - 54
      );
      return;
    }

    // Single Museum Postcard Layout
    const p = photos[0] || null;
    const padX = 76;
    const padY = 82;
    const imgW = W - padX * 2;
    const imgH = 740;

    ctx.fillStyle = frameCol;
    ctx.fillRect(padX - 16, padY - 16, imgW + 32, imgH + 32);
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(padX - 16, padY - 16, imgW + 32, imgH + 32);

    if (p && (p.imageData || p.thumbData)) {
      try {
        const img = await loadImageEl(p.imageData || p.thumbData);
        drawCoverImage(ctx, img, padX, padY, imgW, imgH, LUT_CANVAS_MAP[p.filterStyle] || "none");
      } catch {}
    } else {
      ctx.fillStyle = mutedCol;
      ctx.font = '500 26px "Noto Serif SC", serif';
      ctx.textAlign = "center";
      ctx.fillText("请先在右侧选择一张照片", W / 2, padY + imgH / 2);
    }

    ctx.textAlign = "left";
    ctx.fillStyle = goldCol;
    ctx.font = '600 18px "Courier New", monospace';
    const metaLine = `${p?.takenDate || ""}  ·  ${p?.city || routeText}${togetherDays ? `  ·  DAY ${togetherDays}` : ""}`;
    ctx.fillText(metaLine.trim(), padX, padY + imgH + 64);

    ctx.fillStyle = inkCol;
    ctx.font = '600 32px "Noto Serif SC", Georgia, serif';
    const displayQuote = quote || p?.caption || p?.title || "千里共一盏暖灯，每次奔赴都值得";
    const quoteLines = wrapCanvasText(ctx, displayQuote, imgW, 2);
    quoteLines.forEach((ln, idx) => {
      ctx.fillText(ln, padX, padY + imgH + 116 + idx * 42);
    });

    const subNote = p?.backNoteHim || p?.backNoteHer || "";
    if (subNote) {
      ctx.fillStyle = mutedCol;
      ctx.font = '400 20px "Noto Serif SC", Georgia, serif';
      const subLines = wrapCanvasText(ctx, `“${subNote}”`, imgW, 1);
      ctx.fillText(subLines[0] || "", padX, padY + imgH + 122 + quoteLines.length * 42);
    }

    ctx.strokeStyle = lineCol;
    ctx.beginPath();
    ctx.moveTo(padX, H - 102);
    ctx.lineTo(W - padX, H - 102);
    ctx.stroke();

    ctx.fillStyle = mutedCol;
    ctx.font = '500 18px "Noto Serif SC", Georgia, serif';
    ctx.fillText(`${brandName} · ${himName} & ${herName}`, padX, H - 62);
    ctx.textAlign = "right";
    ctx.fillStyle = goldCol;
    ctx.fillText(routeText, W - padX, H - 62);
  }

  /* ==================== 5. ZERO-DEPENDENCY CANDLELIGHT AMBIENT AUDIO (UNIFIED DUCKING) ==================== */
  const CinemaAudio = {
    ctx: null,
    gain: null,
    node: null,
    playing: false,
    toggle() {
      if (this.playing) {
        this.stop();
        return false;
      }
      // Pause Cottage Audio Mixer so the two AudioContexts never overlap!
      try {
        window.WithNanaCottageData?.CottageAudio?.muteAll?.();
      } catch {}
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        if (!this.ctx) this.ctx = new AC();
        if (this.ctx.state === "suspended") this.ctx.resume();
        const sr = this.ctx.sampleRate;
        const buf = this.ctx.createBuffer(1, sr * 3, sr);
        const ch = buf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < ch.length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.950 * b2 + white * 0.048;
          ch[i] = (b0 + b1 + b2) * 0.16;
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const filter = this.ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 620;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.24, this.ctx.currentTime + 1.2);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        src.start();
        this.node = src;
        this.gain = gain;
        this.playing = true;
        return true;
      } catch {
        return false;
      }
    },
    stop() {
      try {
        if (this.gain && this.ctx) {
          this.gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.35);
        }
        const n = this.node;
        window.setTimeout(() => { try { n?.stop?.(); } catch {} }, 380);
      } catch {}
      this.node = null;
      this.playing = false;
    }
  };

  /* ==================== 7. EXPLICIT CLIENT INVARIANTS & BOUNDED LRU CACHE ==================== */
  const CONSTRAINTS = Object.freeze({
    MAX_IMAGE_CHARS: 780_000,
    MAX_THUMB_CHARS: 220_000,
    MAX_LRU_PHOTOS: 8,
    MAX_LRU_BYTES: 5 * 1024 * 1024, // Hard 5 MB UTF-16 cap for full-res photos in RAM
    GALLERY_PAGE_SIZE: 24,
    API_TIMEOUT_MS: 25_000,
    WEATHER_CACHE_TTL_MS: 10 * 60 * 1000,
    SWR_CACHE_TTL_MS: 5 * 60 * 1000,
    SWR_MAX_BYTES: 520_000,
    MOBILE_FX_MAX_W: 420,
    MOBILE_FX_MAX_H: 262,
    MOBILE_VISTA_MAX_W: 480,
    MOBILE_VISTA_MAX_H: 300,
    SCROLL_PAUSE_MS: 140,
    PULSE_INTERVAL_MS: 30_000,
    HEARTBEAT_COOLDOWN_MS: 120_000,
    SESSION_DAYS: 15,
    TIMEZONE_OFFSET_MS: 8 * 3600 * 1000
  });

  class BoundedLruCache {
    constructor(maxEntries = CONSTRAINTS.MAX_LRU_PHOTOS, maxBytes = CONSTRAINTS.MAX_LRU_BYTES) {
      this.maxEntries = Math.max(1, Number(maxEntries) || 10);
      this.maxBytes = Math.max(256 * 1024, Number(maxBytes) || 6 * 1024 * 1024);
      this.map = new Map();
      this.totalBytes = 0;
    }

    _estimateBytes(val) {
      return typeof val === "string" ? val.length * 2 : 0;
    }

    get size() {
      return this.map.size;
    }

    get bytes() {
      return this.totalBytes;
    }

    has(key) {
      return this.map.has(key);
    }

    get(key) {
      if (!this.map.has(key)) return undefined;
      const entry = this.map.get(key);
      // Promote to MRU position in O(1)
      this.map.delete(key);
      this.map.set(key, entry);
      return entry.value;
    }

    set(key, value) {
      if (!key || !value) return;
      const byteSize = this._estimateBytes(value);
      if (this.map.has(key)) {
        const prev = this.map.get(key);
        this.totalBytes -= prev.bytes;
        this.map.delete(key);
      }
      this.map.set(key, { value, bytes: byteSize });
      this.totalBytes += byteSize;
      // Enforce strict entry-count & byte-budget invariants
      while (this.map.size > this.maxEntries || (this.totalBytes > this.maxBytes && this.map.size > 1)) {
        const oldestKey = this.map.keys().next().value;
        const oldest = this.map.get(oldestKey);
        this.totalBytes -= oldest ? oldest.bytes : 0;
        this.map.delete(oldestKey);
      }
    }

    delete(key) {
      const prev = this.map.get(key);
      if (!prev) return false;
      this.totalBytes -= prev.bytes;
      return this.map.delete(key);
    }

    clear() {
      this.map.clear();
      this.totalBytes = 0;
    }
  }

  function stripHeavyPhoto(photo) {
    if (!photo || typeof photo !== "object") return photo;
    if (!photo.imageData) return photo;
    const { imageData: _dropped, ...light } = photo;
    return light;
  }

  window.WithNanaData = {
    CONSTRAINTS,
    BoundedLruCache,
    stripHeavyPhoto,
    escapeHtml,
    CITY_ATLAS,
    PROMPT_LIBRARY,
    normalizeCityName,
    lookupCityCoords,
    findNearestAtlasCity,
    haversineKm,
    wgs84ToGcj02,
    gcj02ToWgs84,
    drawRoundedRect,
    extractExifDate,
    extractExifDateTime,
    sortPhotosNewestFirst,
    processUploadedPhoto,
    renderPostcardCanvas,
    CinemaAudio
  };
})();
