import { Item, Settings, hasDomesticBarcodeConfig } from "./model";

export type BarcodeProduct = {
  name: string;
  unit: string;
  brand?: string;
  spec?: string;
  image?: string;
  source: string;
};

export type BarcodeLookupResult = {
  product: BarcodeProduct | null;
  warning?: string;
};

export function findBarcodeStock(
  items: Item[],
  barcode: string,
  location: Pick<Item, "room" | "place" | "zoneId"> | null,
): { existing?: Item; elsewhere?: Item } {
  let elsewhere: Item | undefined;
  for (const item of items) {
    if (item.deleted || item.barcode !== barcode) continue;
    if (
      !location ||
      (!item.pendingLocation &&
        item.room === location.room &&
        item.place === location.place &&
        (item.zoneId || "") === (location.zoneId || ""))
    ) {
      return { existing: item };
    }
    elsewhere ??= item;
  }
  return { elsewhere };
}

async function timedJson(
  url: string,
  init?: RequestInit,
  timeout = 12000,
): Promise<{ ok: boolean; status: number; data: any }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    let data: any = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

function validHttpsImg(url: unknown): string {
  if (typeof url !== "string") return "";
  const trimmed = url.trim();
  return trimmed.startsWith("https://") ? trimmed : "";
}

function inferUnit(text: string): string {
  const raw = text.trim();
  if (!raw) return "件";
  const explicitMatch =
    raw.match(
      /(?:\d|\s)(盒|瓶|罐|听|桶|袋|包|卷|支|管|杯|块|条)(?=$|[\s)）,，/×*xX])/,
    ) || raw.match(/(盒|瓶|罐|听|桶|袋|包|卷|支|管|杯|块|条)装/);
  if (explicitMatch) {
    const u = explicitMatch[1];
    if (u === "听") return "罐";
    if (u === "管") return "支";
    return u;
  }
  if (/\d\s*(?:片|粒|胶囊)|维生素|胶囊|片剂/.test(raw)) return "盒";
  if (/纯牛奶|鲜牛奶|盒装奶/.test(raw)) return "盒";
  if (/酸奶/.test(raw)) return "杯";
  if (/抽纸|湿巾|纸巾|棉柔巾|卫生巾/.test(raw)) return "包";
  if (/卷纸|保鲜膜|保鲜袋/.test(raw)) return "卷";
  if (/牙膏|护手霜|洗面奶|口红|唇膏/.test(raw)) return "支";
  if (/香皂|肥皂|手工皂/.test(raw)) return "块";
  if (/易拉罐/.test(raw)) return "罐";
  if (
    /ml|毫升|升|(?:\d|\s)l(?=$|\s)|水|饮料|可乐|汽水|汁|茶|奶|酱油|醋|油|洗发|沐浴|洗手液|洗衣液|露|乳/i.test(
      raw,
    )
  ) {
    return "瓶";
  }
  return "件";
}

function pickStr(obj: Record<string, any>, keys: string[]): string {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
}

function buildProduct(
  name: string,
  spec: string,
  brand: string,
  image: unknown,
  source: string,
): BarcodeProduct {
  const cleanName = name.trim();
  const cleanSpec = spec.trim();
  return {
    name: cleanName,
    unit: inferUnit(`${cleanName} ${cleanSpec}`),
    ...(brand.trim() ? { brand: brand.trim() } : {}),
    ...(cleanSpec ? { spec: cleanSpec } : {}),
    ...(validHttpsImg(image) ? { image: validHttpsImg(image) } : {}),
    source,
  };
}

