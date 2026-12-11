import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const C = window.CONFIG;
const sb = createClient(C.SUPABASE_URL, C.SUPABASE_KEY);
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const eur = (n) => n == null ? "—" : Number(n).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const photoUrl = (p) => p ? `${C.SUPABASE_URL}/storage/v1/object/public/photos/${p}` : "";

const LANGS = { FR: "Français", EN: "Anglais", JP: "Japonais", DE: "Allemand", IT: "Italien", ES: "Espagnol", PT: "Portugais", KO: "Coréen", ZH: "Chinois", other: "Autre" };
const FINISH = { normal: "Normale", reverse: "Reverse", holo: "Holo" };
const CONDITIONS = { near_mint: "Proche du neuf", excellent: "Excellent", very_good: "Très bon état", poor: "Usée" };
const STATUS = {
  uploaded: ["En file", ""], processing: ["Analyse…", "warn"], review: ["À revoir", "warn"], ready: ["Prête", "ok"],
  lot: ["Lot", ""], publishing: ["Publication…", "warn"], online: ["En ligne", "ok"], sold: ["Vendue", "ok"],
  ended: ["Terminée", ""], error: ["Erreur", "err"],
};

let cards = [];
let settings = null;
let session = null; // session photo en cours
let pendingFront = null; // mode recto+verso : recto en attente du verso

// ---------- Utilitaires ----------
function toast(msg, isErr = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast" + (isErr ? " err" : "");
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.hidden = true), isErr ? 6000 : 3000);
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
const queue = { running: 0, ids: new Set() };

function enqueue(id) {
  queue.ids.add(id);
  pump();
}

