const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Methode nicht erlaubt." }, 405);

  try {
    const body = await req.json();
    // Simple honeypot. Human visitors leave this field empty.
    if (typeof body.website === "string" && body.website.length > 0) return json({ ok: true });
    const pdfBase64 = body.pdfBase64;
    if (typeof pdfBase64 !== "string" || pdfBase64.length < 100 || pdfBase64.length > 6_000_000) {
      return json({ error: "Die PDF-Datei fehlt oder ist zu groß." }, 400);
    }
    const applicantName = String(body.applicantName || "Mitgliedsantrag").slice(0, 120);
    const applicantEmail = String(body.applicantEmail || "").slice(0, 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(applicantEmail)) return json({ error: "Bitte eine gültige E-Mail-Adresse angeben." }, 400);

    const resendKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("FROM_EMAIL");
    if (!resendKey || !fromEmail) return json({ error: "Der E-Mail-Versand ist noch nicht eingerichtet. Bitte kontaktiere den Vorstand." }, 503);

    const send = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: `Mesumer Frauengilde <${fromEmail}>`,
        to: ["info@mesumer-frauengilde.de"],
        reply_to: applicantEmail,
        subject: `Digitaler Mitgliedsantrag – ${applicantName}`,
        text: `Ein neuer digitaler Mitgliedsantrag wurde über die App eingereicht.\n\nName: ${applicantName}\nE-Mail: ${applicantEmail}\n\nDie unterschriebene Beitrittserklärung befindet sich im PDF-Anhang.`,
        attachments: [{ filename: "Mitgliedsantrag-Mesumer-Frauengilde.pdf", content: pdfBase64 }],
      }),
    });
    if (!send.ok) {
      // Do not expose provider details or personal data to the public client.
      return json({ error: "Der E-Mail-Dienst konnte den Antrag gerade nicht zustellen. Bitte später erneut versuchen." }, 502);
    }
    return json({ ok: true });
  } catch (_error) {
    return json({ error: "Der Antrag konnte nicht verarbeitet werden. Bitte später erneut versuchen." }, 400);
  }
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
