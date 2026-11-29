const COLOR_PREFIXES = new Set([
  "fluent-emoji-flat",
  "fluent-emoji",
  "noto",
  "twemoji",
  "flat-color-icons",
  "emojione",
  "openmoji",
  "streamline-color",
  "streamline-emojis",
  "vscode-icons",
  "logos",
  "skill-icons",
]);

const COLLECTION_PRIORITY = [
  "fluent-emoji-flat",
  "noto",
  "twemoji",
  "streamline-color",
  "flat-color-icons",
  "lucide",
  "tabler",
  "solar",
  "mdi",
  "mingcute",
];

export function isValidIconId(id?: string): id is string {
  return typeof id === "string" && /^[a-z0-9-]+:[a-z0-9-]+$/i.test(id);
}

export function iconUrl(id: string): string {
  const [prefix, name] = id.split(":");
  const base =
    "https://api.iconify.design/" +
    encodeURIComponent(prefix) +
    "/" +
    encodeURIComponent(name) +
    ".svg";
  return COLOR_PREFIXES.has(prefix) ? base : base + "?color=%23292d28";
}

export const localKinds: { id: string; label: string }[] = [
  { id: "milk", label: "饮品" },
  { id: "tissue", label: "纸巾" },
  { id: "oil", label: "调料" },
  { id: "soap", label: "洗护" },
  { id: "med", label: "医药" },
  { id: "box", label: "收纳" },
];

export const iconCategories: { id: string; label: string; icons: string[] }[] = [
  {
    id: "food",
    label: "食物饮品",
    icons: [
      "fluent-emoji-flat:glass-of-milk",
      "fluent-emoji-flat:beverage-box",
      "fluent-emoji-flat:hot-beverage",
      "fluent-emoji-flat:bread",
      "fluent-emoji-flat:egg",
      "fluent-emoji-flat:red-apple",
      "fluent-emoji-flat:leafy-green",
      "fluent-emoji-flat:canned-food",
      "fluent-emoji-flat:cooked-rice",
      "fluent-emoji-flat:bottle-with-popping-cork",
      "fluent-emoji-flat:cup-with-straw",
      "fluent-emoji-flat:cheese-wedge",
    ],
  },
  {
    id: "clean",
    label: "日用清洁",
    icons: [
      "fluent-emoji-flat:roll-of-paper",
      "fluent-emoji-flat:soap",
      "fluent-emoji-flat:lotion-bottle",
      "fluent-emoji-flat:sponge",
      "fluent-emoji-flat:broom",
      "fluent-emoji-flat:bucket",
      "fluent-emoji-flat:wastebasket",
      "fluent-emoji-flat:toothbrush",
    ],
  },
  {
    id: "care",
    label: "医药个护",
    icons: [
      "fluent-emoji-flat:pill",
      "fluent-emoji-flat:adhesive-bandage",
      "fluent-emoji-flat:face-with-medical-mask",
      "fluent-emoji-flat:thermometer",
      "fluent-emoji-flat:drop-of-blood",
      "fluent-emoji-flat:lipstick",
      "fluent-emoji-flat:mirror",
      "fluent-emoji-flat:razor",
    ],
  },
  {
    id: "home",
    label: "居家收纳",
    icons: [
      "fluent-emoji-flat:package",
      "fluent-emoji-flat:card-file-box",
      "fluent-emoji-flat:shopping-bags",
      "fluent-emoji-flat:t-shirt",
      "fluent-emoji-flat:socks",
      "fluent-emoji-flat:umbrella",
      "fluent-emoji-flat:candle",
      "fluent-emoji-flat:potted-plant",
    ],
  },
  {
    id: "tech",
    label: "数码工具",
    icons: [
      "fluent-emoji-flat:battery",
      "fluent-emoji-flat:light-bulb",
      "fluent-emoji-flat:electric-plug",
      "fluent-emoji-flat:flashlight",
      "fluent-emoji-flat:scissors",
      "fluent-emoji-flat:wrench",
      "fluent-emoji-flat:hammer",
      "fluent-emoji-flat:key",
    ],
  },
  {
    id: "pet",
    label: "宠物母婴",
    icons: [
      "fluent-emoji-flat:bone",
      "fluent-emoji-flat:baby-bottle",
      "fluent-emoji-flat:cat-face",
      "fluent-emoji-flat:dog-face",
    ],
  },
];

