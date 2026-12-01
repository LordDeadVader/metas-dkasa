import { useState } from 'react';
import { supabase } from '../data/supabase';
import { Button, Card } from './ui';
import { Icon } from './icons';

interface Access {
  name: string;
  email: string;
  code: string;
  link: string;
}

/** Gera código/link de acesso para a outra pessoa (ou para si) sem depender do e-mail chegar. */
export function AccessCode() {
  const [loading, setLoading] = useState<'other' | 'self' | null>(null);
  const [access, setAccess] = useState<Access | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  if (!supabase) return null;

  const generate = async (self: boolean) => {
    setLoading(self ? 'self' : 'other');
    setError(null);
    setAccess(null);
    const { data, error } = await supabase!.functions.invoke('access-code', { body: { self } });
    setLoading(null);
    if (error) {
      let msg = error.message;
      try {
        const body = await (error as { context?: Response }).context?.json();
        if (body?.error) msg = body.error;
      } catch {
        /* ignora */
      }
      setError(/not found|404|Failed to send/i.test(msg) ? 'A função "access-code" ainda não foi publicada no Supabase.' : msg);
      return;
    }
    setAccess(data as Access);
  };

  const message = access ? `Seu acesso ao Metas DKasa 🏠\n\nAbra o app, digite o e-mail ${access.email}, toque em "Já tenho um código" e use: ${access.code}\n\nOu toque neste link: ${access.link}` : '';

  const copy = async () => {
    await navigator.clipboard.writeText(message).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Card title="Acesso sem depender do e-mail">
      <p className="mb-3 text-sm text-muted">Gere um código de entrada e mande pelo WhatsApp. Vale por pouco tempo e só uma vez.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => generate(false)} disabled={!!loading}>
          {loading === 'other' ? 'Gerando…' : 'Gerar acesso para a outra pessoa'}
        </Button>
        <Button variant="secondary" onClick={() => generate(true)} disabled={!!loading}>
          {loading === 'self' ? 'Gerando…' : 'Gerar código para mim'}
        </Button>
      </div>
      {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
      {access && (
        <div className="mt-4 space-y-3 rounded-xl bg-surface-2 p-4 animate-in">
          <p className="text-sm">
            Acesso de <strong>{access.name}</strong> ({access.email})
          </p>
          <p className="tabular text-center text-4xl font-bold tracking-[0.3em]" aria-label={`Código ${access.code.split('').join(' ')}`}>
            {access.code}
          </p>
          <p className="text-xs text-muted">Na tela de login: digite o e-mail, toque em "Já tenho um código" e digite o código. Não toque em "Receber link", porque isso gera outro código e anula este.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={copy}>
              <Icon name="copy" className="size-5" /> {copied ? 'Copiado!' : 'Copiar mensagem'}
            </Button>
            <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-xl bg-[#25D366] px-4 font-semibold text-black">
              Enviar no WhatsApp
            </a>
          </div>
        </div>
      )}
    </Card>
  );
}
