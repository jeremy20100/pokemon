import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const C = window.CONFIG;
const sb = createClient(C.SUPABASE_URL, C.SUPABASE_KEY);
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const eur = (n) => n == null ? "—" : Number(n).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const plural = (n, w) => `${n} ${w}${n > 1 ? "s" : ""}`;
const photoUrl = (p) => p ? `${C.SUPABASE_URL}/storage/v1/object/public/photos/${p}` : "";

const LANGS = { FR: "Français", EN: "Anglais", JP: "Japonais", DE: "Allemand", IT: "Italien", ES: "Espagnol", PT: "Portugais", KO: "Coréen", ZH: "Chinois", other: "Autre langue" };
const FINISH = { normal: "Normale", reverse: "Reverse", holo: "Holo" };
const CONDITIONS = { near_mint: "Proche du neuf", excellent: "Excellent", very_good: "Très bon état", poor: "Usée" };
const STATUS = {
  uploaded: "En attente", processing: "Analyse en cours", need_back: "Verso à photographier", review: "À vérifier", ready: "Publiée après vérification",
  lot: "Pour un lot", publishing: "Publication en cours", online: "En ligne", sold: "Vendue", ended: "Terminée", error: "Erreur",
};

// ---------- Icônes (traits) ----------
const P = {
  camera: '<path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h1.8l1.4-2h6.6l1.4 2h1.8A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><circle cx="12" cy="13" r="3.8"/>',
  images: '<rect x="3" y="5" width="14" height="14" rx="2.5"/><path d="M7 3h11.5A2.5 2.5 0 0 1 21 5.5V17"/><path d="m3 16 4-4 4 4 2-2 4 4"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.7 2.7L16 9.8"/>',
  flip: '<rect x="4" y="3" width="10" height="14" rx="2"/><path d="M10 21h8a2 2 0 0 0 2-2V9"/><path d="m17 6 3 3 3-3" transform="translate(-3 0)"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  arrow: '<path d="m9 6 6 6-6 6"/>',
  go: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  card: '<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><rect x="7.5" y="5.5" width="9" height="7" rx="1"/><path d="M8 15.5h8M8 18h5"/>',
  stack: '<rect x="7" y="3" width="12" height="16" rx="2"/><path d="M4 7v12a2 2 0 0 0 2 2h9"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
};
const icon = (n, cls = "") => `<i class="ic ${cls}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${P[n] ?? ""}</svg></i>`;
document.querySelectorAll("[data-ic]").forEach((el) => (el.outerHTML = icon(el.dataset.ic)));

// ---------- Erreurs, toujours en français ----------
const EBAY_CODES = {
  25001: "eBay est indisponible, réessaie dans un moment",
  25003: "Prix refusé par eBay",
  25004: "Quantité refusée par eBay",
  25005: "Catégorie eBay invalide (Réglages)",
  25007: "Politique d'expédition invalide (Réglages)",
  25008: "Politique de paiement invalide (Réglages)",
  25009: "Politique de retour invalide (Réglages)",
  25013: "Adresse d'expédition eBay manquante (Réglages)",
  25014: "Photos refusées par eBay",
  25015: "Photo inaccessible pour eBay",
  25021: "État de la carte refusé par eBay",
};
function fr(raw) {
  const m = String(raw ?? "");
  const rules = [
    [/Invalid login credentials/i, "E-mail ou mot de passe incorrect"],
    [/Email not confirmed/i, "E-mail pas encore confirmé"],
    [/already registered|already been registered/i, "Ce compte existe déjà, connecte-toi"],
    [/Signups? (not allowed|is disabled)/i, "Les inscriptions sont fermées"],
    [/Anonymous sign-ins are disabled/i, "Remplis l'e-mail et le mot de passe"],
    [/after (\d+) seconds?/i, (x) => `Patiente ${x[1]} secondes avant de réessayer`],
    [/Password should be at least/i, "Mot de passe trop court (8 caractères minimum)"],
    [/Unable to validate email|invalid email/i, "Adresse e-mail invalide"],
    [/rate limit/i, "Trop de tentatives, réessaie dans quelques minutes"],
    [/Failed to fetch|NetworkError|Load failed|network/i, "Pas de connexion internet"],
    [/JWT|Session invalide|Non connecté|not authenticated/i, "Session expirée, reconnecte-toi"],
    [/row-level security|permission denied/i, "Accès refusé, reconnecte-toi"],
    [/too large|maximum allowed size/i, "Photo trop lourde"],
    [/duplicate key/i, "Déjà enregistré"],
    [/Failed to send a request|FunctionsFetchError/i, "Serveur injoignable"],
    [/non-2xx/i, "Le serveur a renvoyé une erreur"],
    [/Secret manquant : (\w+)/, (x) => `Clé manquante dans Supabase : ${x[1]}`],
    [/eBay OAuth/i, "Connexion eBay expirée, reconnecte ton compte (Réglages)"],
    [/^IA :/, "L'IA n'a pas pu analyser la photo, relance la carte"],
    [/item specific ([^.]+?) is missing/i, (x) => `eBay demande une caractéristique manquante : ${x[1]}`],
  ];
  for (const [re, out] of rules) {
    const x = m.match(re);
    if (x) return typeof out === "function" ? out(x) : out;
  }
  if (/^eBay /.test(m)) {
    const code = (m.match(/\b(25\d{3})\b/) ?? [])[1];
    return EBAY_CODES[code] ?? `eBay a refusé l'annonce${code ? ` (code ${code})` : ""}`;
  }
  // Message déjà en français (écrit par l'app) : on le garde
  if (/[éèàçêù]|\b(carte|prix|réglages|manquant|introuvable|incertaine|gradée)\b/i.test(m)) return m;
  return "Une erreur est survenue, réessaie";
}

