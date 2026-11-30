import type { ReactNode } from 'react';
import { useInstall, promptInstall } from '../pwa/install';
import { Button, Card, PageHeader } from '../components/ui';
import { brand } from '../config/brand';

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" className="inline size-5 align-text-bottom text-[#0a84ff]" fill="none" stroke="currentColor" strokeWidth="2" aria-label="ícone Compartilhar">
      <path d="M12 3v12M7 8l5-5 5 5" />
      <rect x="4" y="11" width="16" height="10" rx="2" />
    </svg>
  );
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-white">{n}</span>
      <div className="pt-1 text-sm">{children}</div>
    </li>
  );
}

export default function Install() {
  const { installed, deferred, platform, isIOSSafari } = useInstall();
  return (
    <div className="space-y-4">
      <PageHeader emoji="📲" title="Instalar o app" subtitle={`Tenha o ${brand.appName} na tela inicial, como um app de verdade — abre em tela cheia e funciona offline.`} />

      {installed && (
        <Card>
          <p className="font-medium">✅ O app já está instalado neste aparelho.</p>
        </Card>
      )}

      {!installed && deferred && (
        <Card>
          <p className="mb-3 text-sm text-muted">Seu navegador permite instalar com um toque:</p>
          <Button className="w-full" onClick={() => promptInstall()}>
            Instalar {brand.shortName}
          </Button>
        </Card>
      )}

      {!installed && (platform === 'ios' || !deferred) && (
        <Card title={platform === 'ios' ? 'iPhone / iPad (Safari)' : 'Instalação manual'}>
          {platform === 'ios' ? (
            <>
              {!isIOSSafari && <p className="mb-3 rounded-xl bg-warning/10 p-3 text-sm text-warning">No iPhone, a instalação só funciona pelo Safari. Abra este endereço no Safari.</p>}
              <ol className="space-y-4">
                <Step n={1}>
                  Toque no botão <strong>Compartilhar</strong> <ShareIcon /> na barra do Safari (embaixo, ou no topo no iPad).
                </Step>
                <Step n={2}>
                  Role a lista e toque em <strong>Adicionar à Tela de Início</strong> <span aria-hidden>➕</span>.
                </Step>
                <Step n={3}>
                  Confirme em <strong>Adicionar</strong>. O ícone do {brand.shortName} aparece na tela inicial.
                </Step>
              </ol>
              <div className="mt-4 flex justify-center">
                <div className="w-56 rounded-[2rem] border-4 border-line bg-surface-2 p-3 text-center text-xs text-muted" aria-hidden>
                  <div className="mb-2 rounded-lg bg-surface p-2">Safari</div>
                  <div className="h-24 rounded-lg bg-surface" />
                  <div className="mt-2 flex justify-around rounded-lg bg-surface p-2">
                    <span>‹</span>
                    <span>›</span>
                    <span className="animate-pulse rounded-md bg-primary/20 px-1">
                      <ShareIcon />
                    </span>
                    <span>📖</span>
                    <span>⧉</span>
                  </div>
                </div>
              </div>
            </>
          ) : platform === 'android' ? (
            <ol className="space-y-4">
              <Step n={1}>Abra este site no <strong>Chrome</strong>.</Step>
              <Step n={2}>Toque no menu <strong>⋮</strong> (canto superior direito).</Step>
              <Step n={3}>Escolha <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.</Step>
            </ol>
          ) : (
            <ol className="space-y-4">
              <Step n={1}>No Chrome ou Edge, clique no ícone de instalar na barra de endereço (⊕ ou 🖥️).</Step>
              <Step n={2}>Para o celular, abra o mesmo endereço no Chrome (Android) ou Safari (iPhone).</Step>
            </ol>
          )}
        </Card>
      )}
    </div>
  );
}
