import { useState } from 'react';
import { supabase } from '../data/supabase';
import { Button, Card, TextInput } from '../components/ui';
import { brand } from '../config/brand';

function friendlyError(msg: string): string {
  if (/EMAIL_NAO_AUTORIZADO|Database error|not allowed|Signups not allowed/i.test(msg)) return 'Este e-mail não tem acesso ao app. Só os 2 e-mails cadastrados podem entrar.';
  if (/rate|seconds|too many/i.test(msg)) return 'Muitas tentativas. Aguarde um minuto e tente de novo.';
  if (/expired|invalid/i.test(msg)) return 'Código inválido ou expirado. Peça um novo.';
  if (/fetch|network/i.test(msg)) return 'Sem conexão. Verifique a internet.';
  return msg;
}

export default function Login() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    const mail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      setError('Digite um e-mail válido.');
      return;
    }
    setLoading(true);
    const { error } = await supabase!.auth.signInWithOtp({
      email: mail,
      options: { emailRedirectTo: window.location.origin + window.location.pathname, shouldCreateUser: true },
    });
    setLoading(false);
    if (error) setError(friendlyError(error.message));
    else setStep('code');
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error } = await supabase!.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
    setLoading(false);
    if (error) setError(friendlyError(error.message));
  };

  return (
    <div className="safe-top flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <img src={brand.logo} alt="" className="mx-auto mb-4 size-20 rounded-3xl shadow-lg" />
          <h1 className="text-3xl font-bold">{brand.appName}</h1>
          <p className="mt-1 text-sm text-muted">Finanças do casal, juntos e sem planilha.</p>
        </div>
        <Card>
          {step === 'email' ? (
            <form onSubmit={send} className="space-y-4" noValidate>
              <TextInput label="Seu e-mail" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error} placeholder="voce@email.com" />
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Enviando…' : 'Receber link de acesso'}
              </Button>
              <p className="text-center text-xs text-muted">Sem senha: enviamos um link de acesso para o seu e-mail.</p>
              <Button
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setError(null);
                  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) setError('Digite seu e-mail primeiro.');
                  else setStep('code');
                }}
              >
                Já tenho um código
              </Button>
            </form>
          ) : (
            <form onSubmit={verify} className="space-y-4">
              <p className="text-sm">
                Enviamos um e-mail para <strong>{email}</strong>.
              </p>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
                <li>Toque no link do e-mail (pode demorar 1 minuto e cair no spam).</li>
                <li>
                  <strong>Usando o app instalado?</strong> O link abre no navegador. Lá vai aparecer um código de 6 dígitos: volte aqui e digite.
                </li>
              </ul>
              <TextInput label="Código" inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} error={error} placeholder="123456" className="text-center text-2xl tracking-[0.4em]" />
              <Button type="submit" className="w-full" disabled={loading || code.length < 6}>
                {loading ? 'Entrando…' : 'Entrar'}
              </Button>
              <div className="flex justify-between">
                <Button variant="ghost" size="sm" onClick={() => setStep('email')}>
                  Trocar e-mail
                </Button>
                <Button variant="ghost" size="sm" onClick={() => send()} disabled={loading}>
                  Reenviar
                </Button>
              </div>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