// ---------- État ----------
let cards = [];
let settings = null;
let session = null;
let pendingFront = null;
let backTarget = null; // carte dont on photographie le verso
let withBack = localStorage.getItem("withBack") === "1";

function toast(msg, isErr = false) {
  const t = $("#toast");
  t.textContent = isErr ? fr(msg) : msg;
  t.className = "toast" + (isErr ? " err" : "");
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.hidden = true), isErr ? 6000 : 2500);
}

async function call(fn, body = {}) {
  const { data, error } = await sb.functions.invoke(fn, { body });
  if (error) {
    let msg = error.message;
    try { msg = (await error.context.json()).error ?? msg; } catch { /* ignore */ }
    throw new Error(msg);
  }
  return data;
}

/** Redimensionne (1600 px max) et convertit en WebP dans le navigateur. */
async function toWebp(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, C.PHOTO_MAX_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = new OffscreenCanvas(w, h);
  canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return await canvas.convertToBlob({ type: "image/webp", quality: C.PHOTO_QUALITY });
}

async function uploadPhoto(file) {
  const blob = await toWebp(file);
  const path = `${session.id}/${crypto.randomUUID()}.webp`;
  const { error } = await sb.storage.from("photos").upload(path, blob, { contentType: "image/webp", cacheControl: "31536000" });
  if (error) throw error;
  return path;
}

// ---------- File de traitement ----------
const queue = { running: 0, ids: new Map() }; // id → reprise après ajout du verso

function enqueue(id, resume = false) {
  queue.ids.set(id, resume);
  pump();
}

function pump() {
  updateBadge();
  while (queue.running < C.CONCURRENCY && queue.ids.size) {
    const [id, resume] = queue.ids.entries().next().value;
    queue.ids.delete(id);
    queue.running++;
    updateBadge();
    call("process-card", { card_id: id, resume })
      .catch((e) => toast(e.message, true))
      .finally(async () => {
        queue.running--;
        await maybePublishReady();
        pump();
      });
  }
}

function updateBadge() {
  const n = queue.running + queue.ids.size;
  const b = $("#queue-badge");
  b.hidden = n === 0;
  b.textContent = `${n} en analyse`;
}

let publishingReady = false;
async function maybePublishReady() {
  if (publishingReady) return;
  publishingReady = true;
  try {
    const { data } = await sb.from("cards").select("id, session_id, status").in("status", ["ready", "review"]);
    const waiting = new Set((data ?? []).filter((c) => c.status === "review").map((c) => c.session_id));
    for (const c of (data ?? []).filter((c) => c.status === "ready" && !waiting.has(c.session_id))) {
      try { await call("publish-card", { card_id: c.id }); } catch (e) { toast(e.message, true); }
    }
  } finally {
    publishingReady = false;
  }
}