async function lookupDomestic(
  code: string,
  s: Pick<Settings, "barcodeProvider" | "barcodeAppId" | "barcodeKey" | "barcodeUrl">,
): Promise<BarcodeLookupResult> {
  const enc = encodeURIComponent(code);
  if (s.barcodeProvider === "mxnzp") {
    const url =
      `https://www.mxnzp.com/api/barcode/goods/details?barcode=${enc}` +
      `&app_id=${encodeURIComponent(s.barcodeAppId.trim())}` +
      `&app_secret=${encodeURIComponent(s.barcodeKey.trim())}`;
    const { data } = await timedJson(url);
    const goodsName =
      typeof data?.data?.goodsName === "string" ? data.data.goodsName.trim() : "";
    if (data?.code === 1 && goodsName) {
      return {
        product: buildProduct(
          goodsName,
          String(data.data.standard || ""),
          String(data.data.brand || ""),
          data.data.image || data.data.pic,
          "MXNZP",
        ),
      };
    }
    if (data && data.code !== 1 && data.msg) {
      const msg = String(data.msg).trim();
      if (!/未查询到|不存在|没有|空/.test(msg)) {
        return { product: null, warning: "国内条码库：" + msg.slice(0, 40) };
      }
    }
    return { product: null };
  }

  if (s.barcodeProvider === "custom") {
    let url = s.barcodeUrl.trim();
    if (!url.startsWith("https://")) return { product: null };
    if (url.includes("{barcode}")) {
      url = url.replaceAll("{barcode}", enc);
    } else {
      url += (url.includes("?") ? "&" : "?") + "barcode=" + enc;
    }
    const key = s.barcodeKey.trim();
    const headers: Record<string, string> = {};
    if (key) {
      if (url.includes("{key}")) {
        url = url.replaceAll("{key}", encodeURIComponent(key));
      } else {
        headers.Authorization = /^(?:APPCODE|Bearer)\s+/i.test(key)
          ? key
          : "APPCODE " + key;
      }
    }
    const { ok, status, data } = await timedJson(url, { headers });
    if (!ok && status >= 400) {
      return {
        product: null,
        warning: `国内条码库请求失败（HTTP ${status}）`,
      };
    }
    const nameKeys = [
      "goodsName",
      "name",
      "product_name_zh",
      "generic_name_zh",
      "product_name",
      "title",
      "goods_name",
      "itemName",
    ];
    const specKeys = ["standard", "spec", "specification", "quantity", "goodsSpec"];
    const brandKeys = ["brand", "brands"];
    const imgKeys = ["pic", "img", "image", "image_url", "image_front_small_url", "imgUrl"];
    const candidates = [
      data?.data,
      data?.result,
      data?.showapi_res_body,
      data?.product,
      data,
    ].filter((x): x is Record<string, any> => Boolean(x && typeof x === "object"));
    for (const obj of candidates) {
      const name = pickStr(obj, nameKeys);
      if (name) {
        return {
          product: buildProduct(
            name,
            pickStr(obj, specKeys),
            pickStr(obj, brandKeys),
            pickStr(obj, imgKeys),
            "自定义条码库",
          ),
        };
      }
    }
    return { product: null };
  }

  return { product: null };
}

async function queryOpenFactsHost(
  host: string,
  code: string,
): Promise<BarcodeProduct | null> {
  const url =
    `https://${host}/api/v2/product/${encodeURIComponent(code)}.json` +
    `?fields=product_name,product_name_zh,generic_name_zh,brands,quantity,image_front_small_url`;
  const init: RequestInit = {
    headers: { "User-Agent": "WUBU/1.0 (Home Inventory)" },
  };
  const { ok, data } = await timedJson(url, init);
  if (!ok || data?.status !== 1 || !data?.product) return null;
  const p = data.product as Record<string, any>;
  const name = pickStr(p, ["product_name_zh", "generic_name_zh", "product_name"]);
  if (!name) return null;
  return buildProduct(
    name,
    String(p.quantity || ""),
    String(p.brands || ""),
    p.image_front_small_url,
    "开源商品库",
  );
}

async function lookupOpenFacts(code: string): Promise<BarcodeProduct | null> {
  const food = await queryOpenFactsHost("world.openfoodfacts.org", code);
  if (food) return food;
  const [beauty, general] = await Promise.all([
    queryOpenFactsHost("world.openbeautyfacts.org", code),
    queryOpenFactsHost("world.openproductsfacts.org", code),
  ]);
  return beauty || general || null;
}

export async function lookupBarcode(
  code: string,
  s: Pick<Settings, "barcodeProvider" | "barcodeAppId" | "barcodeKey" | "barcodeUrl">,
): Promise<BarcodeLookupResult> {
  let warning: string | undefined;
  if (hasDomesticBarcodeConfig(s)) {
    const domestic = await lookupDomestic(code, s);
    if (domestic.product) return { product: domestic.product };
    warning = domestic.warning;
  }
  const openProduct = await lookupOpenFacts(code);
  if (openProduct) return { product: openProduct };
  return { product: null, ...(warning ? { warning } : {}) };
}
