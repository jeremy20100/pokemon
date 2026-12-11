import { admin, handle, json, requireUser } from "../_shared/common.ts";
import { consentUrl, exchangeCode } from "../_shared/ebay.ts";

// GET ?code=…&state=… : retour d'eBay après connexion (adresse « auth accepted » du RuName)
// POST : renvoie l'URL de connexion eBay (appelé depuis l'app)
Deno.serve(handle(async (req) => {
  const db = admin();
  const url = new URL(req.url);
  const appUrl = Deno.env.get("APP_URL") || "https://jeremy20100.github.io/pokemon/";

  if (req.method === "GET") {
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const { data } = await db.from("ebay_tokens").select("oauth_state").eq("id", 1).maybeSingle();
    if (!code || !state || state !== data?.oauth_state) {
      return Response.redirect(`${appUrl}#reglages?ebay=erreur`, 302);
    }
    await exchangeCode(db, code);
    return Response.redirect(`${appUrl}#reglages?ebay=ok`, 302);
  }

  await requireUser(req, db);
  const state = crypto.randomUUID();
  await db.from("ebay_tokens").upsert({ id: 1, oauth_state: state });
  return json({ url: consentUrl(state) });
}));
