import { admin, handle, HttpError, json, requireUser } from "../_shared/common.ts";
import { ebay, MARKETPLACE, userToken } from "../_shared/ebay.ts";

// Synchro des annonces en ligne : vues (Analytics) et ventes (Fulfillment).
// Appelée toutes les heures par pg_cron (x-cron-secret) ou depuis l'app.
Deno.serve(handle(async (req) => {
  const db = admin();
  const secret = req.headers.get("x-cron-secret");
  if (secret) {
    const { data: ok } = await db.rpc("check_cron_secret", { s: secret });
    if (!ok) throw new HttpError(401, "Secret invalide");
  } else {
    await requireUser(req, db);
  }

  const { data: tok } = await db.from("ebay_tokens").select("refresh_token").eq("id", 1).maybeSingle();
  if (!tok?.refresh_token) return json({ ok: true, skipped: "eBay non connecté" });
  const token = await userToken(db);

  const { data: online } = await db.from("cards").select("id, sku, listing_id, published_at")
    .eq("status", "online").not("listing_id", "is", null);
  const cards = online ?? [];
  let sold = 0, viewsUpdated = 0;

  // Ventes des 30 derniers jours
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const orders = await ebay(token, "GET",
    `/sell/fulfillment/v1/order?filter=${encodeURIComponent(`creationdate:[${since}..]`)}&limit=200`);
  const soldSkus = new Set<string>();
  for (const o of orders?.orders ?? []) {
    if (o.cancelStatus?.cancelState === "CANCELED") continue;
    for (const li of o.lineItems ?? []) if (li.sku) soldSkus.add(li.sku);
  }
  for (const c of cards) {
    if (c.sku && soldSkus.has(c.sku)) {
      await db.from("cards").update({ status: "sold" }).eq("id", c.id);
      sold++;
    }
  }

  // Vues par annonce (90 jours max, 200 annonces par appel)
  const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
  const end = new Date();
  const start = new Date(Date.now() - 89 * 864e5);
  for (let i = 0; i < cards.length; i += 200) {
    const batch = cards.slice(i, i + 200);
    const filter = `marketplace_ids:{${MARKETPLACE}},date_range:[${ymd(start)}..${ymd(end)}],listing_ids:{${batch.map((c) => c.listing_id).join("|")}}`;
    try {
      const r = await ebay(token, "GET",
        `/sell/analytics/v1/traffic_report?dimension=LISTING&metric=LISTING_VIEWS_TOTAL&filter=${encodeURIComponent(filter)}`);
      for (const rec of r?.records ?? []) {
        const listingId = rec.dimensionValues?.[0]?.value;
        const views = Number(rec.metricValues?.[0]?.value ?? 0);
        const card = batch.find((c) => c.listing_id === listingId);
        if (card) {
          await db.from("cards").update({ views }).eq("id", card.id);
          viewsUpdated++;
        }
      }
    } catch (e) {
      console.error("analytics", (e as Error).message);
    }
  }

  return json({ ok: true, online: cards.length, sold, viewsUpdated });
}));
