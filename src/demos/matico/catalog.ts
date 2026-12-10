/**
 * Matico catalog: 72 fictional products (invented labs and brands; real active ingredients by their DCI).
 * The numeric skeleton (prices, sale condition, bioequivalence, packaging) lives here and is language-independent;
 * names, presentations and search synonyms come from i18n `matico.items.<key>`. Shared by the page (first batch,
 * SSR), the client (compact tuples in the page payload), the price-list CSV and BuildPreview.
 *
 * Sale conditions follow Chile's four ISP categories: venta directa, receta simple, receta retenida, receta cheque.
 * The condition shown per product is SAMPLE data (a real shop takes it from each product's sanitary registration).
 */
import type { Lang } from '../../i18n';

export const BATCH = 24;
export const FREE_SHIP = 29990; // CLP, Región Metropolitana
export const IVA = 0.19;

export const CAT_SLUGS = ['med', 'derma', 'personal', 'baby', 'vit', 'aid', 'home'] as const;
/** 0 = not a medicine. 1 venta directa · 2 receta simple · 3 receta retenida · 4 receta cheque (never sold online). */
export const COND_SLUGS = ['', 'vd', 'r', 'rr', 'rch'] as const;
export const FORMS = ['box', 'bottle', 'tube', 'inhaler', 'jar', 'vial', 'pack', 'device', 'drops', 'spray'] as const;
/** Unit for the "precio por unidad de medida": per tablet/capsule/dose/sachet/unit, per 100 ml / 100 g for liquids and creams. */
export const UNIT_KINDS = ['tab', 'cap', 'ml', 'g', 'u', 'dose', 'sachet'] as const;
/** Packaging colours [body, accent] for the SVG sprite. */
export const PACKS: [string, string][] = [
  ['#FFFFFF', '#1D4F86'], ['#FFFFFF', '#B4501F'], ['#FFFFFF', '#17663F'], ['#FFFFFF', '#7A4300'],
  ['#EAF1F9', '#1D4F86'], ['#FBEEE6', '#B4501F'], ['#EDF5EE', '#2F6B3A'], ['#FFF5DC', '#8A5A00'],
  ['#EDEFF9', '#3F4A8C'], ['#FBEDF2', '#9B2F55'], ['#E3F3F6', '#0C6378'], ['#F2F4F6', '#3A4654'],
];

type V = [maker: number, price: number, bioeq: 0 | 1];
interface Base { k: string; cat: number; form: number; cond: number; units: number; uk: number; v: V[]; pack: number; off?: number; cold?: 1 }

