// Edge Function "analyze": recebe os dados resumidos de um módulo e pede a análise ao Claude.
// A chave da Anthropic fica só aqui, como secret do Supabase (ANTHROPIC_API_KEY).
// Deploy: supabase functions deploy analyze
import Anthropic from 'npm:@anthropic-ai/sdk';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { SYSTEM_PROMPTS, systemPromptFor, type AiModule } from '../_shared/prompts.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
// Modelo padrão: Claude Opus 5.5. Para gastar menos, defina o secret ANTHROPIC_MODEL=claude-sonnet-5-5.
const model = Deno.env.get('ANTHROPIC_MODEL') || 'claude-opus-5-5';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);

  // Só membros autenticados da casa podem usar
  const auth = req.headers.get('Authorization') ?? '';
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return json({ error: 'Faça login para usar a IA.' }, 401);
  const { data: member } = await supabase.from('members').select('id').eq('id', userData.user.id).maybeSingle();
  if (!member) return json({ error: 'Usuário não pertence a uma casa.' }, 403);

  let body: { ping?: boolean; module?: AiModule; data?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'JSON inválido' }, 400);
  }

  if (body.ping) return json({ configured: !!apiKey });
  if (!apiKey) return json({ error: 'IA não configurada (falta o secret ANTHROPIC_API_KEY).' }, 503);
  if (!body.module || !(body.module in SYSTEM_PROMPTS)) return json({ error: 'Módulo inválido' }, 400);

  const payload = JSON.stringify(body.data ?? {});
  if (payload.length > 60_000) return json({ error: 'Dados grandes demais para analisar de uma vez.' }, 413);

  const client = new Anthropic({ apiKey });
  try {
    const stream = client.beta.messages.stream({
      model,
      max_tokens: 8000,
      // Opus 5.5: pensamento adaptativo sempre ligado; "medium" equilibra qualidade, custo e tempo.
      output_config: { effort: 'medium' },
      // Se o modelo recusar por política de segurança, o servidor tenta um modelo alternativo.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: systemPromptFor(body.module),
      messages: [
        {
          role: 'user',
          content: `Dados do casal (calculados pelo app):\n\n\`\`\`json\n${payload}\n\`\`\`\n\nFaça a análise completa.`,
        },
      ],
    } as Anthropic.Beta.Messages.MessageCreateParamsStreaming);
    const msg = await stream.finalMessage();

    if (msg.stop_reason === 'refusal') return json({ error: 'A IA não conseguiu analisar estes dados. Tente o "Copiar prompt".' }, 422);
    const text = msg.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('\n')
      .trim();
    return json({ text: text || 'Sem resposta.', model: msg.model });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) return json({ error: 'Chave da Anthropic inválida.' }, 502);
    if (err instanceof Anthropic.RateLimitError) return json({ error: 'Limite de uso da IA atingido. Tente em alguns minutos.' }, 429);
    if (err instanceof Anthropic.APIError) return json({ error: `Erro da IA (${err.status}): ${err.message}` }, 502);
    return json({ error: 'Falha ao falar com a IA.' }, 500);
  }
});
