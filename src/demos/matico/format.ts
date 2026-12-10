/** Formatting and validation shared by SSR and the client. Currency: CLP (no decimals), Intl per locale. */
import { IVA } from './catalog';

const cache = new Map<string, Intl.NumberFormat>();
const nf = (loc: string) => {
  let f = cache.get(loc);
  if (!f) {
    f = new Intl.NumberFormat(loc, { style: 'currency', currency: 'CLP', currencyDisplay: loc.startsWith('es') ? 'narrowSymbol' : 'code', maximumFractionDigits: 0 });
    cache.set(loc, f);
  }
  return f;
};
/** es-CL: "$3.990" · en-US: "CLP 3,990" (unambiguous for English readers). */
export const money = (clp: number, loc: string) => nf(loc).format(Math.round(clp)).replace(/ /g, ' ');

/** Unit price per the price-display rule: per tablet / capsule / dose / unit, per 100 ml or 100 g for liquids and creams. */
export function unitPrice(price: number, units: number, uk: number): { v: number; per100: boolean } | null {
  if (units <= 1) return null;
  const per100 = uk === 2 || uk === 3;
  return { v: per100 ? (price / units) * 100 : price / units, per100 };
}

/** IVA contained in a final (tax-included) price. */
export const ivaOf = (total: number) => Math.round(total - total / (1 + IVA));

export const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));

/** Chilean RUT: módulo 11 check digit. Accepts "12.345.678-5", "12345678-5", "123456785". */
export function rutValid(input: string): boolean {
  const clean = input.replace(/[.\s-]/g, '').toUpperCase();
  if (!/^\d{7,8}[\dK]$/.test(clean)) return false;
  const body = clean.slice(0, -1);
  const dv = clean.slice(-1);
  let sum = 0;
  let mul = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += Number(body[i]) * mul;
    mul = mul === 7 ? 2 : mul + 1;
  }
  const r = 11 - (sum % 11);
  const expect = r === 11 ? '0' : r === 10 ? 'K' : String(r);
  return dv === expect;
}

/** "123456785" → "12.345.678-5" (as you type). */
export function rutFormat(input: string): string {
  const clean = input.replace(/[^\dkK]/g, '').toUpperCase().slice(0, 9);
  if (clean.length < 2) return clean;
  const body = clean.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${body}-${clean.slice(-1)}`;
}

export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
