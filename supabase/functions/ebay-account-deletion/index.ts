import { env } from "../_shared/common.ts";

// Notifications « Marketplace Account Deletion » exigées par eBay pour activer les clés de production.
// L'app ne stocke aucune donnée d'acheteur en V1 : on accuse simplement réception.
Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === "GET") {
    const challenge = url.searchParams.get("challenge_code") ?? "";
    const endpoint = Deno.env.get("EBAY_DELETION_ENDPOINT") || `${env("SUPABASE_URL")}/functions/v1/ebay-account-deletion`;
    const token = env("EBAY_VERIFICATION_TOKEN");
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(challenge + token + endpoint));
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    return new Response(JSON.stringify({ challengeResponse: hex }), {
      headers: { "Content-Type": "application/json" },
    });
  }
  await req.text();
  return new Response(null, { status: 204 });
});