const curatedTags: Record<string, string> = {
  "fluent-emoji-flat:glass-of-milk": "牛奶 鲜奶 酸奶 乳制品 milk",
  "fluent-emoji-flat:beverage-box": "牛奶 饮料 盒装饮品 juice milk box",
  "fluent-emoji-flat:hot-beverage": "咖啡 热茶 饮品 coffee tea",
  "fluent-emoji-flat:bread": "面包 吐司 烘焙 早餐 bread",
  "fluent-emoji-flat:egg": "鸡蛋 蛋类 egg",
  "fluent-emoji-flat:red-apple": "苹果 水果 生鲜 apple fruit",
  "fluent-emoji-flat:leafy-green": "蔬菜 青菜 生菜 绿叶菜 vegetable",
  "fluent-emoji-flat:canned-food": "罐头 调味酱 食品 can food",
  "fluent-emoji-flat:cooked-rice": "大米 米饭 粮食 主食 rice",
  "fluent-emoji-flat:bottle-with-popping-cork": "酒 饮料 调味油 瓶装 wine bottle",
  "fluent-emoji-flat:cup-with-straw": "冷饮 奶茶 果汁 饮料 drink",
  "fluent-emoji-flat:cheese-wedge": "奶酪 芝士 黄油 cheese butter",
  "fluent-emoji-flat:roll-of-paper": "纸巾 卷纸 抽纸 厨房纸 paper tissue",
  "fluent-emoji-flat:soap": "肥皂 香皂 洗手液 沐浴 soap",
  "fluent-emoji-flat:lotion-bottle": "洗发水 沐浴露 洗衣液 乳液 护肤 lotion",
  "fluent-emoji-flat:sponge": "海绵 洗碗擦 清洁 sponge",
  "fluent-emoji-flat:broom": "扫把 扫帚 打扫 清洁 broom",
  "fluent-emoji-flat:bucket": "水桶 拖把桶 收纳桶 bucket",
  "fluent-emoji-flat:wastebasket": "垃圾桶 垃圾袋 trash bin",
  "fluent-emoji-flat:toothbrush": "牙刷 牙膏 口腔护理 toothbrush",
  "fluent-emoji-flat:pill": "药品 维生素 胶囊 保健品 pill medicine",
  "fluent-emoji-flat:adhesive-bandage": "创可贴 敷贴 急救 bandage",
  "fluent-emoji-flat:face-with-medical-mask": "口罩 防护 mask",
  "fluent-emoji-flat:thermometer": "体温计 温度计 thermometer",
  "fluent-emoji-flat:drop-of-blood": "滴眼液 酒精 消毒 液体 drop",
  "fluent-emoji-flat:lipstick": "口红 化妆品 彩妆 美妆 lipstick makeup",
  "fluent-emoji-flat:mirror": "镜子 梳妆 mirror",
  "fluent-emoji-flat:razor": "剃须刀 刮胡刀 除毛刀 razor",
  "fluent-emoji-flat:package": "纸箱 收纳盒 快递 备用 box package",
  "fluent-emoji-flat:card-file-box": "文件盒 收纳箱 档案 box storage",
  "fluent-emoji-flat:shopping-bags": "购物袋 环保袋 袋子 bag",
  "fluent-emoji-flat:t-shirt": "衣服 T恤 衣物 换季 shirt clothes",
  "fluent-emoji-flat:socks": "袜子 鞋袜 socks",
  "fluent-emoji-flat:umbrella": "雨伞 晴雨伞 umbrella",
  "fluent-emoji-flat:candle": "蜡烛 香薰 candle",
  "fluent-emoji-flat:potted-plant": "绿植 盆栽 鲜花 plant",
  "fluent-emoji-flat:battery": "电池 干电池 充电电池 battery",
  "fluent-emoji-flat:light-bulb": "灯泡 台灯 照明 bulb light",
  "fluent-emoji-flat:electric-plug": "插头 排插 充电器 数据线 plug cable",
  "fluent-emoji-flat:flashlight": "手电筒 应急灯 flashlight",
  "fluent-emoji-flat:scissors": "剪刀 文具 工具 scissors",
  "fluent-emoji-flat:wrench": "扳手 工具 维修 wrench tool",
  "fluent-emoji-flat:hammer": "锤子 工具 五金 hammer",
  "fluent-emoji-flat:key": "钥匙 门卡 门锁 key",
  "fluent-emoji-flat:bone": "狗粮 宠物零食 磨牙棒 pet dog bone",
  "fluent-emoji-flat:baby-bottle": "奶瓶 奶粉 婴儿 母婴 baby bottle",
  "fluent-emoji-flat:cat-face": "猫 猫粮 猫砂 宠物 cat",
  "fluent-emoji-flat:dog-face": "狗 狗粮 宠物 dog",
};

