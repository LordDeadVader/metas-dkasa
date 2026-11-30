import { useEffect, useMemo, useState } from 'react';
import { analyze, checkAi, useAi } from '../ai/client';
import { buildManualPrompt, type AiModule } from '../ai/prompts';
import { renderMarkdown } from '../lib/markdown';
import { useRows, upsert, remove, useDB } from '../data/store';
import { useViewInfo } from '../data/view';
import { Button, Card, Sheet, Badge } from './ui';
import { Icon } from './icons';

/**
 * Botões "Analisar com IA" (some se a IA não estiver configurada) e
 * "Copiar prompt com meus dados" (sempre disponível). Guarda o histórico.
 */
export function AIPanel({ module, getData }: { module: AiModule; getData: () => unknown }) {
  const configured = useAi((s) => s.configured);
  const { view, label } = useViewInfo();
  const userId = useDB((s) => s.userId);
  const all = useRows('ai_analyses');
  const history = useMemo(() => all.filter((a) => a.module === module).sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '')), [all, module]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    void checkAi();
  }, []);

  const run = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await analyze(module, getData());
      const row = upsert('ai_analyses', { module, view: label, response: res.text, model: res.model, created_by: userId });
      setOpen(row.id);
    } catch (e) {
      setError((e as Error).message || 'Falha ao analisar.');
    } finally {
      setLoading(false);
    }
  };

  const copy = async () => {
    const text = buildManualPrompt(module, getData());
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const current = history.find((h) => h.id === open);

  return (
    <Card className="border-secondary/30 bg-gradient-to-br from-secondary/10 to-transparent">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto flex items-center gap-2 text-sm font-semibold">
          <Icon name="sparkle" className="size-5 text-secondary" /> Análise inteligente
        </span>
        {configured && (
          <Button onClick={run} disabled={loading} className="bg-secondary">
            {loading ? 'Analisando…' : 'Analisar com IA'}
          </Button>
        )}
        <Button variant="secondary" onClick={copy}>
          <Icon name="copy" className="size-5" />
          {copied ? 'Copiado!' : 'Copiar prompt com meus dados'}
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted">
        {configured ? `Envia um resumo dos números da visão "${label}" (sem e-mails ou nomes de bancos).` : 'Cole o prompt copiado no Claude para uma análise detalhada. Os cálculos do app já funcionam sem IA.'}
        {view !== 'casa' ? '' : ''}
      </p>
      {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
      {history.length > 0 && (
        <div className="mt-3">
          <button type="button" className="min-h-11 text-sm font-medium text-secondary" onClick={() => setShowHistory((v) => !v)}>
            {showHistory ? 'Ocultar' : 'Ver'} histórico ({history.length})
          </button>
          {showHistory && (
            <ul className="mt-1 space-y-1">
              {history.map((h) => (
                <li key={h.id} className="flex items-center gap-2">
                  <button type="button" className="min-h-11 flex-1 rounded-lg px-2 text-left text-sm hover:bg-surface-2" onClick={() => setOpen(h.id)}>
                    {new Date(h.created_at ?? '').toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} <Badge>{h.view}</Badge>
                  </button>
                  <button type="button" aria-label="Apagar análise" className="inline-flex size-11 items-center justify-center rounded-lg text-muted hover:text-danger" onClick={() => remove('ai_analyses', h.id)}>
                    <Icon name="trash" className="size-5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <Sheet open={!!current} onClose={() => setOpen(null)} title="Análise da IA">
        {current && <div className="prose-ai text-sm" dangerouslySetInnerHTML={{ __html: renderMarkdown(current.response) }} />}
      </Sheet>
    </Card>
  );
}
