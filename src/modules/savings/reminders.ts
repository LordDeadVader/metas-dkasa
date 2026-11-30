import { useEffect } from 'react';
import { useHouse, upsert } from '../../data/store';
import { monthKey } from '../../lib/format';
import { brand } from '../../config/brand';

/**
 * Lembrete de transferência: quando o app é aberto no dia do pagamento (ou depois) e
 * ainda não lembrou neste mês, mostra uma notificação. Notificações agendadas em segundo
 * plano exigiriam um servidor de push; para lembrete garantido, use "Adicionar ao calendário".
 */
export function useReminders() {
  const house = useHouse();
  useEffect(() => {
    if (!house) return;
    const st = house.settings ?? {};
    if (!st.reminders || !st.payday) return;
    const today = new Date();
    const mk = monthKey(today);
    if (st.lastReminder === mk || today.getDate() < st.payday) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const pct = Math.round((st.savingsRate ?? 0.1) * 100);
    const body = `Dia de guardar! Transfiram ${pct}% da renda para as caixinhas das metas.`;
    navigator.serviceWorker?.ready
      .then((reg) => reg.showNotification(brand.appName, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: `poupanca-${mk}` }))
      .catch(() => new Notification(brand.appName, { body }));
    upsert('houses', { id: house.id, settings: { ...st, lastReminder: mk } });
  }, [house]);
}

export async function requestNotifications(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  return (await Notification.requestPermission()) === 'granted';
}

/** Gera um .ics com evento mensal recorrente no dia do pagamento. */
export function downloadICS(day: number, pct: number) {
  const now = new Date();
  let start = new Date(now.getFullYear(), now.getMonth(), day, 9, 0);
  if (start < now) start = new Date(now.getFullYear(), now.getMonth() + 1, day, 9, 0);
  const fmt = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;
  const end = new Date(start.getTime() + 15 * 60000);
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Metas DKasa//PT-BR',
    'BEGIN:VEVENT',
    `UID:poupanca-${day}@metas-dkasa`,
    `DTSTAMP:${fmt(now)}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    'RRULE:FREQ=MONTHLY',
    `SUMMARY:💰 Guardar ${pct}% da renda`,
    'DESCRIPTION:Transferir para as caixinhas das metas (Metas DKasa).',
    'BEGIN:VALARM',
    'TRIGGER:PT0M',
    'ACTION:DISPLAY',
    'DESCRIPTION:Dia de guardar!',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'lembrete-poupanca.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
