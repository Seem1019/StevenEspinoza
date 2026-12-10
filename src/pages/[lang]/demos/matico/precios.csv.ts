/**
 * Matico price list (CSV): every product with its final price (IVA included), regular price, unit price and sale
 * condition. Mirrors the "informar precios de forma clara, oportuna y verificable" duty (Ley 20.724) with a file
 * anyone can download and check. Sample data.
 */
import type { APIRoute } from 'astro';
import { useT, langPaths, type Lang } from '../../../../i18n';
import { tuples, decode, COND_SLUGS, UNIT_KINDS, type Vocab } from '../../../../demos/matico/catalog';
import { unitPrice } from '../../../../demos/matico/format';

export const getStaticPaths = langPaths;

const cell = (v: string | number) => {
  const s = String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const GET: APIRoute = ({ params }) => {
  const lang = params.lang as Lang;
  const t = useT(lang, 'matico');
  const vocab: Vocab = { items: t.raw('items'), makers: t.raw('makers') };
  const csv = t.raw<{ header: string[]; yes: string; no: string; none: string }>('csv');
  const cats = t.raw<string[]>('cats');
  const rows = tuples().map((x) => {
    const p = decode(x, vocab);
    const up = unitPrice(p.price, p.units, p.uk);
    const cond = COND_SLUGS[p.cond];
    return [
      p.id, p.name, p.pres, p.maker, cats[p.cat], cond ? t(`conds.${cond}`) : csv.none,
      p.cond ? (p.bioeq ? csv.yes : csv.no) : '', p.price, p.orig || p.price,
      up ? Math.round(up.v) : '', up ? t(`units.${UNIT_KINDS[p.uk]}`) : '',
    ];
  });
  const body = '﻿' + [csv.header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
  return new Response(body, { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
};