async function pump() {
  updateBadge();
  while (queue.running < C.CONCURRENCY && queue.ids.size) {
    const id = queue.ids.values().next().value;
    queue.ids.delete(id);
    queue.running++;
    updateBadge();
    call("process-card", { card_id: id })
      .catch((e) => toast(`Carte non traitée : ${e.message}`, true))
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

/** Quand plus aucune carte n'est en revue dans une session, publie celles en attente. */
let publishingReady = false;
async function maybePublishReady() {
  if (publishingReady) return;
  publishingReady = true;
  try {
    const { data } = await sb.from("cards").select("id, session_id, status").in("status", ["ready", "review"]);
    const reviewSessions = new Set((data ?? []).filter((c) => c.status === "review").map((c) => c.session_id));
    for (const c of (data ?? []).filter((c) => c.status === "ready" && !reviewSessions.has(c.session_id))) {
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

// ---------- Photos ----------
async function ensureSession() {
  if (session) return session;
  const label = new Date().toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
  const { data, error } = await sb.from("sessions").insert({ label }).select().single();
  if (error) throw error;
  session = data;
  localStorage.setItem("session", JSON.stringify(session));
  renderSession();
  return session;
}

async function handleFiles(files) {
  const withBack = $("#with-back").checked;
  for (const file of files) {
    try {
      await ensureSession();
      const path = await uploadPhoto(file);
      if (withBack && !pendingFront) {
        pendingFront = path;
        renderCaptureLabel();
        continue;
      }
      const row = withBack ? { photo_front: pendingFront, photo_back: path } : { photo_front: path };
      pendingFront = null;
      renderCaptureLabel();
      const { data, error } = await sb.from("cards").insert({ ...row, session_id: session.id }).select().single();
      if (error) throw error;
      enqueue(data.id);
    } catch (e) {
      toast(`Photo non envoyée : ${e.message}`, true);
    }
  }
}

function renderCaptureLabel() {
  $("#capture-label").textContent = pendingFront ? "Photographier le VERSO" : "Photographier une carte";
}

function renderSession() {
  const n = session ? cards.filter((c) => c.session_id === session.id).length : 0;
  $("#session-info").textContent = session ? `${session.label} · ${n} carte${n > 1 ? "s" : ""}` : "Aucune";
  $("#end-session").hidden = !session;
  const shots = session ? cards.filter((c) => c.session_id === session.id).slice(0, 12) : [];
  $("#last-shots").innerHTML = shots.map((c) => `
    <figure><img src="${photoUrl(c.photo_front)}" loading="lazy" alt="">
    <figcaption>${STATUS[c.status]?.[0] ?? c.status}</figcaption></figure>`).join("");
}

// ---------- À publier ----------
function reviewForm(c) {
  const i = c.ident ?? {};
  const opt = (map, v) => Object.entries(map).map(([k, l]) => `<option value="${k}" ${k === v ? "selected" : ""}>${l}</option>`).join("");
  const src = c.price_sources ?? {};
  const cm = src.cardmarket ? `Cardmarket ${eur(src.cardmarket.trend ?? src.cardmarket.avg30)}` : "Cardmarket —";
  const eb = src.ebay?.count ? `eBay ${eur(src.ebay.median)} (${src.ebay.count} annonces)` : "eBay —";
  return `
  <div class="review" data-id="${c.id}">
    ${c.error ? `<div class="notice">${esc(c.error)}</div>` : ""}
    <div class="photos">
      <img src="${photoUrl(c.photo_front)}" alt="Recto">
      ${c.photo_back ? `<img src="${photoUrl(c.photo_back)}" alt="Verso">` : ""}
    </div>
    <div class="stack">
      <label class="field"><span>Nom</span><input name="name" value="${esc(i.name)}"></label>
      <div class="grid2">
        <label class="field"><span>Numéro</span><input name="number" value="${esc(i.number)}"></label>
        <label class="field"><span>Total extension</span><input name="set_total" value="${esc(i.set_total)}"></label>
      </div>
      <label class="field"><span>Extension</span><input name="set_name" value="${esc(i.set_name)}"></label>
      <div class="grid2">
        <label class="field"><span>Langue</span><select name="language">${opt(LANGS, i.language)}</select></label>
        <label class="field"><span>Finition</span><select name="finish">${opt(FINISH, i.finish)}</select></label>
      </div>
      <label class="field"><span>État</span><select name="condition">${opt(CONDITIONS, c.condition)}</select></label>
      <label class="field"><span>Titre de l'annonce</span><input name="title" maxlength="80" value="${esc(c.title)}"></label>
      <label class="field"><span>Prix (€)</span><input name="price" type="number" step="0.01" min="0.99" value="${c.price ?? ""}"></label>
    </div>
    <div class="range">Fourchette <b>${eur(c.price_low)}</b> · <b>${eur(c.price_mid)}</b> · <b>${eur(c.price_high)}</b><br>${cm} · ${eb}</div>
    <div class="row">
      <button class="btn primary" data-act="publish">Publier</button>
      <button class="btn ghost" data-act="lot">Mettre en lot</button>
    </div>
  </div>`;
}

function cardRow(c, actions = "") {
  const [label, cls] = STATUS[c.status] ?? [c.status, ""];
  return `
  <div class="card" data-id="${c.id}">
    <img src="${photoUrl(c.photo_front)}" loading="lazy" alt="">
    <div class="info">
      <div class="title">${esc(c.title ?? "Carte en cours d'analyse")}</div>
      <div class="meta"><span class="pill ${cls}">${label}</span> ${c.price ? `<span class="price">${eur(c.price)}</span>` : ""}</div>
      ${c.status === "error" && c.error ? `<div class="err">${esc(c.error)}</div>` : ""}
      ${actions ? `<div class="actions">${actions}</div>` : ""}
    </div>
  </div>`;
}

function renderPublier() {
  const by = (s) => cards.filter((c) => s.includes(c.status));
  const review = by(["review"]).slice().reverse();
  const errors = by(["error"]);
  const working = by(["uploaded", "processing", "publishing"]);
  const ready = by(["ready"]);
  const lots = by(["lot"]);
  const n = review.length + errors.length;
  const dot = $("#tab-count-publier");
  dot.hidden = n === 0;
  dot.textContent = n;

  let html = "";
  if (review.length) html += `<h2>À revoir (${review.length})</h2>` + review.map(reviewForm).join("");
  if (errors.length) html += `<h2>Erreurs (${errors.length})</h2>` + errors.map((c) => cardRow(c,
    `<button class="btn small" data-act="retry">Relancer</button>${c.ident ? `<button class="btn small ghost" data-act="toreview">Revoir</button>` : ""}<button class="btn small danger" data-act="delete">Supprimer</button>`)).join("");
  if (working.length) html += `<h2>En cours (${working.length})</h2>` + working.map((c) => cardRow(c)).join("");
  if (ready.length) html += `<h2>Prêtes, publiées après la revue (${ready.length})</h2>` + ready.map((c) => cardRow(c)).join("");
  if (lots.length) html += `<h2>Pour les lots (${lots.length})</h2><p class="muted small">Cartes sous ${eur(settings?.lot_threshold ?? 2)}. Les lots automatiques arrivent en V2.</p>` + lots.map((c) => cardRow(c,
    `<button class="btn small ghost" data-act="toreview">Vendre à l'unité</button>`)).join("");
  $("#publier-list").innerHTML = html || `<div class="empty">Rien à publier. Va prendre des photos !</div>`;
}

async function onPublierClick(e) {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const box = btn.closest("[data-id]");
  const id = box.dataset.id;
  const act = btn.dataset.act;
  btn.disabled = true;
  try {
    if (act === "publish" || act === "lot") {
      const f = (n) => box.querySelector(`[name="${n}"]`)?.value;
      const edits = {
        ident: { name: f("name"), number: f("number"), set_total: f("set_total") || null, set_name: f("set_name"), language: f("language"), finish: f("finish") },
        condition: f("condition"),
        title: f("title"),
        price: f("price") ? Number(f("price")) : null,
        to_lot: act === "lot",
      };
      if (act === "publish" && !edits.price) throw new Error("Indique un prix");
      await call("publish-card", { card_id: id, edits });
      toast(act === "lot" ? "Carte mise de côté pour un lot" : "Annonce publiée sur eBay");
      await maybePublishReady();
    } else if (act === "retry") {
      await sb.from("cards").update({ status: "uploaded", error: null }).eq("id", id);
      enqueue(id);
    } else if (act === "toreview") {
      await sb.from("cards").update({ status: "review", error: null }).eq("id", id);
    } else if (act === "delete") {
      if (!confirm("Supprimer cette carte de l'app ?")) return;
      const c = cards.find((x) => x.id === id);
      await sb.storage.from("photos").remove([c.photo_front, c.photo_back].filter(Boolean));
      await sb.from("cards").delete().eq("id", id);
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
  $("#online-stats").innerHTML = `
    <div class="stat"><b>${online.length}</b><span>en ligne</span></div>
    <div class="stat"><b>${eur(total)}</b><span>valeur affichée</span></div>
    <div class="stat"><b>${sold.length}</b><span>vendues</span></div>`;
  const days = (d) => d ? Math.floor((Date.now() - new Date(d)) / 864e5) : 0;
  const row = (c) => cardRow(c, `
    <span class="muted small">${c.views ?? 0} vues · ${days(c.published_at)} j</span>
    ${c.listing_id ? `<a class="btn small ghost" href="https://www.ebay.fr/itm/${c.listing_id}" target="_blank" rel="noopener">Voir sur eBay</a>` : ""}`);
  $("#online-list").innerHTML =
    (online.length ? online.map(row).join("") : `<div class="empty">Aucune annonce en ligne.</div>`) +
    (sold.length ? `<h2>Vendues (${sold.length})</h2>` + sold.map((c) => cardRow(c)).join("") : "");
}

// ---------- Réglages ----------
async function renderReglages() {
  await loadSettings();
  const { data: st } = await sb.from("ebay_status").select("*").maybeSingle();
  const s = settings ?? {};
  const connected = st?.connected;
  const sel = (name, list, value) => `<select name="${name}"><option value="">—</option>${(list ?? []).map((p) =>
    `<option value="${esc(p.id)}" ${p.id === value ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>`;
  const pol = renderReglages.policies;
  const cats = renderReglages.categories ?? (s.category_id ? [{ id: s.category_id, name: `Catégorie ${s.category_id}` }] : []);
  const fallback = (id) => id ? [{ id, name: id }] : [];

  $("#reglages").innerHTML = `
    <h2>Compte eBay</h2>
    <div class="panel row between">
      <div>${connected ? `<span class="pill ok">Connecté</span>` : `<span class="pill err">Non connecté</span>`}</div>
      <button class="btn ${connected ? "ghost" : "primary"} small" id="ebay-connect">${connected ? "Reconnecter" : "Connecter eBay"}</button>
    </div>

    <form id="settings-form">
      <h2>Politiques de vente</h2>
      <div class="panel stack">
        <button type="button" class="btn ghost small" id="load-policies">Charger mes politiques eBay</button>
        <label class="field"><span>Expédition · lettre suivie</span>${sel("policy_lettre", pol?.fulfillment ?? fallback(s.policy_lettre), s.policy_lettre)}</label>
        <label class="field"><span>Expédition · Colissimo signature (≥ seuil)</span>${sel("policy_colissimo", pol?.fulfillment ?? fallback(s.policy_colissimo), s.policy_colissimo)}</label>
        <label class="field"><span>Expédition · Mondial Relay (lots, V2)</span>${sel("policy_mondial_relay", pol?.fulfillment ?? fallback(s.policy_mondial_relay), s.policy_mondial_relay)}</label>
        <label class="field"><span>Paiement</span>${sel("payment_policy", pol?.payment ?? fallback(s.payment_policy), s.payment_policy)}</label>
        <label class="field"><span>Retours</span>${sel("return_policy", pol?.return ?? fallback(s.return_policy), s.return_policy)}</label>
      </div>

      <h2>Catégorie eBay</h2>
      <div class="panel stack">
        <div class="row"><input id="cat-q" placeholder="carte pokémon à l'unité"><button type="button" class="btn ghost small" id="load-cats">Chercher</button></div>
        <label class="field"><span>Catégorie des annonces</span>${sel("category_id", cats, s.category_id)}</label>
      </div>

      <h2>Adresse d'expédition</h2>
      <div class="panel stack">
        <div class="grid2">
          <label class="field"><span>Ville</span><input name="city" value="${esc(s.city)}"></label>
          <label class="field"><span>Code postal</span><input name="postal_code" value="${esc(s.postal_code)}"></label>
        </div>
        <div class="row between"><span class="muted small">${s.location_key ? "Adresse enregistrée sur eBay" : "Pas encore créée sur eBay"}</span>
        <button type="button" class="btn ghost small" id="create-location">Enregistrer sur eBay</button></div>
      </div>

      <h2>Règles</h2>
      <div class="panel stack">
        <label class="field"><span>Stratégie de prix</span><select name="strategy">
          <option value="rapide" ${s.strategy === "rapide" ? "selected" : ""}>Vente rapide</option>
          <option value="marche" ${s.strategy === "marche" ? "selected" : ""}>Prix du marché</option>
          <option value="max" ${s.strategy === "max" ? "selected" : ""}>Prix max</option></select></label>
        <div class="grid2">
          <label class="field"><span>Seuil lot (€)</span><input name="lot_threshold" type="number" step="0.5" value="${s.lot_threshold ?? 2}"></label>
          <label class="field"><span>Seuil Colissimo (€)</span><input name="colissimo_threshold" type="number" step="1" value="${s.colissimo_threshold ?? 50}"></label>
          <label class="field"><span>Revue par session</span><input name="review_count" type="number" min="0" value="${s.review_count ?? 5}"></label>
          <label class="field"><span>Offre acceptée dès (%)</span><input name="best_offer_accept" type="number" min="50" max="100" value="${Math.round((s.best_offer_accept ?? 0.9) * 100)}"></label>
          <label class="field"><span>Offre refusée sous (%)</span><input name="best_offer_decline" type="number" min="0" max="100" value="${Math.round((s.best_offer_decline ?? 0.75) * 100)}"></label>
        </div>
      </div>
      <button class="btn primary block" type="submit">Enregistrer</button>
    </form>
    <button class="btn danger block" id="logout">Se déconnecter</button>`;
}

async function onReglagesClick(e) {
  const t = e.target.closest("button");
  if (!t) return;
  try {
    if (t.id === "ebay-connect") {
      const { url } = await call("ebay-auth");
      location.href = url;
    } else if (t.id === "load-policies") {
      t.disabled = true;
      renderReglages.policies = await call("ebay-setup", { action: "policies" });
      await renderReglages();
      toast("Politiques chargées");
    } else if (t.id === "load-cats") {
      t.disabled = true;
      const { categories } = await call("ebay-setup", { action: "categories", q: $("#cat-q").value });
      renderReglages.categories = categories;
      await renderReglages();
    } else if (t.id === "create-location") {
      await saveSettings();
      await call("ebay-setup", { action: "location" });
      toast("Adresse enregistrée sur eBay");
      await renderReglages();
    } else if (t.id === "logout") {
      await sb.auth.signOut();
      location.reload();
    }
  } catch (err) {
    toast(err.message, true);
    t.disabled = false;
  }
}

async function saveSettings() {
  const fd = new FormData($("#settings-form"));
  const v = Object.fromEntries(fd.entries());
  for (const k of ["lot_threshold", "colissimo_threshold", "review_count"]) v[k] = Number(v[k]);
  v.best_offer_accept = Number(v.best_offer_accept) / 100;
  v.best_offer_decline = Number(v.best_offer_decline) / 100;
  for (const k of Object.keys(v)) if (v[k] === "") v[k] = null;
  const { error } = await sb.from("settings").update(v).eq("id", 1);
  if (error) throw error;
  await loadSettings();
}

// ---------- Navigation ----------
const TITLES = { photos: "Photos", publier: "À publier", enligne: "En ligne", reglages: "Réglages" };
function route() {
  const [tab, query] = (location.hash.slice(1) || "photos").split("?");
  const name = TITLES[tab] ? tab : "photos";
  for (const k of Object.keys(TITLES)) $(`#view-${k}`).hidden = k !== name;
  document.querySelectorAll(".tabs a").forEach((a) => a.classList.toggle("active", a.dataset.tab === name));
  $("#view-title").textContent = TITLES[name];
  if (name === "reglages") {
    renderReglages();
    const p = new URLSearchParams(query);
    if (p.get("ebay") === "ok") toast("Compte eBay connecté");
    if (p.get("ebay") === "erreur") toast("Connexion eBay échouée, réessaie", true);
  }
  render();
}

function render() {
  renderSession();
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
  // Reprend les cartes restées en file (app fermée pendant l'analyse)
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
  if (error) $("#login-msg").textContent = error.message;
  else start();
});
$("#signup").addEventListener("click", async () => {
  const fd = new FormData($("#login-form"));
  if (!fd.get("email") || String(fd.get("password")).length < 8) {
    $("#login-msg").textContent = "Remplis l'e-mail et un mot de passe de 8 caractères minimum, puis clique sur Créer le compte.";
    return;
  }
  const { data, error } = await sb.auth.signUp({ email: fd.get("email"), password: fd.get("password"), options: { emailRedirectTo: location.origin + location.pathname } });
  $("#login-msg").textContent = error ? error.message : data.session ? "Compte créé." : "Compte créé : confirme ton e-mail puis connecte-toi.";
  if (data?.session) start();
});

$("#cam").addEventListener("change", async (e) => { await handleFiles([...e.target.files]); e.target.value = ""; });
$("#gallery").addEventListener("change", async (e) => {
  if ($("#with-back").checked && e.target.files.length % 2) toast("Mode recto + verso : sélectionne les photos par paires (recto puis verso)", true);
  await handleFiles([...e.target.files]);
  e.target.value = "";
});
$("#with-back").addEventListener("change", () => { pendingFront = null; renderCaptureLabel(); });
$("#end-session").addEventListener("click", () => {
  session = null; pendingFront = null;
  localStorage.removeItem("session");
  renderSession(); renderCaptureLabel();
  toast("Session terminée");
});
$("#publier-list").addEventListener("click", onPublierClick);
$("#reglages").addEventListener("click", onReglagesClick);
$("#reglages").addEventListener("submit", async (e) => {
  e.preventDefault();
  try { await saveSettings(); toast("Réglages enregistrés"); } catch (err) { toast(err.message, true); }
});
$("#sync").addEventListener("click", async (e) => {
  e.target.disabled = true;
  try {
    const r = await call("ebay-sync");
    toast(r.skipped ?? `${r.online} annonces synchronisées, ${r.sold} vendue(s)`);
  } catch (err) { toast(err.message, true); }
  e.target.disabled = false;
});
window.addEventListener("hashchange", route);

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");

const { data: { session: authSession } } = await sb.auth.getSession();
if (authSession) start(); else showLogin();
