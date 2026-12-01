import { useEffect, useId, useRef, useState, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes, type SelectHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { formatBRL } from '../lib/format';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

// ---------- Layout ----------

export function Card({ children, className, title, action, as: As = 'section' }: { children: ReactNode; className?: string; title?: ReactNode; action?: ReactNode; as?: 'section' | 'div' }) {
  return (
    <As className={cx('rounded-2xl border border-line bg-surface p-4 shadow-sm animate-in', className)}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-base font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </As>
  );
}

export function PageHeader({ title, subtitle, emoji, action }: { title: string; subtitle?: string; emoji?: string; action?: ReactNode }) {
  return (
    <header className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          {emoji && <span className="mr-2" aria-hidden>{emoji}</span>}
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'good' | 'bad' | 'warn' }) {
  return (
    <div className="min-w-0 rounded-xl bg-surface-2 p-3 last:odd:col-span-2 md:last:odd:col-span-1">
      <div className="text-xs text-muted">{label}</div>
      <div className={cx('tabular mt-0.5 text-lg font-bold', tone === 'good' && 'text-success', tone === 'bad' && 'text-danger', tone === 'warn' && 'text-warning')}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function Progress({ value, label, tone = 'primary' }: { value: number; label?: string; tone?: 'primary' | 'secondary' | 'success' | 'danger' }) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const color = { primary: 'bg-primary', secondary: 'bg-secondary', success: 'bg-success', danger: 'bg-danger' }[tone];
  return (
    <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-label={label} className="h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
      <div className={cx('h-full rounded-full transition-all duration-700 ease-out', color)} style={{ width: `${v * 100}%` }} />
    </div>
  );
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'bad' | 'warn' | 'primary' }) {
  const t = {
    neutral: 'bg-surface-2 text-muted',
    good: 'bg-success/15 text-success',
    bad: 'bg-danger/15 text-danger',
    warn: 'bg-warning/15 text-warning',
    primary: 'bg-primary/15 text-primary',
  }[tone];
  return <span className={cx('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', t)}>{children}</span>;
}

export function EmptyState({ emoji, title, text, to, cta, onClick }: { emoji: string; title: string; text?: string; to?: string; cta?: string; onClick?: () => void }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-10 text-center animate-in">
      <div className="mb-3 text-4xl" aria-hidden>{emoji}</div>
      <h3 className="font-semibold">{title}</h3>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {cta && to && (
        <Link to={to} className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-primary px-4 font-semibold text-white">
          {cta}
        </Link>
      )}
      {cta && onClick && (
        <Button className="mt-4" onClick={onClick}>
          {cta}
        </Button>
      )}
    </div>
  );
}

// ---------- Botões ----------

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'md' | 'sm' };
export function Button({ variant = 'primary', size = 'md', className, ...p }: BtnProps) {
  const v = {
    primary: 'bg-primary text-white hover:brightness-110',
    secondary: 'bg-surface-2 text-ink hover:bg-line',
    ghost: 'bg-transparent text-ink hover:bg-surface-2',
    danger: 'bg-danger/15 text-danger hover:bg-danger/25',
  }[variant];
  return (
    <button
      type="button"
      {...p}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none',
        size === 'md' ? 'min-h-11 px-4' : 'min-h-11 px-3 text-sm',
        v,
        className,
      )}
    />
  );
}

export function IconButton({ label, children, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label} {...p} className={cx('inline-flex size-11 items-center justify-center rounded-xl text-muted transition hover:bg-surface-2 hover:text-ink active:scale-95', className)}>
      {children}
    </button>
  );
}

// ---------- Campos ----------

export function Field({ label, hint, error, children, id }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; id?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {error ? <p className="text-xs text-danger" role="alert">{error}</p> : hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

const inputCls = 'min-h-11 w-full rounded-xl border border-line bg-surface-2 px-3 py-2 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30 aria-[invalid=true]:border-danger';

export function TextInput({ label, hint, error, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode; error?: string | null }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} id={id}>
      <input id={id} aria-invalid={!!error} {...p} className={cx(inputCls, className)} />
    </Field>
  );
}

export function Select({ label, hint, options, className, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: ReactNode; options: { value: string; label: string }[] }) {
  const id = useId();
  return (
    <Field label={label} hint={hint} id={id}>
      <select id={id} {...p} className={cx(inputCls, 'appearance-none bg-[length:16px] bg-[right_12px_center] bg-no-repeat pr-9', className)} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%239aa8c4' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** Campo de moeda com máscara (digitação estilo caixa eletrônico: os dígitos entram pelos centavos). */
export function MoneyInput({ label, value, onChange, hint, error, required, allowZero = true }: { label: string; value: number; onChange: (v: number) => void; hint?: ReactNode; error?: string | null; required?: boolean; allowZero?: boolean }) {
  const id = useId();
  const cents = Math.round((value || 0) * 100);
  const display = cents === 0 && !allowZero ? '' : formatBRL(cents / 100);
  return (
    <Field label={label} hint={hint} error={error} id={id}>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        required={required}
        aria-invalid={!!error}
        value={display}
        placeholder="R$ 0,00"
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, 13);
          onChange(Number(digits || '0') / 100);
        }}
        onFocus={(e) => requestAnimationFrame(() => e.target.setSelectionRange(e.target.value.length, e.target.value.length))}
        className={cx(inputCls, 'tabular')}
      />
    </Field>
  );
}