// makers: 0–4 invented labs, 5 house brand, 6–9 invented brands (names in i18n `makers`)
const BASES: Base[] = [
  // Medicamentos · venta directa
  { k: 'paracetamol500', cat: 0, form: 0, cond: 1, units: 16, uk: 0, pack: 0, v: [[0, 990, 1], [2, 1490, 1], [3, 2290, 0]] },
  { k: 'ibuprofeno400', cat: 0, form: 0, cond: 1, units: 20, uk: 0, pack: 1, v: [[1, 1590, 1], [4, 2690, 1], [3, 3990, 0]] },
  { k: 'loratadina10', cat: 0, form: 0, cond: 1, units: 30, uk: 0, pack: 4, v: [[0, 1890, 1], [2, 4990, 0]] },
  { k: 'cetirizina10', cat: 0, form: 0, cond: 1, units: 30, uk: 0, pack: 8, v: [[1, 2190, 1], [4, 5490, 0]] },
  { k: 'aas100', cat: 0, form: 0, cond: 1, units: 30, uk: 0, pack: 9, v: [[2, 1290, 0]] },
  { k: 'sro', cat: 0, form: 6, cond: 1, units: 4, uk: 6, pack: 10, v: [[4, 2490, 0]] },
  { k: 'clotrimazol', cat: 0, form: 2, cond: 1, units: 20, uk: 3, pack: 2, v: [[0, 2990, 0]] },
  { k: 'ibuprofenoSusp', cat: 0, form: 1, cond: 1, units: 100, uk: 2, pack: 5, v: [[1, 2990, 1], [3, 4990, 0]] },
  // Medicamentos · receta simple
  { k: 'losartan50', cat: 0, form: 0, cond: 2, units: 30, uk: 0, pack: 0, v: [[0, 3990, 1], [1, 6990, 1], [3, 14990, 0]] },
  { k: 'metformina850', cat: 0, form: 0, cond: 2, units: 30, uk: 0, pack: 2, v: [[2, 2490, 1], [4, 4990, 0]] },
  { k: 'atorvastatina20', cat: 0, form: 0, cond: 2, units: 30, uk: 0, pack: 8, v: [[1, 4490, 1], [0, 9990, 1], [3, 21990, 0]] },
  { k: 'levotiroxina100', cat: 0, form: 0, cond: 2, units: 50, uk: 0, pack: 4, v: [[2, 5990, 1], [4, 8990, 0]] },
  { k: 'amlodipino5', cat: 0, form: 0, cond: 2, units: 30, uk: 0, pack: 9, v: [[0, 2990, 1], [3, 7490, 0]] },
  { k: 'omeprazol20', cat: 0, form: 0, cond: 2, units: 30, uk: 1, pack: 3, v: [[4, 2590, 1], [2, 12990, 0]] },
  { k: 'salbutamol', cat: 0, form: 3, cond: 2, units: 200, uk: 5, pack: 4, v: [[1, 4990, 1], [3, 8990, 0]] },
  { k: 'insulinaNph', cat: 0, form: 5, cond: 2, units: 10, uk: 2, pack: 10, cold: 1, v: [[3, 12990, 0]] },
  // Medicamentos · receta retenida
  { k: 'amoxicilina500', cat: 0, form: 0, cond: 3, units: 21, uk: 1, pack: 1, v: [[0, 3290, 1], [3, 6990, 0]] },
  { k: 'azitromicina500', cat: 0, form: 0, cond: 3, units: 3, uk: 0, pack: 7, v: [[2, 3990, 1], [1, 11990, 0]] },
  { k: 'sertralina50', cat: 0, form: 0, cond: 3, units: 30, uk: 0, pack: 11, v: [[4, 4990, 1], [3, 16990, 0]] },
  // Medicamentos · receta cheque (shown with its price, never purchasable online)
  { k: 'metilfenidato10', cat: 0, form: 0, cond: 4, units: 30, uk: 0, pack: 9, v: [[3, 18990, 0]] },
  // Dermocosmética
  { k: 'solarFluid', cat: 1, form: 2, cond: 0, units: 50, uk: 2, pack: 5, off: 20, v: [[6, 14990, 0]] },
  { k: 'solarKids', cat: 1, form: 9, cond: 0, units: 200, uk: 2, pack: 10, off: 20, v: [[6, 16990, 0]] },
  { k: 'hidratante', cat: 1, form: 4, cond: 0, units: 200, uk: 2, pack: 4, v: [[6, 9990, 0]] },
  { k: 'limpiador', cat: 1, form: 1, cond: 0, units: 150, uk: 2, pack: 6, off: 15, v: [[6, 8490, 0]] },
  { k: 'serumC', cat: 1, form: 8, cond: 0, units: 30, uk: 2, pack: 7, off: 25, v: [[6, 18990, 0]] },
  { k: 'micelar', cat: 1, form: 1, cond: 0, units: 400, uk: 2, pack: 9, v: [[5, 9490, 0]] },
  { k: 'balsamo', cat: 1, form: 2, cond: 0, units: 4, uk: 3, pack: 1, v: [[5, 2990, 0]] },
  // Cuidado personal
  { k: 'pastaDental', cat: 2, form: 2, cond: 0, units: 90, uk: 3, pack: 4, off: 10, v: [[5, 2290, 0]] },
  { k: 'enjuague', cat: 2, form: 1, cond: 0, units: 500, uk: 2, pack: 10, v: [[5, 4490, 0]] },
  { k: 'shampooAnticaspa', cat: 2, form: 1, cond: 0, units: 300, uk: 2, pack: 11, off: 10, v: [[5, 6990, 0]] },
  { k: 'desodorante', cat: 2, form: 9, cond: 0, units: 150, uk: 2, pack: 8, v: [[5, 3990, 0]] },
  { k: 'cepillo', cat: 2, form: 6, cond: 0, units: 2, uk: 4, pack: 0, v: [[5, 2990, 0]] },
  { k: 'hilo', cat: 2, form: 6, cond: 0, units: 1, uk: 4, pack: 2, v: [[5, 1990, 0]] },
  // Bebé y mamá
  { k: 'panalesM', cat: 3, form: 6, cond: 0, units: 48, uk: 4, pack: 4, off: 15, v: [[7, 12990, 0]] },
  { k: 'panalesG', cat: 3, form: 6, cond: 0, units: 44, uk: 4, pack: 8, v: [[7, 13990, 0]] },
  { k: 'toallitas', cat: 3, form: 6, cond: 0, units: 80, uk: 4, pack: 6, v: [[7, 2490, 0]] },
  { k: 'cremaZinc', cat: 3, form: 2, cond: 0, units: 100, uk: 3, pack: 5, v: [[7, 5990, 0]] },
  { k: 'shampooBebe', cat: 3, form: 1, cond: 0, units: 400, uk: 2, pack: 7, v: [[7, 4990, 0]] },
  // Vitaminas y suplementos
  { k: 'vitD3', cat: 4, form: 4, cond: 0, units: 60, uk: 1, pack: 7, off: 20, v: [[8, 7990, 0]] },
  { k: 'magnesio', cat: 4, form: 4, cond: 0, units: 60, uk: 0, pack: 4, v: [[8, 8990, 0]] },
  { k: 'omega3', cat: 4, form: 4, cond: 0, units: 90, uk: 1, pack: 10, off: 15, v: [[8, 11990, 0]] },
  { k: 'multivit', cat: 4, form: 4, cond: 0, units: 30, uk: 0, pack: 1, v: [[8, 6990, 0]] },
  { k: 'vitC', cat: 4, form: 2, cond: 0, units: 20, uk: 0, pack: 5, v: [[8, 4490, 0]] },
  { k: 'probiotico', cat: 4, form: 4, cond: 0, units: 30, uk: 1, pack: 6, v: [[8, 12990, 0]] },
  // Primeros auxilios
  { k: 'alcoholGel', cat: 5, form: 1, cond: 0, units: 250, uk: 2, pack: 10, v: [[5, 2990, 0]] },
  { k: 'apositos', cat: 5, form: 6, cond: 0, units: 40, uk: 4, pack: 1, v: [[5, 2490, 0]] },
  { k: 'gasa', cat: 5, form: 6, cond: 0, units: 10, uk: 4, pack: 0, v: [[5, 1990, 0]] },
  { k: 'venda', cat: 5, form: 6, cond: 0, units: 1, uk: 4, pack: 8, v: [[5, 1790, 0]] },
  { k: 'mascarillas', cat: 5, form: 6, cond: 0, units: 50, uk: 4, pack: 4, off: 20, v: [[5, 3990, 0]] },
  // Salud en casa
  { k: 'tensiometro', cat: 6, form: 7, cond: 0, units: 1, uk: 4, pack: 11, off: 15, v: [[9, 34990, 0]] },
  { k: 'termometro', cat: 6, form: 7, cond: 0, units: 1, uk: 4, pack: 4, v: [[9, 5990, 0]] },
  { k: 'oximetro', cat: 6, form: 7, cond: 0, units: 1, uk: 4, pack: 10, v: [[9, 19990, 0]] },
  { k: 'pastillero', cat: 6, form: 6, cond: 0, units: 1, uk: 4, pack: 2, v: [[9, 3990, 0]] },
];