// ---------- Données ----------
async function loadCards() {
  const { data, error } = await sb.from("cards").select("*").order("created_at", { ascending: false }).limit(2000);
  if (error) return toast(error.message, true);
  cards = data;
  render();
}

async function loadSettings() {
  const { data } = await sb.from("settings").select("*").eq("id", 1).single();
  settings = data;
}

function subscribe() {
  sb.channel("cards").on("postgres_changes", { event: "*", schema: "public", table: "cards" }, (p) => {
    if (p.eventType === "DELETE") cards = cards.filter((c) => c.id !== p.old.id);
    else {
      const i = cards.findIndex((c) => c.id === p.new.id);
      if (i >= 0) cards[i] = p.new; else cards.unshift(p.new);
    }
    render();
  }).subscribe();
}

async function deleteCard(id) {
  if (!confirm("Supprimer cette carte ?")) return;
  const c = cards.find((x) => x.id === id);
  if (!c) return;
  queue.ids.delete(id);
  await sb.storage.from("photos").remove([c.photo_front, c.photo_back].filter(Boolean));
  const { error } = await sb.from("cards").delete().eq("id", id);
  if (error) return toast(error.message, true);
  cards = cards.filter((x) => x.id !== id);
  render();
  toast("Carte supprimée");
}

// ---------- Photos ----------
async function ensureSession() {
  if (session) return session;
  const label = new Date().toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
  const { data, error } = await sb.from("sessions").insert({ label }).select().single();
  if (error) throw error;
  session = data;
  localStorage.setItem("session", JSON.stringify(session));
  return session;
}

async function handleFiles(files) {
  if (backTarget) {
    const id = backTarget;
    backTarget = null;
    try {
      await ensureSession();
      const path = await uploadPhoto(files[0]);
      const { error } = await sb.from("cards").update({ photo_back: path, status: "uploaded" }).eq("id", id);
      if (error) throw error;
      enqueue(id, true);
    } catch (e) { toast(e.message, true); }
    renderPhotos();
    return;
  }
  for (const file of files) {
    try {
      await ensureSession();
      const path = await uploadPhoto(file);
      if (withBack && !pendingFront) {
        pendingFront = path;
        renderPhotos();
        continue;
      }
      const row = withBack ? { photo_front: pendingFront, photo_back: path } : { photo_front: path };
      pendingFront = null;
      const { data, error } = await sb.from("cards").insert({ ...row, session_id: session.id }).select().single();
      if (error) throw error;
      enqueue(data.id);
    } catch (e) {
      toast(e.message, true);
    }
  }
  renderPhotos();
}

// ---------- Blocs d'interface ----------
const pageHead = (title, sub = "") => `
  <div class="phead">
    <div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ""}</div>
    <span class="mark" aria-hidden="true"><i></i><i></i></span>
  </div>`;
const statRow = (items) => `<div class="stats">${items.map((s) => `
  <div class="stat">${icon(s.ic)}<b>${s.num}</b><span>${s.label}</span></div>`).join("")}</div>`;
const cta = (label, act, ic = "go", attrs = "") => `
  <button class="cta" data-act="${act}" ${attrs.includes("type=") ? attrs : `type="button" ${attrs}`}><span>${label}</span><i class="cta-ic">${icon(ic)}</i></button>`;
const sectionHead = (label, link = "") => `<div class="shead"><h2>${label}</h2>${link}</div>`;