/** Campo numérico que aceita vírgula (ex.: taxas "2,5"). */
export function NumberInput({ label, value, onChange, hint, suffix, min, max, step, error }: { label: string; value: number; onChange: (v: number) => void; hint?: ReactNode; suffix?: string; min?: number; max?: number; step?: number; error?: string | null }) {
  const id = useId();
  const [text, setText] = useState(() => (value ? String(value).replace('.', ',') : ''));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      setText(value ? String(value).replace('.', ',') : '');
      last.current = value;
    }
  }, [value]);
  return (
    <Field label={label} hint={hint} error={error} id={id}>
      <div className="relative">
        <input
          id={id}
          inputMode="decimal"
          value={text}
          min={min}
          max={max}
          step={step}
          aria-invalid={!!error}
          onChange={(e) => {
            const t = e.target.value.replace(/[^\d,.-]/g, '');
            setText(t);
            let n = Number(t.replace(',', '.'));
            if (!Number.isFinite(n)) n = 0;
            if (min !== undefined) n = Math.max(min, n);
            if (max !== undefined) n = Math.min(max, n);
            last.current = n;
            onChange(n);
          }}
          className={cx(inputCls, 'tabular', suffix && 'pr-14')}
        />
        {suffix && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted">{suffix}</span>}
      </div>
    </Field>
  );
}

/** Entrada de tags (habilidades, ideias). */
export function TagInput({ label, value, onChange, placeholder, hint, suggestions = [] }: { label: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string; hint?: string; suggestions?: string[] }) {
  const id = useId();
  const [text, setText] = useState('');
  const add = (t: string) => {
    const v = t.trim();
    if (v && !value.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...value, v]);
    setText('');
  };
  const sugg = suggestions.filter((s) => !value.some((v) => v.toLowerCase() === s.toLowerCase())).slice(0, 10);
  return (
    <Field label={label} hint={hint} id={id}>
      <div className="flex flex-wrap gap-2">
        {value.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-full bg-primary/15 py-1 pl-3 pr-1 text-sm text-primary">
            {t}
            <button type="button" aria-label={`Remover ${t}`} className="inline-flex size-7 items-center justify-center rounded-full hover:bg-primary/20" onClick={() => onChange(value.filter((x) => x !== t))}>
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          id={id}
          value={text}
          placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add(text);
            }
          }}
          className={inputCls}
        />
        <Button variant="secondary" onClick={() => add(text)} disabled={!text.trim()}>
          Adicionar
        </Button>
      </div>
      {sugg.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {sugg.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="min-h-9 rounded-full border border-line px-3 text-xs text-muted hover:border-primary hover:text-primary">
              + {s}
            </button>
          ))}
        </div>
      )}
    </Field>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx('min-h-10 flex-1 rounded-lg px-2 text-sm font-medium transition', value === o.value ? 'bg-surface text-ink shadow' : 'text-muted hover:text-ink')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function CheckItem({ checked, onChange, children, sub }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; sub?: ReactNode }) {
  return (
    <label className={cx('flex min-h-11 cursor-pointer items-start gap-3 rounded-xl px-2 py-2 transition hover:bg-surface-2', checked && 'opacity-70')}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden className={cx('mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg border-2 transition peer-focus-visible:ring-2 peer-focus-visible:ring-primary', checked ? 'animate-pop border-primary bg-primary text-white' : 'border-line')}>
        {checked && (
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="3">
            <path d="m5 12 5 5 9-10" />
          </svg>
        )}
      </span>
      <span className="flex-1">
        <span className={cx('text-sm', checked && 'line-through')}>{children}</span>
        {sub && <span className="block text-xs text-muted">{sub}</span>}
      </span>
    </label>
  );
}

// ---------- Sheet / modal ----------

export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // onClose costuma ser uma função nova a cada render: guardamos numa ref para o efeito
  // abaixo rodar só ao abrir/fechar (senão o foco "pulava" a cada tecla e o teclado do celular sumia).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCloseRef.current();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => {
      const root = ref.current;
      if (!root || root.contains(document.activeElement)) return;
      (root.querySelector<HTMLElement>('input,select,textarea') ?? root).focus();
    }, 50);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus?.();
    };
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="presentation">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="safe-bottom relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl border border-line bg-surface shadow-2xl animate-in sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-line px-4 py-2">
          <h2 className="text-lg font-semibold">{title}</h2>
          <IconButton label="Fechar" onClick={onClose}>
            ✕
          </IconButton>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex gap-2 border-t border-line p-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Disclaimer({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">{children}</p>;
}

export function Money({ v, className }: { v: number; className?: string }) {
  return <span className={cx('tabular', className)}>{formatBRL(v)}</span>;
}
