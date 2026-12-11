import { admin, getSettings, handle, HttpError, json, PHOTO_BUCKET, requireUser } from "../_shared/common.ts";
import { identifyCard, toBase64, type Ident } from "../_shared/identify.ts";
import { computePrice, ebayActive, findTcg } from "../_shared/pricing.ts";
import { buildDescription, buildTitle, publishCard } from "../_shared/listing.ts";

// Identifie une carte, calcule son prix, génère l'annonce, puis l'aiguille :
// lot (< seuil) · verso demandé (carte chère sans verso) · vérification (5 premières de la session)
// · en attente (vérification en cours) · publication directe.
// resume: true → la carte est déjà analysée (verso ajouté) : on reprend seulement l'aiguillage.
Deno.serve(handle(async (req) => {
  const db = admin();
  await requireUser(req, db);
  const { card_id, resume } = await req.json();
  if (!card_id) throw new HttpError(400, "Carte manquante");

  const { data: card, error } = await db.from("cards").select("*").eq("id", card_id).single();
  if (error || !card) throw new HttpError(404, "Carte introuvable");
  await db.from("cards").update({ status: "processing", error: null }).eq("id", card_id);

  try {
    const settings = await getSettings(db);
    let ident: Ident;
    let price: number | null;
    const update: Record<string, unknown> = {};

    if (resume && card.ident) {
      ident = card.ident;
      price = card.price;
    } else {
      // 1. Identification
      const images = [];
      for (const path of [card.photo_front, card.photo_back].filter(Boolean)) {
        const { data: blob, error: dlErr } = await db.storage.from(PHOTO_BUCKET).download(path);
        if (dlErr || !blob) throw new Error("Photo illisible");
        images.push({ data: toBase64(await blob.arrayBuffer()), mediaType: blob.type || "image/webp" });
      }
      const { data: corrections } = await db.from("corrections")
        .select("field, before, after").in("field", ["name", "number", "set_name", "language", "finish", "condition"])
        .order("created_at", { ascending: false }).limit(15);
      ident = await identifyCard(images, corrections ?? []);

      // 2. Prix
      const [tcg, active] = await Promise.all([findTcg(ident), ebayActive(ident, settings.category_id)]);
      const p = computePrice(tcg, active, settings.strategy);
      price = p?.price ?? null;

      const condition = ident.condition ?? "near_mint";
      Object.assign(update, {
        ident,
        confidence: ident.confidence,
        tcg_id: tcg?.id ?? null,
        price_low: p?.low ?? null,
        price_mid: p?.mid ?? null,
        price_high: p?.high ?? null,
        price,
        price_sources: { cardmarket: tcg, ebay: active },
        condition,
        title: buildTitle(ident),
        description: buildDescription(ident, condition, ident.condition_notes ?? ""),
      });
    }

    // 3. Aiguillage
    let status: string;
    let needsReview = card.needs_review ?? false;
    if (ident.is_graded) {
      status = "review"; needsReview = true; update.error = "Carte gradée : à vérifier";
    } else if (!price) {
      status = "review"; needsReview = true; update.error = "Prix introuvable : à saisir";
    } else if (price < Number(settings.lot_threshold)) {
      status = "lot";
    } else if (!card.photo_back && price >= Number(settings.verso_threshold ?? 10)) {
      status = "need_back";
    } else {
      const { count: reviewed } = await db.from("cards").select("id", { count: "exact", head: true })
        .eq("session_id", card.session_id).eq("needs_review", true).neq("id", card_id);
      if (!needsReview && (reviewed ?? 0) < settings.review_count) {
        status = "review"; needsReview = true;
      } else if (needsReview) {
        status = "review";
      } else if ((ident.confidence ?? 1) < 0.6) {
        status = "review"; update.error = "Identification incertaine";
      } else {
        const { count: pending } = await db.from("cards").select("id", { count: "exact", head: true })
          .eq("session_id", card.session_id).eq("status", "review");
        status = (pending ?? 0) > 0 ? "ready" : "publishing";
      }
    }
    update.status = status;
    update.needs_review = needsReview;
    await db.from("cards").update(update).eq("id", card_id);

    if (status === "publishing") {
      const r = await publishCard(db, { ...card, ...update }, settings);
      await db.from("cards").update({
        status: "online", listing_id: r.listingId, published_at: new Date().toISOString(),
      }).eq("id", card_id);
      status = "online";
    }
    return json({ ok: true, status });
  } catch (e) {
    await db.from("cards").update({ status: "error", error: (e as Error).message }).eq("id", card_id);
    throw e;
  }
}));