// Compliance guard (Código Sanitario art. 100): no promotions on prescription medicines.
for (const b of BASES) if (b.off && b.cond >= 2) throw new Error(`[matico] promotion on prescription medicine ${b.k}`);

/** [id, base index, maker, price, list price (0 = no offer), bioeq] — everything else derives from the base. */
export type Tuple = [number, number, number, number, number, 0 | 1];

export interface ItemText { n: string; p: string; s?: string }
export interface Vocab { items: Record<string, ItemText>; makers: string[] }

export interface Product {
  id: number; base: number; key: string; name: string; pres: string; syn: string; maker: string; makerIdx: number;
  cat: number; form: number; cond: number; units: number; uk: number; price: number; orig: number; bioeq: boolean;
  cold: boolean; pack: number; off: number;
}

export const locale = (lang: Lang) => (lang === 'es' ? 'es-CL' : 'en-US');
/** Offer price ending in 990 (Chilean retail rounding). */
const offerPrice = (list: number, off: number) => Math.round((list * (1 - off / 100)) / 1000) * 1000 - 10;

let skel: Tuple[] | null = null;
/** Default ("relevance") order: categories interleaved so every batch is a mix, medicines first in each round. */
export function tuples(): Tuple[] {
  if (skel) return skel;
  const byCat: Tuple[][] = CAT_SLUGS.map(() => []);
  let id = 1;
  // variant 0 of every base first, then variant 1, … (so the first batch shows distinct products)
  const maxV = Math.max(...BASES.map((b) => b.v.length));
  const rows: { b: number; t: [number, number, number, number, 0 | 1] }[] = [];
  for (let vi = 0; vi < maxV; vi++) {
    BASES.forEach((b, bi) => {
      const v = b.v[vi];
      if (!v) return;
      const [maker, list, bio] = v;
      const price = b.off ? offerPrice(list, b.off) : list;
      rows.push({ b: bi, t: [bi, maker, price, b.off ? list : 0, bio] });
    });
  }
  rows.forEach((r) => byCat[BASES[r.b].cat].push([0, ...r.t] as Tuple));
  const pattern = [0, 1, 0, 2, 0, 4, 0, 3, 0, 5, 0, 6];
  const out: Tuple[] = [];
  const total = rows.length;
  while (out.length < total) {
    for (const c of pattern) {
      const next = byCat[c].shift() ?? byCat.find((l) => l.length)?.shift();
      if (next) { next[0] = id++; out.push(next); }
    }
  }
  skel = out;
  return out;
}