// ---------- Photos ----------
function renderPhotos() {
  const mine = session ? cards.filter((c) => c.session_id === session.id) : [];
  const busy = cards.filter((c) => ["uploaded", "processing", "publishing"].includes(c.status)).length;
  const toCheck = cards.filter((c) => c.status === "review" || c.status === "error").length;
  const needBack = cards.filter((c) => c.status === "need_back");

  $("#view-photos").innerHTML = `
    ${pageHead("Photos", pendingFront ? "Maintenant, le verso de la carte." : "Une photo par carte, l'app fait le reste.")}
    ${statRow([
      { ic: "card", num: mine.length, label: "Cette session" },
      { ic: "refresh", num: busy, label: "En analyse" },
      { ic: "pencil", num: toCheck, label: "À vérifier" },
    ])}

    ${cta(pendingFront ? "Photographier le verso" : "Photographier une carte", "cam", "camera")}

    <div class="list">
      <button class="row" data-act="gallery">${icon("images")}<span class="grow">Importer depuis la galerie</span>${icon("arrow", "chev")}</button>
      <button class="row" data-act="back">${icon("flip")}<span class="grow">Photo du verso</span><span class="val">${withBack ? "Toujours" : `Dès ${eur(settings?.verso_threshold ?? 10)}`}</span>${icon("arrow", "chev")}</button>
      ${toCheck ? `<a class="row" href="#publier">${icon("pencil")}<span class="grow">${plural(toCheck, "carte")} à vérifier</span>${icon("arrow", "chev")}</a>` : ""}
    </div>

    ${needBack.length ? sectionHead("Verso demandé") + needBack.map((c) => `
      <button class="card-row" data-act="back-of" data-id="${c.id}">
        <img src="${photoUrl(c.photo_front)}" alt="">
        <span class="grow"><b>${esc(c.ident?.name ?? "Carte")}</b><small>Carte à ${eur(c.price)} : ajoute le verso</small></span>
        ${icon("camera", "chev")}
      </button>`).join("") : ""}

    ${mine.length ? sectionHead("Cette session", `<button class="more" data-act="end">Terminer</button>`) +
      `<div class="thumbs">${mine.slice(0, 16).map((c) =>
        `<button class="thumb" data-act="del" data-id="${c.id}" aria-label="Supprimer"><img src="${photoUrl(c.photo_front)}" loading="lazy" alt="" class="${["uploaded", "processing"].includes(c.status) ? "wait" : ""}">${icon("trash", "del")}</button>`).join("")}</div>` : ""}`;
}

function onPhotosClick(e) {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const act = b.dataset.act;
  if (act === "cam") $("#cam").click();
  if (act === "del") { deleteCard(b.dataset.id); return; }
  if (act === "back-of") { backTarget = b.dataset.id; $("#cam").click(); }
  if (act === "gallery") $("#gallery").click();
  if (act === "back") {
    withBack = !withBack;
    pendingFront = null;
    localStorage.setItem("withBack", withBack ? "1" : "0");
    renderPhotos();
  }
  if (act === "end") {
    session = null;
    pendingFront = null;
    localStorage.removeItem("session");
    renderPhotos();
    toast("Session terminée");
  }
}

// ---------- À publier ----------
function reviewForm(c) {
  const i = c.ident ?? {};
  const priceTxt = c.price != null ? Number(c.price).toFixed(2).replace(".", ",") : "";
  const opt = (map, v) => Object.entries(map).map(([k, l]) => `<option value="${k}" ${k === v ? "selected" : ""}>${l}</option>`).join("");
  const src = c.price_sources ?? {};
  const refs = [
    src.cardmarket && (src.cardmarket.trend ?? src.cardmarket.avg30) ? `Cardmarket ${eur(src.cardmarket.trend ?? src.cardmarket.avg30)}` : "",
    src.ebay?.count ? `eBay ${eur(src.ebay.median)}` : "",
  ].filter(Boolean).join(" · ");
  return `
  <div class="review" data-id="${c.id}">
    <div class="pricecard">
      <img src="${photoUrl(c.photo_front)}" data-front="${photoUrl(c.photo_front)}" data-back="${photoUrl(c.photo_back)}" data-act="flip" alt="">
      <div class="grow">
        <span class="k">Prix de vente</span>
        <div class="eur"><input name="price" type="text" inputmode="decimal" value="${priceTxt}" placeholder="0,00" aria-label="Prix" style="width:${Math.max(3, priceTxt.length) * 0.6}em"><span>€</span></div>
        ${c.price_mid ? `<span class="k">${eur(c.price_low)} – ${eur(c.price_high)}</span>` : ""}
        ${refs ? `<span class="k">${refs}</span>` : ""}
      </div>
    </div>
    ${c.error ? `<p class="note">${esc(fr(c.error))}</p>` : ""}
    <div class="fields">
      <input name="name" value="${esc(i.name)}" placeholder="Nom de la carte" aria-label="Nom">
      <input name="set_name" value="${esc(i.set_name)}" placeholder="Extension" aria-label="Extension">
      <div class="duo">
        <input name="number" value="${esc(i.number)}" placeholder="Numéro" aria-label="Numéro">
        <input name="set_total" value="${esc(i.set_total)}" placeholder="Total" aria-label="Total de l'extension">
      </div>
      <div class="duo">
        <select name="language" aria-label="Langue">${opt(LANGS, i.language)}</select>
        <select name="finish" aria-label="Finition">${opt(FINISH, i.finish)}</select>
      </div>
      <select name="condition" aria-label="État">${opt(CONDITIONS, c.condition)}</select>
      <input name="title" maxlength="80" value="${esc(c.title)}" placeholder="Titre de l'annonce" aria-label="Titre">
    </div>
    <div class="actions">
      ${cta("Publier", "publish")}
      <button class="more" data-act="lot">Lot</button>
      <button class="sq" data-act="delete" aria-label="Supprimer">${icon("trash")}</button>
    </div>
  </div>`;
}

