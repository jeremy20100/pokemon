import { env } from "./common.ts";

export type Ident = {
  name: string;            // nom tel qu'imprimé sur la carte
  name_en: string;         // nom anglais (pour la base de prix)
  number: string;          // ex. "025" ou "TG01" ou "SWSH050"
  set_total: string | null;// ex. "165"
  set_name: string;        // nom de l'extension dans la langue de la carte
  set_name_en: string;
  language: "FR" | "EN" | "JP" | "DE" | "IT" | "ES" | "PT" | "KO" | "ZH" | "other";
  rarity: string | null;
  finish: "holo" | "reverse" | "normal";
  edition: "1st" | "unlimited" | null;
  card_type: "pokemon" | "trainer" | "energy";
  condition: "near_mint" | "excellent" | "very_good" | "poor";
  condition_notes: string;
  is_graded: boolean;
  confidence: number;      // 0 à 1
};

const SYSTEM = `Tu identifies des cartes Pokémon JCC à partir de photos pour les vendre sur eBay France.
Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, au format :
{"name":"","name_en":"","number":"","set_total":null,"set_name":"","set_name_en":"","language":"FR","rarity":null,"finish":"normal","edition":null,"card_type":"pokemon","condition":"near_mint","condition_notes":"","is_graded":false,"confidence":0.0}
Règles :
- number : le numéro imprimé en bas de la carte, sans le total (ex. "025" pour 025/165). set_total : le total après la barre, ou null.
- language : langue du texte imprimé sur la carte.
- finish : "holo" si l'illustration est holographique, "reverse" si le reste de la carte brille et pas l'illustration, sinon "normal".
- edition : "1st" uniquement si le logo Édition 1 est visible.
- condition (échelle eBay) : near_mint (aucun défaut visible), excellent (légère usure des coins/bords), very_good (usure visible, petites rayures), poor (pli, déchirure, gros défauts).
- condition_notes : défauts visibles en quelques mots, en français. Vide si aucun.
- is_graded : true si la carte est dans un boîtier de gradation (PSA, PCA, CGC...).
- confidence : ta certitude sur l'identification (nom + extension + numéro), de 0 à 1.`;

export async function identifyCard(
  images: { data: string; mediaType: string }[],
  corrections: { field: string; before: string | null; after: string | null }[],
): Promise<Ident> {
  const correctionText = corrections.length
    ? "\n\nCorrections faites par le vendeur sur tes identifications précédentes (apprends-en) :\n" +
      corrections.map((c) => `- ${c.field} : « ${c.before ?? ""} » → « ${c.after ?? ""} »`).join("\n")
    : "";

  const content: any[] = images.map((img, i) => ([
    { type: "text", text: i === 0 ? "Recto :" : "Verso :" },
    { type: "image", source: { type: "base64", media_type: img.mediaType, data: img.data } },
  ])).flat();
  content.push({ type: "text", text: "Identifie cette carte." + correctionText });

  // Haiku d'abord (très peu cher), Sonnet en renfort si l'identification est incertaine
  const first = await callModel(Deno.env.get("ANTHROPIC_MODEL") || "claude-haiku-5-5", content);
  if (first.confidence >= 0.75) return first;
  try {
    const second = await callModel(Deno.env.get("ANTHROPIC_MODEL_FALLBACK") || "claude-sonnet-5-5", content);
    return second.confidence >= first.confidence ? second : first;
  } catch {
    return first;
  }
}

async function callModel(model: string, content: any[]): Promise<Ident> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": env("ANTHROPIC_API_KEY"),
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: 800,
      system: SYSTEM,
      messages: [{ role: "user", content }],
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`IA : ${data?.error?.message ?? res.status}`);
  const text: string = data.content?.find((c: any) => c.type === "text")?.text ?? "";
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("IA : réponse illisible");
  return JSON.parse(match[0]) as Ident;
}

export function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}
