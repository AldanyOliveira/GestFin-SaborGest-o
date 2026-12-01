import { describe, expect, it } from "vitest";
/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-ignore — função da Vercel (JavaScript)
import { processNotices } from "../../api/credit-notices.js";

const DAY = 864e5, now = Date.parse("2026-11-14T12:00:00Z");
function fakeFetch(profiles: any[]) {
  const mails: any[] = [], patches: any[] = [];
  const f = async (url: string, o: any = {}) => {
    const ok = (b: any) => ({ ok: true, status: 200, json: async () => b });
    if (url.includes("/rest/v1/profiles?select")) return ok(profiles);
    if (url.includes("/auth/v1/admin/users")) return ok({ users: profiles.map((p, i) => ({ id: p.user_id, email: `u${i}@x.com` })) });
    if (url.includes("resend.com")) { mails.push(JSON.parse(o.body)); return ok({}); }
    if (o.method === "PATCH") { patches.push(JSON.parse(o.body)); return ok({}); }
    throw new Error("url inesperada " + url);
  };
  return { f, mails, patches };
}
const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k", RESEND_API_KEY: "r", MAIL_FROM: "GestFin <a@b.com>" };
describe("aviso de crédito por e-mail", () => {
  it("avisa com 5 dias, avisa no fim, não repete e ignora quem tem muito crédito", async () => {
    const p = [
      { user_id: "a", credito_expira_em: new Date(now + 4.2 * DAY).toISOString(), credito_avisos: {} },
      { user_id: "b", credito_expira_em: new Date(now - 1 * DAY).toISOString(), credito_avisos: {} },
      { user_id: "c", credito_expira_em: new Date(now + 20 * DAY).toISOString(), credito_avisos: {} },
    ];
    const { f, mails, patches } = fakeFetch(p);
    const r = await processNotices({ fetch: f, env, now });
    expect(r.sent).toBe(2); expect(mails.map(m => m.subject)).toEqual(["Seu acesso ao GestFin termina em 5 dias", "Seu crédito de acesso ao GestFin terminou"]); expect(patches).toHaveLength(2);
    const again = fakeFetch(p.map((x, i) => ({ ...x, credito_avisos: i === 0 ? { n5: x.credito_expira_em } : i === 1 ? { n0: x.credito_expira_em } : {} })));
    expect((await processNotices({ fetch: again.f, env, now })).sent).toBe(0);
  });
  it("sem Resend configurado não quebra", async () => {
    const { f } = fakeFetch([{ user_id: "a", credito_expira_em: new Date(now + 3 * DAY).toISOString(), credito_avisos: {} }]);
    expect(await processNotices({ fetch: f, env: { ...env, RESEND_API_KEY: "" }, now })).toEqual({ sent: 0, skipped: 1 });
  });
});
