import { admin, getSettings, handle, HttpError, json, requireUser } from "../_shared/common.ts";
import { appToken, ebay, MARKETPLACE, userToken } from "../_shared/ebay.ts";

// Actions de configuration appelées depuis l'écran Réglages
Deno.serve(handle(async (req) => {
  const db = admin();
  await requireUser(req, db);
  const { action, q } = await req.json();

  if (action === "policies") {
    const token = await userToken(db);
    const [f, p, r] = await Promise.all([
      ebay(token, "GET", `/sell/account/v1/fulfillment_policy?marketplace_id=${MARKETPLACE}`),
      ebay(token, "GET", `/sell/account/v1/payment_policy?marketplace_id=${MARKETPLACE}`),
      ebay(token, "GET", `/sell/account/v1/return_policy?marketplace_id=${MARKETPLACE}`),
    ]);
    const pick = (list: any[], idKey: string) => (list ?? []).map((x) => ({ id: x[idKey], name: x.name }));
    return json({
      fulfillment: pick(f?.fulfillmentPolicies, "fulfillmentPolicyId"),
      payment: pick(p?.paymentPolicies, "paymentPolicyId"),
      return: pick(r?.returnPolicies, "returnPolicyId"),
    });
  }

  if (action === "categories") {
    const token = await appToken();
    const tree = await ebay(token, "GET", `/commerce/taxonomy/v1/get_default_category_tree_id?marketplace_id=${MARKETPLACE}`);
    const s = await ebay(token, "GET",
      `/commerce/taxonomy/v1/category_tree/${tree.categoryTreeId}/get_category_suggestions?q=${encodeURIComponent(q || "carte pokémon à l'unité")}`);
    return json({
      categories: (s?.categorySuggestions ?? []).map((c: any) => ({
        id: c.category.categoryId,
        name: [...(c.categoryTreeNodeAncestors ?? []).map((a: any) => a.categoryName).reverse(), c.category.categoryName].join(" › "),
      })),
    });
  }

  if (action === "location") {
    const s = await getSettings(db);
    if (!s.postal_code || !s.city) throw new HttpError(400, "Renseigne ville et code postal");
    const token = await userToken(db);
    const key = "domicile";
    try {
      await ebay(token, "POST", `/sell/inventory/v1/location/${key}`, {
        location: { address: { city: s.city, postalCode: s.postal_code, country: "FR" } },
        locationTypes: ["WAREHOUSE"],
        merchantLocationStatus: "ENABLED",
        name: "Domicile",
      });
    } catch (e: any) {
      if (e.httpStatus !== 409 && !/already exists|25803/i.test(e.message)) throw e;
    }
    await db.from("settings").update({ location_key: key }).eq("id", 1);
    return json({ ok: true, location_key: key });
  }

  throw new HttpError(400, "Action inconnue");
}));
