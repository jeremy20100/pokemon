import { appToken, ebay } from "./ebay.ts";
import type { Ident } from "./identify.ts";

const num = (n: string) => n.replace(/^0+(?=\d)/, "");

function quantile(sorted: number[], q: number) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

const LANG: Record<string, string> = { FR: "fr", EN: "en", JP: "ja", DE: "de", IT: "it", ES: "es", PT: "pt-br", KO: "ko", ZH: "zh-tw" };

async function tcgdex(path: string) {
  const res = await fetch(`https://api.tcgdex.net/v2${path}`);
  if (!res.ok) return null;
  return await res.json();
}

/** Recherche la carte dans TCGdex (gratuit, multilingue, prix Cardmarket en €). */
export async function findTcg(id: Ident) {
  const wanted = num(id.number);
  const total = id.set_total ? num(id.set_total) : null;
  const attempts: [string, string][] = [];
  const lang = LANG[id.language];
  if (lang && id.name) attempts.push([lang, id.name]);
  if (id.name_en) attempts.push(["en", id.name_en]);

  for (const [lg, name] of attempts) {
    const list = await tcgdex(`/${lg}/cards?name=${encodeURIComponent(name)}`);
    if (!Array.isArray(list)) continue;
    const candidates = list.filter((c: any) => num(String(c.localId ?? "")) === wanted).slice(0, 8);
    for (const brief of candidates) {
      const c = await tcgdex(`/${lg}/cards/${encodeURIComponent(brief.id)}`);
      if (!c) continue;
      const official = c.set?.cardCount?.official;
      if (total && official && String(official) !== total) continue;
      // Les prix sont souvent plus complets sur la fiche anglaise
      let pricing = c.pricing?.cardmarket;
      if (!pricing && lg !== "en") pricing = (await tcgdex(`/en/cards/${encodeURIComponent(c.id)}`))?.pricing?.cardmarket;
      const cm = pricing ?? {};
      const holoSide = id.finish === "reverse";
      const pick = (k: string) => (holoSide ? cm[`${k}-holo`] : cm[k]) ?? cm[k] ?? null;
      return {
        id: c.id as string,
        set: c.set?.name as string,
        rarity: c.rarity as string | undefined,
        trend: pick("trend"),
        avg30: pick("avg30"),
        low: pick("low"),
        url: undefined as string | undefined,
      };
    }
  }
  return null;
}

/** Annonces actives sur eBay.fr pour la même carte. */
export async function ebayActive(id: Ident, categoryId?: string | null) {
  const name = id.language === "EN" ? id.name_en : id.name;
  const ref = id.set_total ? `${id.number}/${id.set_total}` : id.number;
  const q = `${name} ${ref}`;
  const filters = ["buyingOptions:{FIXED_PRICE}", "priceCurrency:EUR"];
  const params = new URLSearchParams({ q, limit: "50", filter: filters.join(",") });
  if (categoryId) params.set("category_ids", categoryId);
  try {
    const token = await appToken();
    const data = await ebay(token, "GET", `/buy/browse/v1/item_summary/search?${params}`);
    const items = (data?.itemSummaries ?? []) as any[];
    // Exclut les lots et les cartes gradées qui faussent la médiane
    const prices = items
      .filter((it) => !/\blot\b|\bpsa\b|\bpca\b|\bcgc\b|\bgrad/i.test(it.title ?? ""))
      .map((it) => Number(it.price?.value))
      .filter((p) => p > 0)
      .sort((a, b) => a - b);
    return { q, count: prices.length, p25: quantile(prices, 0.25), median: quantile(prices, 0.5), p75: quantile(prices, 0.75) };
  } catch (e) {
    return { q, count: 0, p25: null, median: null, p75: null, error: (e as Error).message };
  }
}

/** Arrondi commercial : x,49 ou x,99, minimum 0,99 €. */
export function niceprice(p: number) {
  const r = Math.ceil(p * 2) / 2 - 0.01;
  return Math.max(0.99, Math.round(r * 100) / 100);
}

export function computePrice(
  tcg: Awaited<ReturnType<typeof findTcg>>,
  active: Awaited<ReturnType<typeof ebayActive>>,
  strategy: "rapide" | "marche" | "max",
) {
  const cmMid = tcg?.trend ?? tcg?.avg30 ?? null;
  let mid: number | null = null;
  if (active.count >= 5 && active.median) mid = active.median;
  else if (cmMid) mid = cmMid;
  else if (active.median) mid = active.median;
  if (!mid) return null;

  const lowCandidates = [active.count >= 5 ? active.p25 : null, tcg?.low].filter((x): x is number => !!x);
  const low = lowCandidates.length ? Math.min(...lowCandidates, mid) : mid * 0.85;
  const high = active.count >= 5 && active.p75 ? Math.max(active.p75, mid) : mid * 1.2;

  const raw = strategy === "rapide" ? Math.max(low, mid * 0.9) : strategy === "max" ? high : mid;
  return {
    low: Math.round(low * 100) / 100,
    mid: Math.round(mid * 100) / 100,
    high: Math.round(high * 100) / 100,
    price: niceprice(raw),
  };
}
