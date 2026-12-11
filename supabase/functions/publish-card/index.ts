import { admin, getSettings, handle, HttpError, json, requireUser } from "../_shared/common.ts";
import { buildDescription, buildTitle, publishCard } from "../_shared/listing.ts";

// Publie une carte après revue. Les champs modifiés sont enregistrés comme corrections
// (l'IA s'en sert ensuite). edits : { price?, title?, condition?, ident?: {...} }
Deno.serve(handle(async (req) => {
  const db = admin();
  await requireUser(req, db);
  const { card_id, edits = {} } = await req.json();
  if (!card_id) throw new HttpError(400, "card_id manquant");

  const { data: card, error } = await db.from("cards").select("*").eq("id", card_id).single();
  if (error || !card) throw new HttpError(404, "Carte introuvable");
  const settings = await getSettings(db);

  const corrections: { card_id: string; field: string; before: string | null; after: string | null }[] = [];
  const ident = { ...(card.ident ?? {}) };
  for (const [k, v] of Object.entries(edits.ident ?? {})) {
    if (String(ident[k] ?? "") !== String(v ?? "")) {
      corrections.push({ card_id, field: k, before: ident[k] == null ? null : String(ident[k]), after: v == null ? null : String(v) });
      ident[k] = v;
    }
  }
  const next: Record<string, unknown> = { ident, reviewed_at: new Date().toISOString(), error: null };
  if (edits.condition && edits.condition !== card.condition) {
    corrections.push({ card_id, field: "condition", before: card.condition, after: edits.condition });
    next.condition = edits.condition;
  }
  if (edits.price != null && Number(edits.price) !== Number(card.price)) {
    corrections.push({ card_id, field: "price", before: String(card.price), after: String(edits.price) });
    next.price = Number(edits.price);
  }
  // Titre/description régénérés si l'identification a changé, sauf titre saisi à la main
  const condition = (next.condition ?? card.condition) as string;
  next.title = edits.title && edits.title !== card.title ? edits.title : (corrections.some((c) => c.field !== "price") ? buildTitle(ident) : card.title);
  if (edits.title && edits.title !== card.title) corrections.push({ card_id, field: "title", before: card.title, after: edits.title });
  next.description = buildDescription(ident, condition, ident.condition_notes ?? "");

  if (corrections.length) await db.from("corrections").insert(corrections);

  if (edits.to_lot) {
    await db.from("cards").update({ ...next, status: "lot" }).eq("id", card_id);
    return json({ ok: true, status: "lot" });
  }

  await db.from("cards").update({ ...next, status: "publishing" }).eq("id", card_id);
  try {
    const r = await publishCard(db, { ...card, ...next }, settings);
    await db.from("cards").update({
      status: "online", listing_id: r.listingId, published_at: new Date().toISOString(),
    }).eq("id", card_id);
    return json({ ok: true, status: "online", listing_id: r.listingId });
  } catch (e) {
    await db.from("cards").update({ status: "error", error: (e as Error).message }).eq("id", card_id);
    throw e;
  }
}));