function item(c, { meta, right = "", acts = "" } = {}) {
  return `
  <div class="card-row" data-id="${c.id}">
    <img src="${photoUrl(c.photo_front)}" loading="lazy" alt="">
    <span class="grow">
      <b>${esc(c.ident?.name ?? c.title ?? "Carte")}</b>
      <small class="${c.status === "error" ? "err" : ""}">${esc(meta ?? STATUS[c.status] ?? "")}</small>
    </span>
    ${right}
    ${acts ? `<span class="acts">${acts}</span>` : ""}
  </div>`;
}
const roundBtn = (act, ic, label) => `<button class="sq" data-act="${act}" aria-label="${label}" title="${label}">${icon(ic)}</button>`;

function renderPublier() {
  const by = (s) => cards.filter((c) => s.includes(c.status));
  const review = by(["review"]).slice().reverse();
  const errors = by(["error"]);
  const working = by(["uploaded", "processing", "publishing", "need_back"]);
  const ready = by(["ready"]);
  const lots = by(["lot"]);

  const n = review.length + errors.length;
  const badge = $("#tab-count");
  badge.hidden = n === 0;
  badge.textContent = n;

  let html = pageHead("À publier", review.length ? "Vérifie ces cartes, les suivantes partiront toutes seules." : "Rien à vérifier pour l'instant.");
  html += statRow([
    { ic: "pencil", num: review.length, label: "À vérifier" },
    { ic: "refresh", num: working.length + ready.length, label: "En cours" },
    { ic: "stack", num: lots.length, label: "Pour les lots" },
  ]);

  html += review.map(reviewForm).join("");
  if (errors.length) html += sectionHead("Erreurs") + errors.map((c) =>
    item(c, { meta: fr(c.error), acts: roundBtn("retry", "refresh", "Relancer") + (c.ident ? roundBtn("toreview", "pencil", "Vérifier") : "") + roundBtn("delete", "trash", "Supprimer") })).join("");
  const del = roundBtn("delete", "trash", "Supprimer");
  if (working.length) html += sectionHead("En cours") + working.map((c) => item(c, { acts: del })).join("");
  if (ready.length) html += sectionHead("Partent après ta vérification") + ready.map((c) =>
    item(c, { right: `<span class="price">${eur(c.price)}</span>`, acts: del })).join("");
  if (lots.length) html += sectionHead(`Lots · moins de ${eur(settings?.lot_threshold ?? 2)}`) + lots.map((c) =>
    item(c, { meta: eur(c.price), acts: roundBtn("toreview", "pencil", "Vendre à l'unité") + del })).join("");

  $("#view-publier").innerHTML = html;
}

async function onPublierClick(e) {
  const btn = e.target.closest("[data-act]");
  if (!btn) return;
  const act = btn.dataset.act;
  const box = btn.closest("[data-id]");
  const id = box?.dataset.id;

  if (act === "flip") {
    if (!btn.dataset.back || btn.dataset.back === "") return;
    btn.src = btn.src === btn.dataset.front ? btn.dataset.back : btn.dataset.front;
    return;
  }
  btn.disabled = true;
  try {
    if (act === "publish" || act === "lot") {
      const f = (n) => box.querySelector(`[name="${n}"]`)?.value;
      const edits = {
        ident: { name: f("name"), number: f("number"), set_total: f("set_total") || null, set_name: f("set_name"), language: f("language"), finish: f("finish") },
        condition: f("condition"),
        title: f("title"),
        price: f("price") ? Number(String(f("price")).replace(",", ".").replace(/[^\d.]/g, "")) : null,
        to_lot: act === "lot",
      };
      if (act === "publish" && !edits.price) throw new Error("Indique un prix");
      await call("publish-card", { card_id: id, edits });
      toast(act === "lot" ? "Mise de côté pour un lot" : "Publiée sur eBay");
      await maybePublishReady();
    } else if (act === "retry") {
      await sb.from("cards").update({ status: "uploaded", error: null }).eq("id", id);
      enqueue(id);
    } else if (act === "toreview") {
      await sb.from("cards").update({ status: "review", error: null }).eq("id", id);
    } else if (act === "delete") {
      await deleteCard(id);
    }
  } catch (err) {
    toast(err.message, true);
  } finally {
    btn.disabled = false;
  }
}