export const TOTAL = () => tuples().length;

export function decode(t: Tuple, v: Vocab): Product {
  const [id, bi, maker, price, orig, bio] = t;
  const b = BASES[bi];
  const tx = v.items[b.k];
  return {
    id, base: bi, key: b.k, name: tx.n, pres: tx.p, syn: tx.s ?? '', maker: v.makers[maker], makerIdx: maker,
    cat: b.cat, form: b.form, cond: b.cond, units: b.units, uk: b.uk, price, orig, bioeq: bio === 1,
    cold: !!b.cold, pack: b.pack, off: b.off ?? 0,
  };
}

/** Compact base table for the client (index = base id). */
export const baseTable = () => BASES.map((b) => [b.k, b.cat, b.form, b.cond, b.units, b.uk, b.pack, b.off ?? 0, b.cold ?? 0] as const);
export type BaseRow = ReturnType<typeof baseTable>[number];

/** Same active ingredient, strength and form (all variants of a base), cheapest first. */
export const alternatives = (all: Product[], p: Product) => all.filter((x) => x.base === p.base).sort((a, b) => a.price - b.price);

/** Products found in the simulated prescription of the "Subir receta" flow (cheapest bioequivalent of each). */
export const PRESCRIBED = ['losartan50', 'amoxicilina500'];

/** Delivery: comunas of the Región Metropolitana + "other region". Names in i18n `checkout.comunas`. */
export const COMUNAS = [2490, 2490, 2990, 2990, 2990, 3490, 3490, 3490, 3990, 5990];
export const REGION_IDX = COMUNAS.length - 1;
export const STORES = 3;

export const offers = (all: Product[]) => all.filter((p) => p.orig > 0).slice(0, 8);
