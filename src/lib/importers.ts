/** Importação de extratos bancários (CSV e OFX). Tudo roda no aparelho; nada é enviado. */
import { guessCategory } from './finance/categories';
import { stableUuid } from './id';

export interface ImportedTx {
  date: string; // yyyy-mm-dd
  description: string;
  amount: number; // positivo = gasto
  category: string;
  hash: string;
}

function parseAmount(raw: string): number {
  let s = raw.trim().replace(/R\$\s?/i, '').replace(/\s/g, '');
  const neg = /^\(.*\)$/.test(s) || s.endsWith('-');
  s = s.replace(/[()]/g, '').replace(/-$/, '');
  if (s.includes(',') && s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = Number(s);
  return neg ? -Math.abs(n) : n;
}

function parseDate(raw: string): string | null {
  const s = raw.trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  m = s.match(/^(\d{4})-?(\d{2})-?(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (q && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else q = !q;
    } else if (c === sep && !q) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function txHash(date: string, description: string, amount: number) {
  return stableUuid(`${date}|${description.trim().toLowerCase()}|${amount.toFixed(2)}`);
}

export function parseCSV(text: string): ImportedTx[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const sep = (lines[0].match(/;/g)?.length ?? 0) >= (lines[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  // procura a linha de cabeçalho nas 10 primeiras
  let headerIdx = 0;
  for (let i = 0; i < Math.min(10, lines.length); i++) {
    const cols = splitCsvLine(lines[i], sep).map(norm);
    if (cols.some((c) => /data|date/.test(c)) && cols.some((c) => /valor|amount|quantia/.test(c))) {
      headerIdx = i;
      break;
    }
  }
  const header = splitCsvLine(lines[headerIdx], sep).map(norm);
  const find = (re: RegExp) => header.findIndex((h) => re.test(h));
  const iDate = find(/^data|date/);
  const iAmount = find(/valor|amount|quantia/);
  const iDesc = find(/descri|historico|title|lancamento|estabelecimento|memo|detalhe/);
  if (iDate < 0 || iAmount < 0) throw new Error('Não encontrei as colunas de data e valor no CSV.');
  const raw = lines.slice(headerIdx + 1).map((l) => {
    const c = splitCsvLine(l, sep);
    return { date: parseDate(c[iDate] ?? ''), amount: parseAmount(c[iAmount] ?? ''), description: (iDesc >= 0 ? c[iDesc] : '') || 'Sem descrição' };
  }).filter((r) => r.date && Number.isFinite(r.amount) && r.amount !== 0);
  // extrato de conta: gastos são negativos; fatura de cartão: gastos são positivos
  const negatives = raw.filter((r) => r.amount < 0).length;
  const expensesAreNegative = negatives >= raw.length / 2;
  return raw
    .filter((r) => (expensesAreNegative ? r.amount < 0 : r.amount > 0))
    .filter((r) => !/pagamento (de )?fatura|pagamento recebido/i.test(r.description))
    .map((r) => {
      const amount = Math.abs(r.amount);
      return { date: r.date!, description: r.description, amount, category: guessCategory(r.description), hash: txHash(r.date!, r.description, amount) };
    });
}

export function parseOFX(text: string): ImportedTx[] {
  const out: ImportedTx[] = [];
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  const tag = (b: string, t: string) => b.match(new RegExp(`<${t}>([^<\\r\\n]*)`, 'i'))?.[1]?.trim() ?? '';
  for (const b of blocks) {
    const amt = parseAmount(tag(b, 'TRNAMT'));
    if (!(amt < 0)) continue;
    const date = parseDate(tag(b, 'DTPOSTED'));
    if (!date) continue;
    const description = tag(b, 'MEMO') || tag(b, 'NAME') || 'Sem descrição';
    const amount = Math.abs(amt);
    out.push({ date, description, amount, category: guessCategory(description), hash: txHash(date, description, amount) });
  }
  return out;
}

export async function parseStatementFile(file: File): Promise<ImportedTx[]> {
  const buf = await file.arrayBuffer();
  // bancos brasileiros às vezes exportam em latin1
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buf);
  if (/\.ofx$/i.test(file.name) || /<OFX>/i.test(text)) return parseOFX(text);
  return parseCSV(text);
}