// ---------- En ligne ----------
function renderEnLigne() {
  const online = cards.filter((c) => c.status === "online");
  const sold = cards.filter((c) => c.status === "sold");
  const total = online.reduce((s, c) => s + Number(c.price ?? 0), 0);
  const views = online.reduce((s, c) => s + Number(c.views ?? 0), 0);
  const soldTotal = sold.reduce((s, c) => s + Number(c.price ?? 0), 0);
  const days = (d) => d ? Math.max(0, Math.floor((Date.now() - new Date(d)) / 864e5)) : 0;
  const date = (d) => d ? new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : "";

  $("#view-enligne").innerHTML = `
    ${pageHead("En ligne", "Tes annonces eBay, mises à jour toutes les heures.")}
    <div class="hl">
      <div class="hl-ic">${icon("tag")}</div>
      <div class="grow"><span class="k">Valeur en ligne</span><b>${eur(total)}</b><span class="k">${plural(online.length, "annonce")}</span></div>
      <div class="hl-side"><span class="k">Déjà vendu</span><b>${eur(soldTotal)}</b><span class="k">${plural(sold.length, "carte")}</span></div>
    </div>
    ${statRow([
      { ic: "tag", num: online.length, label: "Annonces" },
      { ic: "eye", num: views, label: "Vues" },
      { ic: "check", num: sold.length, label: "Vendues" },
    ])}

    ${sectionHead("Annonces", `<button class="more" data-act="sync">Synchroniser</button>`)}
    ${online.length ? online.map((c) => `
      <a class="card-row" href="${c.listing_id ? `https://www.ebay.fr/itm/${c.listing_id}` : "#enligne"}" target="_blank" rel="noopener">
        <img src="${photoUrl(c.photo_front)}" loading="lazy" alt="">
        <span class="grow"><b>${esc(c.ident?.name ?? c.title ?? "Carte")}</b><small>${c.views ?? 0} vues · depuis ${days(c.published_at)} j</small></span>
        <span class="price">${eur(c.price)}</span>${icon("arrow", "chev")}
      </a>`).join("") : `<p class="empty">Aucune annonce en ligne.</p>`}

    ${sold.length ? sectionHead("Vendues") + sold.map((c) => `
      <div class="card-row">
        <img src="${photoUrl(c.photo_front)}" loading="lazy" alt="">
        <span class="grow"><b>${esc(c.ident?.name ?? c.title ?? "Carte")}</b><small>${date(c.updated_at)}</small></span>
        <span class="price ok">${eur(c.price)}</span>
      </div>`).join("") : ""}`;
}

async function onEnLigneClick(e) {
  const b = e.target.closest("[data-act='sync']");
  if (!b) return;
  b.disabled = true;
  try {
    const r = await call("ebay-sync");
    toast(r.skipped ? "Connecte d'abord ton compte eBay" : `${plural(r.online, "annonce")} à jour`);
  } catch (err) { toast(err.message, true); }
  b.disabled = false;
}

// ---------- Réglages ----------
let policies = null;
let categories = null;