const zhKeywords: [string, string][] = [
  ["牛奶", "milk"],
  ["酸奶", "milk"],
  ["奶瓶", "baby bottle"],
  ["奶粉", "baby milk"],
  ["咖啡", "coffee"],
  ["茶叶", "tea"],
  ["茶", "tea"],
  ["面包", "bread"],
  ["吐司", "bread"],
  ["蛋糕", "cake"],
  ["饼干", "cookie"],
  ["鸡蛋", "egg"],
  ["蛋", "egg"],
  ["苹果", "apple"],
  ["香蕉", "banana"],
  ["水果", "fruit"],
  ["蔬菜", "vegetable"],
  ["青菜", "vegetable"],
  ["大米", "rice"],
  ["米", "rice"],
  ["面条", "noodles"],
  ["面", "noodles"],
  ["橄榄油", "oil"],
  ["食用油", "oil"],
  ["酱油", "bottle"],
  ["调料", "salt"],
  ["糖", "candy"],
  ["盐", "salt"],
  ["罐头", "can"],
  ["红酒", "wine"],
  ["啤酒", "beer"],
  ["酒", "wine"],
  ["矿泉水", "water"],
  ["水", "water"],
  ["饮料", "drink"],
  ["果汁", "juice"],
  ["奶酪", "cheese"],
  ["芝士", "cheese"],
  ["黄油", "butter"],
  ["抽纸", "tissue"],
  ["卷纸", "toilet paper"],
  ["纸巾", "paper"],
  ["纸", "paper"],
  ["肥皂", "soap"],
  ["香皂", "soap"],
  ["洗手液", "soap"],
  ["洗衣液", "detergent"],
  ["洗发水", "shampoo"],
  ["沐浴露", "lotion"],
  ["乳液", "lotion"],
  ["面霜", "cream"],
  ["护肤", "lotion"],
  ["牙刷", "toothbrush"],
  ["牙膏", "toothpaste"],
  ["毛巾", "towel"],
  ["海绵", "sponge"],
  ["扫把", "broom"],
  ["拖把", "mop"],
  ["水桶", "bucket"],
  ["垃圾", "trash"],
  ["维生素", "pill"],
  ["感冒药", "pill"],
  ["药品", "medicine"],
  ["药", "pill"],
  ["创可贴", "bandage"],
  ["敷贴", "bandage"],
  ["纱布", "bandage"],
  ["口罩", "mask"],
  ["体温计", "thermometer"],
  ["酒精", "alcohol"],
  ["消毒", "spray"],
  ["口红", "lipstick"],
  ["化妆", "makeup"],
  ["香水", "perfume"],
  ["镜子", "mirror"],
  ["剃须刀", "razor"],
  ["梳子", "comb"],
  ["收纳盒", "box"],
  ["收纳袋", "bag"],
  ["收纳", "box"],
  ["箱子", "package"],
  ["袋子", "bag"],
  ["购物袋", "shopping bag"],
  ["衣服", "shirt"],
  ["裤子", "pants"],
  ["袜子", "socks"],
  ["鞋子", "shoe"],
  ["拖鞋", "slipper"],
  ["雨伞", "umbrella"],
  ["伞", "umbrella"],
  ["帽子", "hat"],
  ["眼镜", "glasses"],
  ["蜡烛", "candle"],
  ["香薰", "candle"],
  ["植物", "plant"],
  ["盆栽", "plant"],
  ["花", "flower"],
  ["电池", "battery"],
  ["灯泡", "light bulb"],
  ["灯", "lamp"],
  ["插头", "plug"],
  ["充电", "charger"],
  ["数据线", "cable"],
  ["手电", "flashlight"],
  ["剪刀", "scissors"],
  ["工具", "wrench"],
  ["扳手", "wrench"],
  ["锤子", "hammer"],
  ["螺丝", "screwdriver"],
  ["钥匙", "key"],
  ["锁", "lock"],
  ["猫", "cat"],
  ["狗", "dog"],
  ["宠物", "pet"],
  ["婴儿", "baby"],
  ["书", "book"],
  ["笔", "pen"],
  ["笔记本", "notebook"],
  ["杯子", "cup"],
  ["水杯", "cup"],
  ["保温杯", "cup"],
  ["碗", "bowl"],
  ["盘子", "plate"],
  ["锅", "pot"],
  ["刀", "knife"],
  ["时钟", "clock"],
  ["相机", "camera"],
];

function translateQuery(raw: string): string {
  const q = raw.trim();
  const hits: string[] = [];
  let remainder = q;
  for (const [zh, en] of zhKeywords) {
    if (remainder.includes(zh)) {
      hits.push(en);
      remainder = remainder.replaceAll(zh, " ");
    }
  }
  const ascii = remainder.match(/[a-z0-9-]+/gi) || [];
  const merged = [...new Set([...hits, ...ascii])].join(" ").trim();
  return merged || q;
}

function prefixRank(id: string): number {
  const prefix = id.split(":")[0];
  const idx = COLLECTION_PRIORITY.indexOf(prefix);
  return idx === -1 ? COLLECTION_PRIORITY.length : idx;
}

export async function searchOnlineIcons(
  raw: string,
  signal?: AbortSignal,
): Promise<string[]> {
  const q = raw.trim();
  if (!q) return [];
  const lower = q.toLowerCase();
  const curatedMatches = Object.entries(curatedTags)
    .filter(([, tags]) => tags.toLowerCase().includes(lower))
    .map(([id]) => id);

  const engQuery = translateQuery(q);
  const url =
    "https://api.iconify.design/search?query=" +
    encodeURIComponent(engQuery) +
    "&limit=36";
  const res = await fetch(url, { signal });
  if (!res.ok) throw Error("图标搜索服务暂时不可用（HTTP " + res.status + "）");
  const data = (await res.json()) as { icons?: unknown };
  const apiIcons = Array.isArray(data.icons)
    ? data.icons
        .filter((x): x is string => isValidIconId(x as string))
        .sort((a, b) => prefixRank(a) - prefixRank(b))
    : [];

  return [...new Set([...curatedMatches, ...apiIcons])].slice(0, 28);
}
