import { useState } from 'react';
import { supabase } from '../data/supabase';
import { Button, Sheet } from './ui';

/**
 * Quem entra pelo link do e-mail cai no navegador, não no app instalado (que guarda a sessão
 * separada). Aqui geramos um código de 6 dígitos para entrar no app em "Já tenho um código".
 */
export function AppHandoff() {
  const [open, setOpen] = useState(() => sessionStorage.getItem('dkasa:from-link') === '1');
  const [code, setCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!supabase || !open) return null;

  const close = () => {
    sessionStorage.removeItem('dkasa:from-link');
    setOpen(false);
  };

  const generate = async () => {
    setLoading(true);
    setError(null);
    const { data, error } = await supabase!.functions.invoke('access-code', { body: { self: true } });
    setLoading(false);
    if (error || !data?.code) setError('Não foi possível gerar o código agora. Tente em Configurações → Acesso sem depender do e-mail.');
    else setCode(data.code);
  };

  return (
    <Sheet open={open} onClose={close} title="Você entrou pelo navegador ✅" footer={<Button variant="secondary" className="flex-1" onClick={close}>Vou usar por aqui mesmo</Button>}>
      <p className="text-sm">
        O link do e-mail abriu no navegador. Se você instalou o app na tela inicial, ele precisa de um login próprio. Gere um código e digite no app:
      </p>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
        <li>Abra o app instalado</li>
        <li>Digite seu e-mail e toque em <strong>Já tenho um código</strong></li>
        <li>Digite o código abaixo</li>
      </ol>
      {code ? (
        <p className="tabular rounded-xl bg-surface-2 py-4 text-center text-4xl font-bold tracking-[0.3em]" aria-label={`Código ${code.split('').join(' ')}`}>
          {code}
        </p>
      ) : (
        <Button className="w-full" onClick={generate} disabled={loading}>
          {loading ? 'Gerando…' : 'Gerar código para o app'}
        </Button>
      )}
      {code && <p className="text-xs text-muted">Vale por pouco tempo e só uma vez. Não toque em "Receber link" no app, isso anula o código.</p>}
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
    </Sheet>
  );
}
