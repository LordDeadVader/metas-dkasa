// Edge Function "access-code": quem já está logado gera um código de 6 dígitos e um link de
// acesso para a outra pessoa da allowlist (ou para si mesmo, ex.: entrar pelo app instalado no iPhone).
// Assim ninguém depende do e-mail chegar. Usa a service role, que só existe no servidor.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const SITE_URL = 'https://lorddeadvader.github.io/metas-dkasa/';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
  const { data: u } = await userClient.auth.getUser();
  if (!u?.user) return json({ error: 'Faça login primeiro.' }, 401);
  const { data: member } = await userClient.from('members').select('id').eq('id', u.user.id).maybeSingle();
  if (!member) return json({ error: 'Você ainda não faz parte de uma casa.' }, 403);

  let body: { self?: boolean } = {};
  try {
    body = await req.json();
  } catch {
    /* corpo vazio = gerar para a outra pessoa */
  }

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: allowed, error: aErr } = await admin.from('allowed_emails').select('email, display_name');
  if (aErr) return json({ error: aErr.message }, 500);
  const mine = (u.user.email ?? '').toLowerCase();
  const target = body.self ? allowed?.find((a) => a.email === mine) : allowed?.find((a) => a.email !== mine);
  if (!target) return json({ error: 'Nenhum outro e-mail liberado na allowlist.' }, 404);

  const gen = () => admin.auth.admin.generateLink({ type: 'magiclink', email: target.email, options: { redirectTo: SITE_URL } });
  let { data, error } = await gen();
  if (error) {
    // 1º acesso: cria a conta já confirmada (a allowlist do banco continua valendo) e tenta de novo
    const created = await admin.auth.admin.createUser({ email: target.email, email_confirm: true });
    if (created.error && !/already/i.test(created.error.message)) return json({ error: created.error.message }, 500);
    ({ data, error } = await gen());
  }
  if (error || !data?.properties) return json({ error: error?.message ?? 'Falha ao gerar o acesso.' }, 500);

  return json({
    name: target.display_name ?? target.email.split('@')[0],
    email: target.email,
    code: data.properties.email_otp,
    link: data.properties.action_link,
  });
});
