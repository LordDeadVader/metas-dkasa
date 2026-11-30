import { describe, it, expect } from 'vitest';
import { parseCSV, parseOFX } from './importers';

describe('importação de extratos', () => {
  it('CSV de conta (gastos negativos, separador ;, vírgula decimal)', () => {
    const csv = 'Data;Descrição;Valor\n05/11/2026;IFOOD *RESTAURANTE;-45,90\n06/11/2026;Salário;5.000,00\n07/11/2026;UBER TRIP;-1.230,50';
    const r = parseCSV(csv);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ date: '2026-11-05', amount: 45.9, category: 'delivery' });
    expect(r[1]).toMatchObject({ amount: 1230.5, category: 'transporte' });
  });
  it('CSV de fatura de cartão (gastos positivos, formato Nubank)', () => {
    const csv = 'date,title,amount\n2026-11-02,Netflix.com,55.90\n2026-11-03,Pagamento recebido,-500.00\n2026-11-04,Mercado Assai,312.40';
    const r = parseCSV(csv);
    expect(r.map((x) => x.category)).toEqual(['assinaturas', 'mercado']);
    expect(r[1].amount).toBe(312.4);
  });
  it('hash igual para a mesma transação (evita duplicatas)', () => {
    const csv = 'Data;Descrição;Valor\n05/11/2026;Padaria;-10,00';
    expect(parseCSV(csv)[0].hash).toBe(parseCSV(csv)[0].hash);
  });
  it('OFX', () => {
    const ofx = `<OFX><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261110120000[-3:BRT]<TRNAMT>-89.90<MEMO>SPOTIFY</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261111<TRNAMT>1000.00<MEMO>PIX RECEBIDO</STMTTRN>
</BANKTRANLIST></OFX>`;
    const r = parseOFX(ofx);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ date: '2026-11-10', amount: 89.9, category: 'assinaturas' });
  });
});
