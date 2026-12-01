// Vercel Cron (todo dia 11:00 UTC = 08:00 de Brasília): avisa por e-mail quando restam 5 dias de crédito e quando acaba.
// Usa a chave de serviço do Supabase (somente no servidor da Vercel) e o Resend para enviar.
const DAY = 864e5;
const fmt = (t) => new Date(t).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

export function buildMail(email, days, expira, env) {
  const nome = env.COMPANY_NAME || "SaborGestão";
  const sup = env.SUPPORT_CONTACT || `${nome}${env.COMPANY_PHONE ? " (" + env.COMPANY_PHONE + ")" : ""}`;
  const subject = days > 0 ? `Seu acesso ao GestFin termina em ${days} ${days === 1 ? "dia" : "dias"}` : "Seu crédito de acesso ao GestFin terminou";
  const corpo = days > 0
    ? `<p>Olá!</p><p>O crédito de acesso do login <b>${email}</b> ao GestFin termina em <b>${days} ${days === 1 ? "dia" : "dias"}</b> (${fmt(expira)}).</p><p>Para continuar sem interrupção, fale com ${sup} e renove o seu acesso.</p>`
    : `<p>Olá!</p><p>O crédito de acesso do login <b>${email}</b> terminou em ${fmt(expira)} e o acesso foi suspenso. Para reativar, fale com ${sup}.</p>`;
  const link = env.APP_URL ? `<p><a href="${env.APP_URL}">Abrir o GestFin</a></p>` : "";
  return { subject, html: `<div style="font-family:Arial,sans-serif;max-width:520px">${corpo}${link}<p style="color:#666;font-size:12px">${nome} · GestFin</p></div>` };
}

export async function processNotices({ fetch, env, now = Date.now() }) {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").replace(/\/+$/, "");
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY na Vercel");
  const H = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const pr = await fetch(`${url}/rest/v1/profiles?select=user_id,ativo,credito_expira_em,credito_avisos&credito_expira_em=not.is.null&ativo=eq.true`, { headers: H });
  if (!pr.ok) throw new Error("Falha ao ler perfis: " + pr.status);
  const profiles = await pr.json();
  const ur = await fetch(`${url}/auth/v1/admin/users?per_page=1000`, { headers: H });
  if (!ur.ok) throw new Error("Falha ao ler usuários: " + ur.status);
  const emails = new Map(((await ur.json()).users || []).map((u) => [u.id, u.email]));
  let sent = 0, skipped = 0;
  for (const p of profiles) {
    const exp = new Date(p.credito_expira_em).getTime(), days = Math.max(0, Math.ceil((exp - now) / DAY));
    const key5 = days > 0 && days <= 5 ? "n5" : days === 0 ? "n0" : null;
    const avisos = p.credito_avisos || {};
    const email = emails.get(p.user_id);
    if (!key5 || !email || avisos[key5] === p.credito_expira_em) continue;
    if (!env.RESEND_API_KEY || !env.MAIL_FROM) { skipped++; continue; }
    const m = buildMail(email, days, exp, env);
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: env.MAIL_FROM, to: [email], subject: m.subject, html: m.html }) });
    if (!r.ok) { skipped++; continue; }
    await fetch(`${url}/rest/v1/profiles?user_id=eq.${p.user_id}`, { method: "PATCH", headers: H, body: JSON.stringify({ credito_avisos: { ...avisos, [key5]: p.credito_expira_em } }) });
    sent++;
  }
  return { sent, skipped };
}

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: "unauthorized" });
  try { return res.status(200).json(await processNotices({ fetch, env: process.env })); }
  catch (e) { console.error(e); return res.status(500).json({ error: String(e.message || e) }); }
}
