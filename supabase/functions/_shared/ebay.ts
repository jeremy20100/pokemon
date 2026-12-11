import { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { env, HttpError } from "./common.ts";

export const API = "https://api.ebay.com";
export const MARKETPLACE = "EBAY_FR";

export const USER_SCOPES = [
  "https://api.ebay.com/oauth/api_scope",
  "https://api.ebay.com/oauth/api_scope/sell.inventory",
  "https://api.ebay.com/oauth/api_scope/sell.account",
  "https://api.ebay.com/oauth/api_scope/sell.fulfillment",
  "https://api.ebay.com/oauth/api_scope/sell.analytics.readonly",
  "https://api.ebay.com/oauth/api_scope/sell.finances",
  "https://api.ebay.com/oauth/api_scope/sell.marketing",
].join(" ");

function basic() {
  return "Basic " + btoa(`${env("EBAY_CLIENT_ID")}:${env("EBAY_CLIENT_SECRET")}`);
}

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch(`${API}/identity/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: basic(), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
  });
  const data = await res.json();
  if (!res.ok) throw new HttpError(502, `eBay OAuth : ${data.error_description ?? data.error ?? res.status}`);
  return data;
}

export function consentUrl(state: string) {
  const p = new URLSearchParams({
    client_id: env("EBAY_CLIENT_ID"),
    redirect_uri: env("EBAY_RUNAME"),
    response_type: "code",
    scope: USER_SCOPES,
    state,
  });
  return `https://auth.ebay.com/oauth2/authorize?${p}`;
}

export async function exchangeCode(db: SupabaseClient, code: string) {
  const t = await tokenRequest({
    grant_type: "authorization_code",
    code,
    redirect_uri: env("EBAY_RUNAME"),
  });
  const now = Date.now();
  await db.from("ebay_tokens").upsert({
    id: 1,
    refresh_token: t.refresh_token,
    refresh_expires_at: new Date(now + t.refresh_token_expires_in * 1000).toISOString(),
    access_token: t.access_token,
    access_expires_at: new Date(now + t.expires_in * 1000).toISOString(),
    oauth_state: null,
    updated_at: new Date().toISOString(),
  });
}

/** Jeton utilisateur (ton compte vendeur), rafraîchi si besoin. */
export async function userToken(db: SupabaseClient): Promise<string> {
  const { data } = await db.from("ebay_tokens").select("*").eq("id", 1).maybeSingle();
  if (!data?.refresh_token) throw new HttpError(400, "Compte eBay non connecté (Réglages → Connecter eBay)");
  if (data.access_token && new Date(data.access_expires_at).getTime() - Date.now() > 120_000) {
    return data.access_token;
  }
  const t = await tokenRequest({
    grant_type: "refresh_token",
    refresh_token: data.refresh_token,
    scope: USER_SCOPES,
  });
  await db.from("ebay_tokens").update({
    access_token: t.access_token,
    access_expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  }).eq("id", 1);
  return t.access_token;
}

let appTokenCache: { token: string; exp: number } | null = null;

/** Jeton application (recherche publique, taxonomie). */
export async function appToken(): Promise<string> {
  if (appTokenCache && appTokenCache.exp - Date.now() > 120_000) return appTokenCache.token;
  const t = await tokenRequest({
    grant_type: "client_credentials",
    scope: "https://api.ebay.com/oauth/api_scope",
  });
  appTokenCache = { token: t.access_token, exp: Date.now() + t.expires_in * 1000 };
  return t.access_token;
}

export async function ebay(
  token: string,
  method: string,
  path: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {},
) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "Content-Language": "fr-FR",
      "Accept-Language": "fr-FR",
      "X-EBAY-C-MARKETPLACE-ID": MARKETPLACE,
      ...extraHeaders,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const errs = data?.errors ?? data?.warnings;
    const msg = Array.isArray(errs)
      ? errs.map((e: any) => `${e.errorId ?? ""} ${e.longMessage ?? e.message ?? ""}`.trim()).join(" | ")
      : `${res.status} ${text.slice(0, 300)}`;
    const err = new HttpError(502, `eBay ${method} ${path.split("?")[0]} : ${msg}`) as HttpError & { ebay?: any; httpStatus?: number };
    err.ebay = data;
    err.httpStatus = res.status;
    throw err;
  }
  return data;
}
