// Supabase Edge Function "email-alert": emails the pet's owners when a finder shares a location.
//
// The database calls this right after a new row is saved in found_locations (see supabase/email-alerts.sql),
// sending only the row's id. Everything else (where, which pet, who to email) is read from the database here,
// so a stranger who calls this address can't choose what is sent or to whom. Each location is emailed once.
//
// Secrets (Supabase dashboard → Edge Functions → Secrets):
//   GMAIL_USER          the alert address, e.g. muriel.location.alerts@gmail.com
//   GMAIL_APP_PASSWORD  the 16-character Google app password for that account
// Optional:
//   SITE_URL            the public page, default https://andriolas.github.io/MURIEL/
//   ALERT_TIMEZONE      for the time in the email, default America/Los_Angeles
// SUPABASE_URL and SUPABASE_SECRET_KEYS (or the older SUPABASE_SERVICE_ROLE_KEY) are provided by Supabase automatically.

import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6";

const env = (k: string, d = ""): string => (Deno.env.get(k) || d).trim();

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  let id = 0;
  try { id = Number((await req.json()).id); } catch { /* bad body */ }
  if (!Number.isSafeInteger(id) || id <= 0) return new Response("Missing id", { status: 400 });

  const user = env("GMAIL_USER"), pass = env("GMAIL_APP_PASSWORD").replace(/\s+/g, "");
  if (!user || !pass) {
    console.error("GMAIL_USER or GMAIL_APP_PASSWORD is not set");
    return new Response("Email not set up", { status: 500 });
  }

  // Prefer the project's secret key (SUPABASE_SECRET_KEYS, a JSON list like {"default": "sb_secret_..."});
  // fall back to the legacy service role key on older projects.
  let key = "";
  try {
    const keys = JSON.parse(env("SUPABASE_SECRET_KEYS", "{}"));
    key = keys.default || Object.values(keys)[0] || "";
  } catch { /* not set */ }
  key = key || env("SUPABASE_SERVICE_ROLE_KEY");
  if (!key) { console.error("No secret key available"); return new Response("Server key missing", { status: 500 }); }
  const db = createClient(env("SUPABASE_URL"), String(key), { auth: { persistSession: false } });

  // Claim the location: only a recent one that hasn't been emailed yet. Doing it in one update
  // means two calls for the same id can never both send.
  const recent = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { data: claimed, error: claimError } = await db.from("found_locations")
    .update({ emailed_at: new Date().toISOString() })
    .eq("id", id).is("emailed_at", null).gt("created_at", recent)
    .select("id, pet_id, lat, lon, accuracy, created_at");
  if (claimError) { console.error("Claim failed:", claimError.message); return new Response("Database error", { status: 500 }); }
  if (!claimed || !claimed.length) return new Response("Nothing to send", { status: 200 });
  const loc = claimed[0];

  const [{ data: pet }, { data: editors, error: edError }] = await Promise.all([
    db.from("pets").select("name, slug").eq("id", loc.pet_id).maybeSingle(),
    db.from("pet_editors").select("email").eq("pet_id", loc.pet_id),
  ]);
  const to = (editors || []).map((e: { email: string }) => e.email).filter(Boolean);
  if (edError || !to.length) {
    console.error("No owners to email:", edError ? edError.message : "list is empty");
    await db.from("found_locations").update({ emailed_at: null }).eq("id", id);
    return new Response("No recipients", { status: 500 });
  }

  const name = (pet && pet.name) || "Your pet";
  const first = name.split(/\s+/)[0];
  const map = `https://maps.google.com/?q=${loc.lat.toFixed(6)},${loc.lon.toFixed(6)}`;
  const site = env("SITE_URL", "https://andriolas.github.io/MURIEL/").replace(/\/?$/, "/");
  const ownerPage = site + "edit.html";
  const when = new Date(loc.created_at).toLocaleString("en-US", {
    timeZone: env("ALERT_TIMEZONE", "America/Los_Angeles"),
    weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
  });
  const accuracy = loc.accuracy != null ? `about ${Math.round(loc.accuracy)} m` : "unknown";

  const subject = `${name} Found!`;
  const text = [
    `Someone scanned ${first}'s tag and shared where they are.`,
    ``,
    `Map: ${map}`,
    `When: ${when}`,
    `Accurate to: ${accuracy}`,
    ``,
    `All shared locations: ${ownerPage}`,
  ].join("\n");
  const esc = (s: unknown): string => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" } as Record<string, string>)[c]);
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f5f5f5;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#1d2433">
<div style="max-width:480px;margin:0 auto;background:#fff;border-radius:16px;padding:24px">
  <h1 style="margin:0 0 8px;font-size:22px;color:#14306e">${esc(name)} was found!</h1>
  <p style="margin:0 0 20px;font-size:16px;line-height:1.45">Someone scanned ${esc(first)}'s tag and shared where they are.</p>
  <a href="${esc(map)}" style="display:block;background:#14306e;color:#fff;text-decoration:none;text-align:center;font-weight:700;font-size:16px;padding:14px;border-radius:10px">Open the map</a>
  <p style="margin:20px 0 0;font-size:15px;line-height:1.6"><b>When:</b> ${esc(when)}<br><b>Accurate to:</b> ${esc(accuracy)}</p>
  <p style="margin:16px 0 0;font-size:14px"><a href="${esc(ownerPage)}" style="color:#14306e">See all shared locations</a></p>
</div></body></html>`;

  try {
    const mail = nodemailer.createTransport({
      host: env("SMTP_HOST", "smtp.gmail.com"),
      port: Number(env("SMTP_PORT", "465")),   // Supabase blocks port 587, so use 465 (TLS from the start)
      secure: env("SMTP_PORT", "465") === "465",
      auth: { user, pass },
    });
    await mail.sendMail({
      from: `"${first} Found Alert" <${user}>`,   // same name as the contact card on the owner page
      to, subject, text, html,
      priority: "high",                     // sets X-Priority and Importance headers
    });
  } catch (e) {
    console.error("Sending failed:", e instanceof Error ? e.message : e);
    await db.from("found_locations").update({ emailed_at: null }).eq("id", id);   // so it can be retried
    return new Response("Sending failed", { status: 502 });
  }
  return new Response(`Emailed ${to.length}`, { status: 200 });
});