async function renderReglages() {
  await loadSettings();
  const { data: st } = await sb.from("ebay_status").select("*").maybeSingle();
  const s = settings ?? {};
  const sel = (name, list, value, empty) => {
    const items = list ?? (value ? [{ id: value, name: value }] : []);
    return `<label class="row field">${empty}<select name="${name}" aria-label="${empty}"><option value="">À choisir</option>${items.map((p) =>
      `<option value="${esc(p.id)}" ${p.id === value ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>`;
  };
  const cats = categories ?? (s.category_id ? [{ id: s.category_id, name: s.category_id }] : null);
  const chip = (v, l) => `<button type="button" class="chip ${s.strategy === v ? "on" : ""}" data-strategy="${v}">${l}</button>`;
  const num = (name, label, value, unit) => `<label class="row field">${label}<span class="numwrap"><input name="${name}" type="number" inputmode="decimal" value="${value}">${unit}</span></label>`;

  $("#view-reglages").innerHTML = `
    ${pageHead("Réglages", "Ton compte eBay et tes règles de vente.")}

    <div class="hl ${st?.connected ? "" : "off"}">
      <div class="hl-ic">${icon(st?.connected ? "check" : "tag")}</div>
      <div class="grow"><span class="k">Compte eBay</span><b>${st?.connected ? "Connecté" : "Non connecté"}</b></div>
    </div>
    ${cta(st?.connected ? "Reconnecter eBay" : "Connecter eBay", "connect")}

    <form id="settings-form">
      <input type="hidden" name="strategy" value="${esc(s.strategy ?? "marche")}">

      ${sectionHead("Politiques de vente", `<button type="button" class="more" data-act="policies">Charger</button>`)}
      <div class="list">
        ${sel("policy_lettre", policies?.fulfillment, s.policy_lettre, "Lettre suivie")}
        ${sel("policy_colissimo", policies?.fulfillment, s.policy_colissimo, "Colissimo")}
        ${sel("policy_mondial_relay", policies?.fulfillment, s.policy_mondial_relay, "Mondial Relay")}
        ${sel("payment_policy", policies?.payment, s.payment_policy, "Paiement")}
        ${sel("return_policy", policies?.return, s.return_policy, "Retours")}
      </div>

      ${sectionHead("Catégorie")}
      <div class="list">
        <div class="row"><input id="cat-q" class="bare" placeholder="carte pokémon à l'unité"><button type="button" class="sq" data-act="cats" aria-label="Chercher">${icon("arrow")}</button></div>
        ${cats ? sel("category_id", cats, s.category_id, "Catégorie") : ""}
      </div>

      ${sectionHead("Expédition depuis", `<button type="button" class="more" data-act="location">${s.location_key ? "Mettre à jour" : "Enregistrer"}</button>`)}
      <div class="list">
        <label class="row field">Ville<input name="city" class="bare right" value="${esc(s.city)}" placeholder="Ville"></label>
        <label class="row field">Code postal<input name="postal_code" class="bare right" value="${esc(s.postal_code)}" placeholder="73000" inputmode="numeric"></label>
      </div>

      ${sectionHead("Prix")}
      <div class="chips">${chip("rapide", "Vente rapide")}${chip("marche", "Prix du marché")}${chip("max", "Prix max")}</div>
      <div class="list">
        ${num("lot_threshold", "En lot sous", s.lot_threshold ?? 2, "€")}
        ${num("verso_threshold", "Verso demandé dès", s.verso_threshold ?? 10, "€")}
        ${num("colissimo_threshold", "Colissimo dès", s.colissimo_threshold ?? 50, "€")}
        ${num("best_offer_accept", "Offre acceptée dès", Math.round((s.best_offer_accept ?? 0.9) * 100), "%")}
        ${num("best_offer_decline", "Offre refusée sous", Math.round((s.best_offer_decline ?? 0.75) * 100), "%")}
        ${num("review_count", "Vérifications par session", s.review_count ?? 5, "")}
      </div>

      ${cta("Enregistrer", "save", "check", 'type="submit"')}
    </form>
    <p class="center"><button class="more danger" data-act="logout">Se déconnecter</button></p>`;
}

async function onReglagesClick(e) {
  const chipEl = e.target.closest("[data-strategy]");
  if (chipEl) {
    $("#settings-form [name=strategy]").value = chipEl.dataset.strategy;
    document.querySelectorAll("[data-strategy]").forEach((c) => c.classList.toggle("on", c === chipEl));
    return;
  }
  const t = e.target.closest("[data-act]");
  if (!t || t.dataset.act === "save") return;
  t.disabled = true;
  try {
    const act = t.dataset.act;
    if (act === "connect") {
      const { url } = await call("ebay-auth");
      location.href = url;
      return;
    }
    if (act === "policies") {
      policies = await call("ebay-setup", { action: "policies" });
      await renderReglages();
      toast("Politiques chargées");
    } else if (act === "cats") {
      ({ categories } = await call("ebay-setup", { action: "categories", q: $("#cat-q").value }));
      await renderReglages();
    } else if (act === "location") {
      await saveSettings();
      await call("ebay-setup", { action: "location" });
      toast("Adresse enregistrée sur eBay");
      await renderReglages();
    } else if (act === "logout") {
      await sb.auth.signOut();
      location.reload();
    }
  } catch (err) {
    toast(err.message, true);
  }
  t.disabled = false;
}

async function saveSettings() {
  const v = Object.fromEntries(new FormData($("#settings-form")).entries());
  for (const k of ["lot_threshold", "verso_threshold", "colissimo_threshold", "review_count"]) v[k] = Number(v[k]);
  v.best_offer_accept = Number(v.best_offer_accept) / 100;
  v.best_offer_decline = Number(v.best_offer_decline) / 100;
  for (const k of Object.keys(v)) if (v[k] === "") v[k] = null;
  const { error } = await sb.from("settings").update(v).eq("id", 1);
  if (error) throw error;
  await loadSettings();
}

// ---------- Navigation ----------
const TABS = ["photos", "publier", "enligne", "reglages"];
function route() {
  const [tab, query] = (location.hash.slice(1) || "photos").split("?");
  const name = TABS.includes(tab) ? tab : "photos";
  for (const k of TABS) $(`#view-${k}`).hidden = k !== name;
  document.querySelectorAll(".tabs a").forEach((a) => a.classList.toggle("active", a.dataset.tab === name));
  window.scrollTo(0, 0);
  if (name === "reglages") {
    renderReglages();
    const p = new URLSearchParams(query);
    if (p.get("ebay") === "ok") toast("Compte eBay connecté");
    if (p.get("ebay") === "erreur") toast("Connexion eBay échouée, réessaie", true);
  }
  render();
}

function render() {
  renderPhotos();
  renderPublier();
  renderEnLigne();
}

// ---------- Démarrage ----------
async function start() {
  $("#view-login").hidden = true;
  $("#shell").hidden = false;
  try { session = JSON.parse(localStorage.getItem("session")); } catch { session = null; }
  await loadSettings();
  await loadCards();
  subscribe();
  route();
  cards.filter((c) => c.status === "uploaded").forEach((c) => enqueue(c.id));
}

function showLogin() {
  $("#shell").hidden = true;
  $("#view-login").hidden = false;
}

$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const { error } = await sb.auth.signInWithPassword({ email: fd.get("email"), password: fd.get("password") });
  if (error) $("#login-msg").textContent = fr(error.message);
  else start();
});
$("#signup").addEventListener("click", async () => {
  const fd = new FormData($("#login-form"));
  if (!fd.get("email") || String(fd.get("password")).length < 8) {
    $("#login-msg").textContent = "Remplis l'e-mail et un mot de passe de 8 caractères minimum.";
    return;
  }
  const { data, error } = await sb.auth.signUp({ email: fd.get("email"), password: fd.get("password"), options: { emailRedirectTo: location.origin + location.pathname } });
  $("#login-msg").textContent = error ? fr(error.message) : data.session ? "Compte créé" : "Compte créé : confirme ton e-mail puis connecte-toi";
  if (data?.session) start();
});

$("#cam").addEventListener("change", async (e) => { const f = [...e.target.files]; e.target.value = ""; await handleFiles(f); });
$("#gallery").addEventListener("change", async (e) => {
  const f = [...e.target.files];
  e.target.value = "";
  if (withBack && f.length % 2) toast("Avec le verso activé, sélectionne les photos par paires : recto puis verso", true);
  await handleFiles(f);
});
$("#view-photos").addEventListener("click", onPhotosClick);
$("#view-publier").addEventListener("click", onPublierClick);
$("#view-publier").addEventListener("input", (e) => {
  if (e.target.name === "price") e.target.style.width = `${Math.max(3, e.target.value.length) * 0.6}em`;
});
$("#view-enligne").addEventListener("click", onEnLigneClick);
$("#view-reglages").addEventListener("click", onReglagesClick);
$("#view-reglages").addEventListener("submit", async (e) => {
  e.preventDefault();
  try { await saveSettings(); toast("Enregistré"); } catch (err) { toast(err.message, true); }
});
window.addEventListener("hashchange", route);

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");

const { data: { session: authSession } } = await sb.auth.getSession();
if (authSession) start(); else showLogin();
