import { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { ebay, MARKETPLACE, userToken } from "./ebay.ts";
import { HttpError, photoUrl } from "./common.ts";
import type { Ident } from "./identify.ts";

export const LANG_LABEL: Record<string, string> = {
  FR: "Français", EN: "Anglais", JP: "Japonais", DE: "Allemand", IT: "Italien",
  ES: "Espagnol", PT: "Portugais", KO: "Coréen", ZH: "Chinois", other: "Autre",
};
const LANG_SHORT: Record<string, string> = {
  FR: "FR", EN: "EN", JP: "JP", DE: "DE", IT: "IT", ES: "ES", PT: "PT", KO: "KR", ZH: "CN", other: "",
};
const FINISH_LABEL: Record<string, string> = { holo: "Holo", reverse: "Reverse", normal: "" };
const FINISH_ASPECT: Record<string, string> = { holo: "Holographique", reverse: "Reverse holo", normal: "Normale" };
export const CONDITION_LABEL: Record<string, string> = {
  near_mint: "Proche du neuf ou mieux",
  excellent: "Excellent (légère usure)",
  very_good: "Très bon état (usure visible)",
  poor: "Usée (défauts marqués)",
};
// Descripteur eBay « État de la carte » (cartes non gradées)
const CONDITION_DESCRIPTOR: Record<string, string> = {
  near_mint: "400010", excellent: "400011", very_good: "400012", poor: "400013",
};

export function cardRef(id: Ident) {
  return id.set_total ? `${id.number}/${id.set_total}` : id.number;
}

export function buildTitle(id: Ident) {
  const parts = [
    "Carte Pokémon",
    id.name,
    cardRef(id),
    id.set_name,
    FINISH_LABEL[id.finish] ?? "",
    id.edition === "1st" ? "Édition 1" : "",
    LANG_SHORT[id.language] ?? "",
  ].filter(Boolean);
  let title = parts.join(" ");
  if (title.length > 80) title = title.replace("Carte Pokémon", "Pokémon");
  if (title.length > 80) title = parts.filter((p) => p !== id.set_name).join(" ").replace("Carte Pokémon", "Pokémon");
  return title.slice(0, 80).trim();
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

export function buildDescription(id: Ident, condition: string, notes: string) {
  const rows = [
    ["Carte", id.name],
    ["Numéro", cardRef(id)],
    ["Extension", id.set_name],
    ["Langue", LANG_LABEL[id.language] ?? id.language],
    ["Finition", FINISH_ASPECT[id.finish] ?? ""],
    id.rarity ? ["Rareté", id.rarity] : null,
    id.edition === "1st" ? ["Édition", "Édition 1"] : null,
    ["État", CONDITION_LABEL[condition] ?? condition],
  ].filter(Boolean) as string[][];
  return `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">
<h2>${esc(buildTitle(id))}</h2>
<table>${rows.map(([k, v]) => `<tr><td><b>${esc(k)}</b></td><td>${esc(v)}</td></tr>`).join("")}</table>
${notes ? `<p><b>Défauts visibles :</b> ${esc(notes)}</p>` : ""}
<p>Carte authentique, photographiée recto (et verso si présent). La carte envoyée est celle des photos.</p>
<p><b>Envoi soigné :</b> sleeve + toploader rigide, enveloppe à bulles. Expédition sous 48 h ouvrées avec suivi.</p>
<p>Achats groupés possibles : contactez-moi avant de payer pour combiner les frais de port.</p>
</div>`;
}

export function buildAspects(id: Ident) {
  const a: Record<string, string[]> = {
    "Jeu": ["Pokémon JCC"],
    "Personnage": [id.name_en && id.language !== "FR" ? id.name_en : id.name],
    "Extension": [id.set_name],
    "Numéro de carte": [cardRef(id)],
    "Langue": [LANG_LABEL[id.language] ?? "Autre"],
    "Finition": [FINISH_ASPECT[id.finish] ?? "Normale"],
    "Fabricant": ["The Pokémon Company"],
    "Type de carte": [id.card_type === "trainer" ? "Dresseur" : id.card_type === "energy" ? "Énergie" : "Pokémon"],
    "Gradée": ["Non"],
  };
  if (id.rarity) a["Rareté"] = [id.rarity];
  if (id.edition === "1st") a["Caractéristiques"] = ["1ère édition"];
  return a;
}

/** Publie (ou republie) une carte sur eBay.fr. Retourne l'id de l'annonce. */
export async function publishCard(db: SupabaseClient, card: any, settings: any) {
  const missing = ["payment_policy", "return_policy", "policy_lettre", "category_id", "location_key"]
    .filter((k) => !settings[k]);
  if (missing.length) throw new HttpError(400, `Réglages incomplets : ${missing.join(", ")}`);
  if (!card.price || !card.title) throw new HttpError(400, "Prix ou titre manquant");

  const token = await userToken(db);
  const ident = card.ident as Ident;
  const sku = card.sku ?? `PKM-${card.id.slice(0, 8)}`;
  const images = [photoUrl(card.photo_front)];
  if (card.photo_back) images.push(photoUrl(card.photo_back));

  await ebay(token, "PUT", `/sell/inventory/v1/inventory_item/${encodeURIComponent(sku)}`, {
    availability: { shipToLocationAvailability: { quantity: 1 } },
    condition: "USED_VERY_GOOD",
    conditionDescriptors: [{ name: "40001", values: [CONDITION_DESCRIPTOR[card.condition] ?? "400010"] }],
    product: {
      title: card.title,
      description: card.description,
      aspects: buildAspects(ident),
      imageUrls: images,
    },
  });

  const price = Number(card.price);
  const fulfillment = price >= Number(settings.colissimo_threshold) && settings.policy_colissimo
    ? settings.policy_colissimo
    : settings.policy_lettre;
  const money = (v: number) => ({ value: (Math.round(v * 100) / 100).toFixed(2), currency: "EUR" });
  const offer = {
    sku,
    marketplaceId: MARKETPLACE,
    format: "FIXED_PRICE",
    availableQuantity: 1,
    categoryId: settings.category_id,
    listingDescription: card.description,
    merchantLocationKey: settings.location_key,
    pricingSummary: { price: money(price) },
    listingPolicies: {
      fulfillmentPolicyId: fulfillment,
      paymentPolicyId: settings.payment_policy,
      returnPolicyId: settings.return_policy,
      bestOfferTerms: price >= 3
        ? {
          bestOfferEnabled: true,
          autoAcceptPrice: money(price * Number(settings.best_offer_accept)),
          autoDeclinePrice: money(price * Number(settings.best_offer_decline)),
        }
        : { bestOfferEnabled: false },
    },
  };

  let offerId = card.offer_id as string | null;
  if (offerId) {
    await ebay(token, "PUT", `/sell/inventory/v1/offer/${offerId}`, offer);
  } else {
    try {
      const created = await ebay(token, "POST", `/sell/inventory/v1/offer`, offer);
      offerId = created.offerId;
    } catch (e: any) {
      // L'offre existe déjà pour ce SKU : on la récupère et on la met à jour
      const existing = await ebay(token, "GET", `/sell/inventory/v1/offer?sku=${encodeURIComponent(sku)}&marketplace_id=${MARKETPLACE}`);
      offerId = existing?.offers?.[0]?.offerId;
      if (!offerId) throw e;
      await ebay(token, "PUT", `/sell/inventory/v1/offer/${offerId}`, offer);
    }
  }

  await db.from("cards").update({ sku, offer_id: offerId }).eq("id", card.id);
  const pub = await ebay(token, "POST", `/sell/inventory/v1/offer/${offerId}/publish`, {});
  return { sku, offerId, listingId: pub.listingId as string };
}
