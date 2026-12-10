/**
 * Matico client: catalog (filters, search, sort, progressive rendering), product sheet, prescription upload,
 * cart drawer + checkout (prescription, delivery, data/consents, simulated payment), compliance dialog,
 * pharmacist consultation, large-text toggle. Called from onPage() → returns cleanup.
 *
 * URL is the source of truth for open UI. Main dialogs (?p, ?cart&step, ?filters) replace each other;
 * overlays (?receta, ?norma=<topic>, ?qf) stack on top of an open main dialog with their own history entry,
 * so Back closes the overlay first. Filter values (?cat ?cond ?bio ?q ?sort ?max) use setParams (no history).
 *
 * Privacy by design (Ley 19.628): the cart lines live in localStorage; the prescription only in sessionStorage;
 * personal data typed in the checkout is never stored.
 */
import { prefersReducedMotion, yieldToMain } from '../../../scripts/lifecycle';
import { onUrlState, openUi, closeUi, setParams, adoptDeepLink } from '../../../scripts/url-state';
import {
  tuples, decode, alternatives, CAT_SLUGS, COND_SLUGS, FORMS, UNIT_KINDS, PRESCRIBED, COMUNAS, REGION_IDX,
  type Product, type Vocab,
} from '../catalog';
import { money, unitPrice, ivaOf, fill, rutValid, rutFormat, norm } from '../format';

type Dict = Record<string, any>;
interface Data { lang: string; loc: string; sprite: string; batch: number; free: number; vocab: Vocab; packs: [string, string][]; s: Record<string, Dict> }
interface Line { id: number; q: number }
interface Cart { lines: Line[]; mode: 'home' | 'pickup'; comuna: number; win: number; store: number }
interface Rx { mode: 'e' | 'p'; folio?: string; file?: string }
interface RxState { rx: Rx | null; declare: boolean }
interface Order { id: string; email: string; eta: string; rx: boolean; retained: boolean }
interface Filters { cat: number; cond: string; bio: boolean; q: string; sort: string; max: number }

const MAIN_KEYS = ['p', 'cart', 'step', 'filters'];
const OVER_KEYS = ['receta', 'norma', 'qf'];
const UI_KEYS = [...MAIN_KEYS, ...OVER_KEYS];
const SORTS = ['rel', 'low', 'high', 'unit', 'az'];
const CONDS = ['vd', 'r', 'rr', 'rch', 'none'];
const TOPICS = ['receta', 'bioeq', 'precios', 'despacho', 'datos', 'consumidor'];
const MAX_ANY = 40000;
const AUTO_BATCHES = 4;
const CART_KEY = 'matico:cart:v1';
const RX_KEY = 'matico:rx:v1';
const ORDER_KEY = 'matico:order:v1';
const LARGE_KEY = 'matico:large';
const STEPS = ['cart', 'rx', 'ship', 'data', 'done'] as const;
type Step = (typeof STEPS)[number];

const store = (kind: 'local' | 'session') => ({
  get(k: string): string | null { try { return (kind === 'local' ? localStorage : sessionStorage).getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { (kind === 'local' ? localStorage : sessionStorage).setItem(k, v); } catch { /* private mode */ } },
  del(k: string) { try { (kind === 'local' ? localStorage : sessionStorage).removeItem(k); } catch { /* private mode */ } },
});
const LS = store('local');
const SS = store('session');
const parse = <T>(s: string | null, fallback: T): T => { try { return s ? (JSON.parse(s) as T) : fallback; } catch { return fallback; } };
const needsRx = (p: Product) => p.cond === 2 || p.cond === 3;
const isMed = (p: Product) => p.cond > 0;

export function initMatico(): (() => void) | void {
  const dataEl = document.getElementById('mt-data');
  const grid = document.querySelector<HTMLUListElement>('[data-grid]');
  if (!dataEl || !grid) return;
  const D = JSON.parse(dataEl.textContent || '{}') as Data;
  const S = D.s;
  const M = (clp: number) => money(clp, D.loc);
  const reduced = prefersReducedMotion();

  const ac = new AbortController();
  const signal = ac.signal;
  const timers = new Set<number>();
  const rafs = new Set<number>();
  const later = (fn: () => void, ms: number) => { const id = window.setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
  const stop = (id: number | undefined) => { if (id === undefined) return; clearTimeout(id); timers.delete(id); };
  const raf = (fn: () => void) => { const id = requestAnimationFrame(() => { rafs.delete(id); fn(); }); rafs.add(id); return id; };
  const frame = () => new Promise<void>((r) => raf(() => r()));
  const on = (el: EventTarget | null | undefined, ev: string, fn: (e: any) => void, opts: AddEventListenerOptions = {}) => el?.addEventListener(ev, fn, { ...opts, signal });
  const q = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
  const qa = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll(sel)] as T[];
  const h = (tag: string, cls = '', text = '') => { const el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; return el; };
  const svgUse = (form: number, size = 0) => {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    svg.setAttribute('aria-hidden', 'true');
    if (size) { svg.setAttribute('width', String(size)); svg.setAttribute('height', String(size)); }
    const use = document.createElementNS(ns, 'use');
    use.setAttribute('href', `${D.sprite}#${FORMS[form]}`);
    svg.append(use);
    return svg;
  };
  const condLabel = (p: Product) => (p.cond ? S.conds[COND_SLUGS[p.cond]] : '');
  const unitText = (p: Product) => {
    const up = unitPrice(p.price, p.units, p.uk);
    return up ? fill(S.card.per, { v: M(up.v), u: S.units[UNIT_KINDS[p.uk]] }) : '';
  };
  const paint = (el: HTMLElement, p: Product) => { const [a, b] = D.packs[p.pack]; el.style.setProperty('--pk', a); el.style.setProperty('--pk2', b); };

  // ---------------------------------------------------------------- Catalog data (deterministic, no fetch)
  const all = tuples().map((t) => decode(t, D.vocab));
  const byId = new Map(all.map((p) => [p.id, p]));
  const hay = new Map(all.map((p) => [p.id, norm(`${p.name} ${p.pres} ${p.syn} ${p.maker} ${S.cats[p.cat]} ${condLabel(p)}`)]));

  // ---------------------------------------------------------------- Toasts
  const toastsEl = q('[data-toasts]');
  const toast = (text: string) => {
    const el = h('div', 'mt-toast', text);
    toastsEl.append(el);
    while (toastsEl.children.length > 3) toastsEl.firstElementChild?.remove();
    later(() => { el.classList.add('is-out'); later(() => el.remove(), 260); }, 2800);
  };

  // ---------------------------------------------------------------- Cards
  const tpl = q<HTMLTemplateElement>('#mt-card-tpl');
  const makeCard = (p: Product): HTMLElement => {
    const li = tpl.content.firstElementChild!.cloneNode(true) as HTMLElement;
    li.dataset.id = String(p.id);
    paint(li, p);
    q('.mc__art', li).dataset.p = String(p.id);
    q('use', li).setAttribute('href', `${D.sprite}#${FORMS[p.form]}`);
    const off = q('.mc__off', li);
    off.hidden = !p.off;
    off.textContent = p.off ? fill(S.offers.off, { n: p.off }) : '';
    const slug = COND_SLUGS[p.cond];
    const cond = q('.mc__cond', li);
    cond.className = `mt-tag mt-tag--${slug || 'none'} mc__cond`;
    cond.hidden = !slug;
    cond.textContent = condLabel(p);
    q('.mc__bio', li).hidden = !p.bioeq;
    q('.mc__cold', li).hidden = !p.cold;
    const nameBtn = q('.mc__name button', li);
    nameBtn.dataset.p = String(p.id);
    nameBtn.textContent = p.name;
    nameBtn.setAttribute('aria-label', fill(S.card.view, { name: p.name }));
    q('.mc__pres', li).textContent = `${p.pres} · ${p.maker}`;
    q('.mc__price strong', li).textContent = M(p.price);
    const s = q('.mc__price s', li);
    s.hidden = !p.orig;
    s.textContent = p.orig ? fill(S.card.before, { v: M(p.orig) }) : '';
    q('.mc__unit', li).textContent = unitText(p) || ' ';
    const add = q('.mc__add', li);
    add.dataset.add = String(p.id);
    add.hidden = p.cond === 4;
    add.setAttribute('aria-label', fill(S.card.addLabel, { name: p.name }));
    q('span', add).textContent = S.card.add;
    q('.mc__store', li).hidden = p.cond !== 4;
    q('.mc__rx', li).hidden = !needsRx(p);
    return li;
  };

  // ---------------------------------------------------------------- Filters
  const F: Filters = { cat: -1, cond: '', bio: false, q: '', sort: 'rel', max: 0 };
  const readFilters = (url: URL) => {
    const sp = url.searchParams;
    F.cat = CAT_SLUGS.indexOf((sp.get('cat') || '') as (typeof CAT_SLUGS)[number]);
    F.cond = CONDS.includes(sp.get('cond') || '') ? sp.get('cond')! : '';
    F.bio = sp.get('bio') === '1';
    F.q = (sp.get('q') || '').slice(0, 60);
    F.sort = SORTS.includes(sp.get('sort') || '') ? sp.get('sort')! : 'rel';
    const mx = Number(sp.get('max'));
    F.max = mx >= 2000 && mx < MAX_ANY ? Math.round(mx / 1000) * 1000 : 0;
  };
  const filterParams = () => ({
    cat: F.cat >= 0 ? CAT_SLUGS[F.cat] : null, cond: F.cond || null, bio: F.bio ? '1' : null, q: F.q || null,
    sort: F.sort !== 'rel' ? F.sort : null, max: F.max ? String(F.max) : null,
  });
  const isFiltered = () => F.cat >= 0 || !!F.cond || F.bio || !!F.q || F.sort !== 'rel' || !!F.max;
  const unitKey = (p: Product) => unitPrice(p.price, p.units, p.uk)?.v ?? p.price;
  const collator = new Intl.Collator(D.loc);
  const compute = () => {
    let arr = all;
    if (F.cat >= 0) arr = arr.filter((p) => p.cat === F.cat);
    if (F.cond) arr = arr.filter((p) => (F.cond === 'none' ? p.cond === 0 : COND_SLUGS[p.cond] === F.cond));
    if (F.bio) arr = arr.filter((p) => p.bioeq);
    if (F.max) arr = arr.filter((p) => p.price <= F.max);
    if (F.q) {
      const terms = norm(F.q).split(/\s+/).filter(Boolean);
      arr = arr.filter((p) => { const s = hay.get(p.id)!; return terms.every((t) => s.includes(t)); });
    }
    const by: Record<string, (a: Product, b: Product) => number> = {
      rel: (a, b) => a.id - b.id, low: (a, b) => a.price - b.price || a.id - b.id, high: (a, b) => b.price - a.price || a.id - b.id,
      unit: (a, b) => unitKey(a) - unitKey(b) || a.id - b.id, az: (a, b) => collator.compare(a.name, b.name) || a.price - b.price,
    };
    return [...arr].sort(by[F.sort]);
  };

  const catalogSec = q('[data-catalog]');
  const sentinel = q('[data-sentinel]');
  const endEl = q('[data-end]');
  const emptyEl = q('[data-empty]');
  const countEl = q('[data-count]');
  const searchingEl = q('[data-searching]');
  const searchInput = q<HTMLInputElement>('#mt-q');
  const sortSelect = q<HTMLSelectElement>('[data-sort]');
  const maxRange = q<HTMLInputElement>('[data-f-max]');
  const maxOut = q('[data-f-max-out]');
  const bioBox = q<HTMLInputElement>('[data-bio]');
  const applyBtn = q('[data-f-apply]');
  const filterN = q('[data-filter-n]');

  let list: Product[] = all;
  let rendered = grid.children.length;
  let autoCount = 0;
  let gen = 0;

  /*
   * CLS guard (same as Brinco): the boxes of every batch that will load automatically are reserved up front by
   * "ghost" clones of a real card; incoming cards replace ghosts in place, so nothing below the grid ever moves.
   */
  const ghostTpl = grid.firstElementChild?.cloneNode(true) as HTMLElement | undefined;
  if (ghostTpl) {
    ghostTpl.dataset.ghost = '';
    ghostTpl.removeAttribute('data-id');
    ghostTpl.setAttribute('aria-hidden', 'true');
    ghostTpl.setAttribute('inert', '');
  }
  const syncGhosts = () => {
    if (!ghostTpl) return;
    const want = Math.max(0, Math.min((AUTO_BATCHES - autoCount) * D.batch, list.length - rendered));
    const have = qa(':scope > [data-ghost]', grid);
    if (have.length > want) have.slice(want).forEach((g) => g.remove());
    else if (have.length < want) {
      const frag = document.createDocumentFragment();
      for (let k = have.length; k < want; k++) frag.append(ghostTpl.cloneNode(true));
      grid.append(frag);
    }
  };
  const syncFilterUI = () => {
    const cat = F.cat >= 0 ? CAT_SLUGS[F.cat] : '';
    qa('[data-cat]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === cat)));
    qa('[data-cond]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cond === F.cond)));
    qa('[data-sortv]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sortv === F.sort)));
    sortSelect.value = F.sort;
    bioBox.checked = F.bio;
    maxRange.value = String(F.max || MAX_ANY);
    maxOut.textContent = F.max ? fill(S.filters.priceUpTo, { v: M(F.max) }) : S.filters.priceAny;
    const n = (F.cat >= 0 ? 1 : 0) + (F.cond ? 1 : 0) + (F.bio ? 1 : 0) + (F.max ? 1 : 0) + (F.q ? 1 : 0);
    filterN.hidden = n === 0;
    filterN.textContent = String(n);
  };
  const updateMeta = () => {
    const n = list.length;
    countEl.textContent = fill(S.catalog.results, { n });
    applyBtn.textContent = fill(S.filters.apply, { n });
    emptyEl.hidden = n > 0;
    searchingEl.hidden = !F.q;
    searchingEl.textContent = F.q ? fill(S.catalog.searching, { q: F.q }) : '';
    endEl.hidden = rendered < n || n <= D.batch;
    syncGhosts();
  };
  const renderMore = async () => {
    if (rendered >= list.length) return;
    const g = gen;
    const items = list.slice(rendered, rendered + D.batch);
    for (let i = 0; i < items.length; i += 8) {
      await frame();
      if (g !== gen) return;
      const frag = document.createDocumentFragment();
      for (const p of items.slice(i, i + 8)) {
        const card = makeCard(p);
        const ghost = grid.querySelector(':scope > [data-ghost]');
        if (ghost) ghost.replaceWith(card); // same box → no layout shift
        else frag.append(card);
      }
      grid.append(frag);
    }
    rendered += items.length;
    autoCount++;
    updateMeta();
    reobserve();
  };
  const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) renderMore(); }, { rootMargin: '1200px 0px' });
  const reobserve = () => {
    io.disconnect();
    if (rendered < list.length) io.observe(grid.querySelector(':scope > [data-ghost]') ?? sentinel);
  };

  const scrollToCatalog = () => {
    const top = catalogSec.getBoundingClientRect().top;
    if (top < 0 || top > innerHeight * 0.6) catalogSec.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };
  const applyFilters = (scroll = false) => {
    syncFilterUI();
    setParams(filterParams());
    gen++;
    list = compute();
    const first = list.slice(0, D.batch);
    grid.replaceChildren(...first.map(makeCard));
    rendered = first.length;
    autoCount = 0;
    updateMeta();
    if (scroll) scrollToCatalog();
    reobserve();
  };
  const resetFilters = () => { Object.assign(F, { cat: -1, cond: '', bio: false, q: '', sort: 'rel', max: 0 }); searchInput.value = ''; applyFilters(); };

  on(sortSelect, 'change', () => { F.sort = sortSelect.value; applyFilters(); });
  on(bioBox, 'change', () => { F.bio = bioBox.checked; applyFilters(); });
  let rangeT: number | undefined;
  on(maxRange, 'input', () => {
    const v = Number(maxRange.value);
    F.max = v >= MAX_ANY ? 0 : v;
    maxOut.textContent = F.max ? fill(S.filters.priceUpTo, { v: M(F.max) }) : S.filters.priceAny;
    stop(rangeT);
    rangeT = later(() => applyFilters(), 140);
  });
  let searchT: number | undefined;
  on(searchInput, 'input', () => {
    stop(searchT);
    searchT = later(() => { F.q = searchInput.value.trim().slice(0, 60); applyFilters(); }, 220);
  });
  on(q('[data-search]'), 'submit', (e: Event) => {
    e.preventDefault();
    stop(searchT);
    F.q = searchInput.value.trim().slice(0, 60);
    applyFilters(true);
    if (matchMedia('(max-width: 759px)').matches) searchInput.blur();
  });

  // ---------------------------------------------------------------- Cart state
  const loadCart = (): Cart => {
    const c = parse<Partial<Cart> | null>(LS.get(CART_KEY), null);
    const lines = Array.isArray(c?.lines) ? c!.lines.filter((l) => byId.has(l.id) && byId.get(l.id)!.cond !== 4 && l.q > 0) : [];
    return { mode: 'home', comuna: 0, win: 0, store: 0, ...(c ?? {}), lines } as Cart;
  };
  let cart = loadCart();
  const rxs: RxState = { rx: null, declare: false, ...parse<Partial<RxState>>(SS.get(RX_KEY), {}) };
  const saveCart = () => LS.set(CART_KEY, JSON.stringify(cart));
  const saveRx = () => SS.set(RX_KEY, JSON.stringify(rxs));
  const swapped = new Map<number, number>(); // line id → saving shown after a bioequivalent swap (memory only)

  const items = () => cart.lines.map((l) => ({ l, p: byId.get(l.id)! }));
  const rxLines = () => items().filter(({ p }) => needsRx(p));
  const hasCold = () => items().some(({ p }) => p.cold);
  const hasRetained = () => items().some(({ p }) => p.cond === 3);
  const rxOk = () => !rxLines().length || (!!rxs.rx && rxs.declare);
  const shipBlocked = () => cart.mode === 'home' && hasCold() && cart.comuna === REGION_IDX;
  const totals = () => {
    const sub = cart.lines.reduce((s, l) => s + byId.get(l.id)!.price * l.q, 0);
    const save = cart.lines.reduce((s, l) => { const p = byId.get(l.id)!; return s + (p.orig ? (p.orig - p.price) * l.q : 0); }, 0);
    const count = cart.lines.reduce((s, l) => s + l.q, 0);
    const freeOk = sub >= D.free;
    const ship = cart.lines.length === 0 || cart.mode === 'pickup' ? 0 : cart.comuna !== REGION_IDX && freeOk ? 0 : COMUNAS[cart.comuna];
    return { sub, save, count, freeOk, ship, remaining: Math.max(0, D.free - sub) };
  };

  const countBadge = q('[data-cart-count]');
  const liveEl = q('[data-cart-live]');
  const cartBtn = q('[data-open-cart]');
  const renderBadge = (bump = false) => {
    const t = totals();
    countBadge.textContent = String(t.count);
    countBadge.dataset.n = String(t.count);
    liveEl.textContent = fill(S.header.cartCount, { n: t.count });
    if (bump && !reduced) {
      countBadge.classList.remove('is-bump');
      void countBadge.offsetWidth;
      countBadge.classList.add('is-bump');
    }
  };
  const addToCart = (p: Product, n: number) => {
    if (p.cond === 4) return;
    const line = cart.lines.find((l) => l.id === p.id);
    if (line) line.q = Math.min(10, line.q + n);
    else cart.lines.push({ id: p.id, q: Math.min(10, n) });
    saveCart();
    renderBadge(true);
    if (cartDlg.open) renderCart();
  };
  const setQty = (id: number, n: number) => {
    if (n <= 0) { cart.lines = cart.lines.filter((l) => l.id !== id); swapped.delete(id); }
    else { const l = cart.lines.find((x) => x.id === id); if (l) l.q = Math.min(10, n); }
    saveCart();
    renderBadge(true);
    renderCart();
  };
  /** Cheapest bioequivalent of the same active ingredient, strength and form (medicines only). */
  const cheaperBio = (p: Product) => (isMed(p) ? alternatives(all, p).find((x) => x.bioeq && x.id !== p.id && x.price < p.price) : undefined);
  const swapLine = (id: number, to: number) => {
    const l = cart.lines.find((x) => x.id === id);
    const from = byId.get(id);
    const alt = byId.get(to);
    if (!l || !from || !alt) return;
    const saving = (from.price - alt.price) * l.q;
    const existing = cart.lines.find((x) => x.id === to);
    if (existing) { existing.q = Math.min(10, existing.q + l.q); cart.lines = cart.lines.filter((x) => x !== l); }
    else l.id = to;
    swapped.delete(id);
    swapped.set(to, saving);
    saveCart();
    renderBadge();
    renderCart();
  };

  const flashAdded = (btn: HTMLElement, label: string, restore: string) => {
    const txt = btn.querySelector('span') ?? btn;
    btn.classList.add('is-added');
    txt.textContent = label;
    later(() => { btn.classList.remove('is-added'); txt.textContent = restore; }, 1300);
  };

  // ---------------------------------------------------------------- Dialog plumbing
  const pd = q<HTMLDialogElement>('#mt-pd');
  const rxDlg = q<HTMLDialogElement>('#mt-rx');
  const cartDlg = q<HTMLDialogElement>('#mt-cart');
  const filtersDlg = q<HTMLDialogElement>('#mt-filters');
  const normaDlg = q<HTMLDialogElement>('#mt-norma');
  const qfDlg = q<HTMLDialogElement>('#mt-qf');
  const mains = [pd, cartDlg, filtersDlg];
  const overlays = [rxDlg, normaDlg, qfDlg];
  const openers = new Map<HTMLDialogElement, HTMLElement | null>();
  const clear = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, null]));
  const dialogFor = (params: Record<string, string>) =>
    params.p ? pd : params.cart ? cartDlg : params.filters ? filtersDlg : params.receta ? rxDlg : params.norma ? normaDlg : qfDlg;
  /** Open a URL-backed dialog: mains replace each other; overlays stack over a main with their own history entry. */
  const openKey = (params: Record<string, string>, opener?: HTMLElement | null) => {
    const target = dialogFor(params);
    const overlay = overlays.includes(target);
    if (opener !== undefined) openers.set(target, opener);
    const anyMain = mains.some((d) => d.open);
    const anyOver = overlays.some((d) => d.open);
    if (overlay) {
      if (anyOver) setParams({ ...clear(OVER_KEYS), ...params });
      else openUi(params);
    } else if (anyMain || anyOver) setParams({ ...clear(UI_KEYS), ...params });
    else openUi(params);
    sync(new URL(location.href));
  };
  const bindClose = (dlg: HTMLDialogElement, keys: string[], after?: () => void) => {
    on(dlg, 'close', () => {
      const url = new URL(location.href);
      if (keys.some((k) => url.searchParams.has(k))) closeUi(clear(keys));
      after?.();
      const o = openers.get(dlg);
      openers.delete(dlg);
      if (o?.isConnected && (!document.querySelector('dialog[open]') || o.closest('dialog[open]'))) o.focus({ preventScroll: true });
    });
    on(dlg, 'click', (e: MouseEvent) => { if (e.target === dlg) dlg.close(); });
    qa('[data-close]', dlg).forEach((b) => on(b, 'click', () => dlg.close()));
  };
  const show = (dlg: HTMLDialogElement) => { if (!dlg.open) dlg.showModal(); };

  // ---------------------------------------------------------------- Product sheet
  let pdProduct: Product | null = null;
  let pdQty = 1;
  const pdEl = (k: string) => q(`[data-pd-${k}]`, pd);
  const fillProduct = (p: Product) => {
    pdProduct = p;
    pdQty = 1;
    paint(pdEl('art'), p);
    pdEl('icon').setAttribute('href', `${D.sprite}#${FORMS[p.form]}`);
    pdEl('off').hidden = !p.off;
    pdEl('off').textContent = p.off ? fill(S.offers.off, { n: p.off }) : '';
    const tags = pdEl('tags');
    tags.replaceChildren();
    const slug = COND_SLUGS[p.cond];
    if (slug) tags.append(h('span', `mt-tag mt-tag--${slug}`, condLabel(p)));
    if (p.bioeq) tags.append(h('span', 'mt-tag mt-tag--bio', S.card.bioeq));
    if (p.cold) tags.append(h('span', 'mt-tag mt-tag--cold', S.card.cold));
    pdEl('name').textContent = p.name;
    pdEl('pres').textContent = p.pres;
    pdEl('price').textContent = M(p.price);
    pdEl('orig').hidden = !p.orig;
    pdEl('orig').textContent = p.orig ? fill(S.card.before, { v: M(p.orig) }) : '';
    const ut = unitText(p);
    pdEl('unit').hidden = !ut;
    pdEl('unit').textContent = ut ? `${S.product.unitPrice}: ${ut}` : '';
    pdEl('cond').dataset.c = slug || 'none';
    pdEl('cond-text').textContent = slug ? S.product.condText[slug] : S.product.notMed;
    pdEl('buy').hidden = p.cond === 4;
    pdEl('qty').textContent = '1';
    pdEl('done').hidden = true;
    pdEl('cold').hidden = !p.cold;
    // same active ingredient, strength and form
    const alts = alternatives(all, p);
    pdEl('alts').hidden = !isMed(p) || alts.length < 2;
    const altList = pdEl('alt-list');
    altList.replaceChildren(
      ...alts.map((a) => {
        const li = h('li', 'mt-alt');
        const cur = a.id === p.id;
        li.setAttribute('aria-current', String(cur));
        const name = h('span', 'mt-alt__name', a.maker);
        if (a.bioeq) name.append(h('span', 'mt-tag mt-tag--bio', S.card.bioeq));
        const side = h('span', 'mt-alt__side');
        side.append(h('strong', '', M(a.price)));
        if (!cur && a.price < p.price) side.append(h('span', 'mt-alt__save', fill(S.product.save, { amount: M(p.price - a.price) })));
        if (cur) side.append(h('span', 'mt-alt__meta', S.product.current));
        else {
          const b = h('button', 'mt-link', S.product.see) as HTMLButtonElement;
          b.type = 'button';
          b.dataset.p = String(a.id);
          b.setAttribute('aria-label', `${S.product.see}: ${a.name}, ${a.maker}`);
          side.append(b);
        }
        li.append(name, h('span', 'mt-alt__meta', unitText(a) || a.pres), side);
        return li;
      }),
    );
    const med = isMed(p);
    const dci = pdEl('dci');
    dci.textContent = med ? p.name.replace(/\s\d.*$/, '') : '';
    dci.parentElement!.hidden = !med;
    pdEl('maker-label').textContent = med ? S.product.maker : S.product.brand;
    pdEl('maker').textContent = p.maker;
    pdEl('reg-row').hidden = !med;
    pdEl('reg').textContent = med ? `F-${String(10000 + p.base * 271).slice(0, 5)}/26 (${S.product.regFake})` : '';
    pdEl('leaflet').hidden = !med;
    (pdEl('leaflet') as HTMLDetailsElement).open = false;
    pdEl('sample').hidden = !med;
    q('.mt-pd__info', pd).scrollTop = 0;
    pd.scrollTop = 0;
  };
  const showProduct = (id: number) => {
    const p = byId.get(id);
    if (!p) { setParams({ p: null }); return; }
    if (pdProduct?.id !== p.id || !pd.open) fillProduct(p);
    show(pd);
  };
  bindClose(pd, ['p'], () => { pdProduct = null; });
  on(pdEl('dec'), 'click', () => { pdQty = Math.max(1, pdQty - 1); pdEl('qty').textContent = String(pdQty); });
  on(pdEl('inc'), 'click', () => { pdQty = Math.min(10, pdQty + 1); pdEl('qty').textContent = String(pdQty); });
  on(pdEl('add'), 'click', async () => {
    if (!pdProduct) return;
    const p = pdProduct;
    flashAdded(pdEl('add'), S.product.added, S.product.add);
    await frame();
    await yieldToMain();
    addToCart(p, pdQty);
    pdEl('done').hidden = false;
  });
  on(pdEl('gocart'), 'click', () => openKey({ cart: '1' }, cartBtn));

  // ---------------------------------------------------------------- Prescription upload (simulated QF validation)
  const rxForm = q<HTMLFormElement>('[data-rx-form]', rxDlg);
  const rxWait = q('[data-rx-wait]', rxDlg);
  const rxOkEl = q('[data-rx-ok]', rxDlg);
  const rxAdd = q<HTMLButtonElement>('[data-rx-add]', rxDlg);
  const rxGo = q('[data-rx-gocart]', rxDlg);
  const prescribed = () => PRESCRIBED.map((k) => alternatives(all, all.find((p) => p.key === k)!).find((p) => p.bioeq)!).filter(Boolean);
  let rxTimer: number | undefined;
  const resetRx = () => {
    stop(rxTimer);
    rxForm.reset();
    rxForm.hidden = false;
    rxWait.hidden = true;
    rxOkEl.hidden = true;
    rxAdd.hidden = false;
    rxGo.hidden = true;
    syncRxMode();
    qa('.mt-err', rxForm).forEach((e) => (e.hidden = true));
    qa('[aria-invalid]', rxForm).forEach((e) => e.removeAttribute('aria-invalid'));
  };
  const syncRxMode = () => {
    const mode = (rxForm.elements.namedItem('mode') as RadioNodeList).value;
    qa('[data-rx-mode]', rxForm).forEach((g) => (g.hidden = g.dataset.rxMode !== mode));
  };
  const setErr = (form: ParentNode, name: string, bad: boolean) => {
    const e = q(`[data-err="${name}"]`, form);
    if (e) e.hidden = !bad;
    const input = q<HTMLInputElement>(`[name="${name}"]`, form);
    if (bad) input?.setAttribute('aria-invalid', 'true');
    else input?.removeAttribute('aria-invalid');
    return bad;
  };
  /** Focus the field of the first visible error (text errors live inside the <label>, checkbox errors right after it). */
  const focusFirstErr = (form: ParentNode) => {
    const e = qa('.mt-err:not([hidden])', form)[0];
    const input = e?.closest('label')?.querySelector('input, textarea, select') ?? e?.previousElementSibling?.querySelector('input');
    (input as HTMLElement | null | undefined)?.focus();
  };
  /** Clear a field's error as soon as the user corrects it. */
  const liveClear = (form: HTMLFormElement) => on(form, 'input', (e: Event) => {
    const el = e.target as HTMLInputElement;
    if (el.name && (el.getAttribute('aria-invalid') === 'true' || (el.type === 'checkbox' && el.checked))) setErr(form, el.name, false);
  });
  const showRx = () => { if (!rxDlg.open) { resetRx(); rxDlg.showModal(); } };
  liveClear(rxForm);
  bindClose(rxDlg, ['receta'], () => stop(rxTimer));
  on(rxForm, 'change', (e: Event) => { if ((e.target as HTMLInputElement).name === 'mode') syncRxMode(); });
  on(rxForm, 'submit', (e: Event) => {
    e.preventDefault();
    const fd = new FormData(rxForm);
    const mode = fd.get('mode') === 'p' ? 'p' : 'e';
    const folio = String(fd.get('folio') || '').replace(/\D/g, '');
    const rut = String(fd.get('rut') || '');
    const file = (rxForm.elements.namedItem('file') as HTMLInputElement).files?.[0];
    const bad = [
      mode === 'e' && setErr(rxForm, 'folio', !/^\d{6,12}$/.test(folio)),
      mode === 'e' && setErr(rxForm, 'rut', !rutValid(rut)),
      mode === 'p' && setErr(rxForm, 'file', !file),
      setErr(rxForm, 'consent', !fd.get('consent')),
    ];
    if (mode === 'p') { setErr(rxForm, 'folio', false); setErr(rxForm, 'rut', false); } else setErr(rxForm, 'file', false);
    if (bad.some(Boolean)) { focusFirstErr(rxForm); return; }
    rxForm.hidden = true;
    rxWait.hidden = false;
    rxTimer = later(() => {
      rxs.rx = mode === 'e' ? { mode, folio: `${'•'.repeat(Math.max(0, folio.length - 4))}${folio.slice(-4)}` } : { mode, file: file!.name.slice(0, 40) };
      rxs.declare = false;
      saveRx();
      const list = prescribed();
      q('[data-rx-list]', rxOkEl).replaceChildren(
        ...list.map((p) => {
          const li = h('li');
          li.append(h('strong', '', p.name), h('small', '', `${p.pres} · ${p.maker} · ${S.card.bioeq}`), h('b', '', M(p.price)));
          return li;
        }),
      );
      rxWait.hidden = true;
      rxOkEl.hidden = false;
      q<HTMLElement>('[data-rx-add]', rxOkEl).focus();
      coMsg.hidden = true;
      if (cartDlg.open) renderCart();
    }, reduced ? 700 : 1700);
  });
  on(rxAdd, 'click', async () => {
    flashAdded(rxAdd, S.rx.added, S.rx.addAll);
    await frame();
    await yieldToMain();
    for (const p of prescribed()) if (!cart.lines.some((l) => l.id === p.id)) addToCart(p, 1);
    toast(S.toast.rxAdded);
    later(() => { rxAdd.hidden = true; rxGo.hidden = false; rxGo.focus(); }, 600);
  });
  on(rxGo, 'click', () => {
    if (cartDlg.open) rxDlg.close();
    else openKey({ cart: '1', step: 'rx' }, cartBtn);
  });

  // ---------------------------------------------------------------- Cart drawer + checkout
  let view: Step = 'cart';
  let paying = false;
  const linesEl = q('[data-lines]', cartDlg);
  const coForm = q<HTMLFormElement>('[data-co-form]', cartDlg);
  const nextBtn = q<HTMLButtonElement>('[data-co-next]', cartDlg);
  const coMsg = q('[data-co-msg]', cartDlg);
  const lastOrder = () => parse<Order | null>(SS.get(ORDER_KEY), null);
  const etaText = () => {
    if (cart.mode === 'pickup') return `${S.checkout.pickup}: ${S.checkout.stores[cart.store]}`;
    if (cart.comuna === REGION_IDX) return `${S.checkout.comunas[cart.comuna]}: ${S.checkout.regionWindow}`;
    return `${S.checkout.comunas[cart.comuna]}: ${S.checkout.windows[cart.win]}`;
  };
  /** The furthest valid step at or before the requested one (deep links can't skip the prescription or delivery). */
  const resolveStep = (want: string | null): Step => {
    if (want === 'done' && lastOrder()) return 'done';
    if (!cart.lines.length) return 'cart';
    const w = (STEPS as readonly string[]).includes(want || '') && want !== 'done' ? (want as Step) : 'cart';
    if (w === 'cart') return 'cart';
    if (w === 'rx') return rxLines().length ? 'rx' : 'ship';
    if (!rxOk()) return 'rx';
    if (w === 'data' && shipBlocked()) return 'ship';
    return w;
  };
  const go = (v: Step, focus = true) => {
    view = v;
    setParams({ step: v === 'cart' ? null : v });
    coMsg.hidden = true;
    renderCart();
    cartDlg.scrollTop = 0;
    if (focus) {
      const title = q('[data-cart-title]', cartDlg);
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
  };
  const showCart = (step: string | null) => {
    const v = resolveStep(step);
    if (v !== (step || 'cart')) setParams({ step: v === 'cart' ? null : v });
    if (v !== view) coMsg.hidden = true;
    view = v;
    renderCart();
    show(cartDlg);
  };

  const renderLines = () => {
    const frag = document.createDocumentFragment();
    for (const { l, p } of items()) {
      const li = h('li', 'mt-line');
      li.dataset.id = String(p.id);
      const art = h('span', 'mt-line__art');
      paint(art, p);
      art.append(svgUse(p.form));
      const info = h('div', 'mt-line__info');
      info.append(h('span', 'mt-line__name', p.name), h('span', 'mt-line__meta', `${p.pres} · ${p.maker}`));
      if (p.cond) {
        const tag = h('span', `mt-tag mt-tag--${COND_SLUGS[p.cond]}`, needsRx(p) ? fill(S.cart.needsRx, { cond: condLabel(p).toLowerCase() }) : condLabel(p));
        tag.style.justifySelf = 'start';
        info.append(tag);
      }
      const price = h('span', 'mt-line__price', M(p.price * l.q));
      const ctrls = h('div', 'mt-line__ctrls');
      const step = h('div', 'mt-step mt-step--sm');
      step.setAttribute('role', 'group');
      step.setAttribute('aria-label', p.name);
      const dec = h('button', '', '−') as HTMLButtonElement;
      dec.type = 'button';
      dec.dataset.lineDec = String(p.id);
      dec.setAttribute('aria-label', fill(S.cart.less, { name: p.name }));
      const out = h('output', '', String(l.q));
      const inc = h('button', '', '+') as HTMLButtonElement;
      inc.type = 'button';
      inc.dataset.lineInc = String(p.id);
      inc.setAttribute('aria-label', fill(S.cart.more, { name: p.name }));
      inc.disabled = l.q >= 10;
      step.append(dec, out, inc);
      const rm = h('button', 'mt-line__rm', S.cart.remove.replace(/\s*\{name\}\s*/, '')) as HTMLButtonElement;
      rm.type = 'button';
      rm.dataset.lineRm = String(p.id);
      rm.setAttribute('aria-label', fill(S.cart.remove, { name: p.name }));
      ctrls.append(step, rm);
      li.append(art, info, price, ctrls);
      const alt = cheaperBio(p);
      const saved = swapped.get(p.id);
      if (saved) li.append(h('p', 'mt-line__swapped', fill(S.cart.swapped, { amount: M(saved) })));
      else if (alt) {
        const sw = h('p', 'mt-line__swap');
        const b = h('button', 'mt-btn mt-btn--dark', S.cart.swapBtn) as HTMLButtonElement;
        b.type = 'button';
        b.dataset.swap = String(p.id);
        b.dataset.to = String(alt.id);
        const txt = fill(S.cart.swap, { maker: alt.maker, amount: M((p.price - alt.price) * l.q) });
        b.setAttribute('aria-label', `${S.cart.swapBtn}: ${txt}`);
        sw.append(h('span', '', txt), b);
        li.append(sw);
      }
      frag.append(li);
    }
    linesEl.replaceChildren(frag);
  };

  const renderCart = () => {
    const t = totals();
    const empty = cart.lines.length === 0;
    if (empty && view !== 'done' && view !== 'cart') { view = 'cart'; setParams({ step: null }); }
    const rxN = rxLines().length;
    qa('[data-view]', cartDlg).forEach((v) => (v.hidden = v.dataset.view !== view));
    const idx = STEPS.indexOf(view);
    qa('[data-steps] li', cartDlg).forEach((li, i) => {
      li.classList.toggle('is-on', i <= idx);
      li.classList.toggle('is-skip', i === 1 && !rxN && view !== 'done');
      if (i === idx) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
    });
    q('[data-steps]', cartDlg).hidden = empty && view !== 'done';
    q('[data-co-back]', cartDlg).hidden = view === 'cart' || view === 'done';
    q('[data-cart-title]', cartDlg).textContent = view === 'cart' ? S.cart.title : S.cart.steps[idx];

    // cart view
    if (view === 'cart') renderLines();
    q('[data-cart-empty]', cartDlg).hidden = !empty;
    const prog = q('[data-ship-progress]', cartDlg);
    prog.hidden = empty;
    prog.classList.toggle('is-free', t.freeOk);
    q('[data-ship-text]', prog).textContent = t.freeOk ? S.cart.freeShipOk : fill(S.cart.freeShip, { amount: M(t.remaining) });
    q('[data-ship-bar]', prog).style.transform = `scaleX(${Math.min(1, t.sub / D.free)})`;

    // prescription view
    if (view === 'rx') {
      q('[data-rx-lines]', cartDlg).replaceChildren(
        ...rxLines().map(({ p }) => {
          const li = h('li', '', p.name);
          li.append(h('span', `mt-tag mt-tag--${COND_SLUGS[p.cond]}`, condLabel(p)));
          return li;
        }),
      );
      const box = q('[data-rx-box]', cartDlg);
      box.classList.toggle('is-ok', !!rxs.rx);
      q('[data-rx-status]', box).textContent = rxs.rx
        ? fill(S.checkout.rxAttached, { what: rxs.rx.mode === 'e' ? fill(S.checkout.rxElectronic, { folio: rxs.rx.folio ?? '' }) : fill(S.checkout.rxPaper, { file: rxs.rx.file ?? '' }) })
        : S.checkout.rxNone;
      q('[data-rx-attach]', box).textContent = rxs.rx ? S.checkout.rxChange : S.checkout.rxAdd;
      q('[data-rx-retained]', cartDlg).hidden = !hasRetained();
      q<HTMLInputElement>('[data-rx-declare]', cartDlg).checked = rxs.declare;
    }

    // delivery view
    if (view === 'ship') {
      const cold = hasCold();
      if (cold && cart.mode === 'home' && cart.win !== 0) { cart.win = 0; saveCart(); }
      qa('[data-mode]', cartDlg).forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === cart.mode)));
      q('[data-home-fields]', cartDlg).hidden = cart.mode !== 'home';
      q('[data-pickup-fields]', cartDlg).hidden = cart.mode !== 'pickup';
      q<HTMLSelectElement>('[data-comuna]', cartDlg).value = String(cart.comuna);
      const region = cart.comuna === REGION_IDX;
      qa('[data-win]', cartDlg).forEach((b) => {
        const i = Number(b.dataset.win);
        b.hidden = region;
        b.setAttribute('aria-checked', String(i === cart.win));
        b.setAttribute('aria-disabled', String(cold && i !== 0));
      });
      q('[data-region-window]', cartDlg).hidden = !region;
      qa('[data-store]', cartDlg).forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.store) === cart.store)));
      q('[data-cold-warn]', cartDlg).hidden = !cold;
      q('[data-cold-blocked]', cartDlg).hidden = !shipBlocked();
    }

    // data + payment view
    if (view === 'data') {
      q('[data-address-field]', cartDlg).hidden = cart.mode !== 'home';
      q('[data-health-row]', cartDlg).hidden = !rxN;
      q('[data-sum-eta]', cartDlg).textContent = `${S.checkout.eta}: ${etaText()}`;
    }

    // done view
    if (view === 'done') {
      const o = lastOrder();
      if (o) {
        q('[data-order-id]', cartDlg).textContent = fill(S.checkout.doneOrder, { id: o.id });
        q('[data-done-steps]', cartDlg).replaceChildren(...(o.rx ? S.checkout.doneSteps : S.checkout.doneStepsNoRx).map((s: string) => h('li', '', fill(s, { eta: o.eta }))));
        q('[data-done-mail]', cartDlg).textContent = fill(S.checkout.doneMail, { email: o.email });
        q('[data-done-retained]', cartDlg).hidden = !o.retained;
      }
    }

    // totals footer
    const foot = q('[data-totals]', cartDlg);
    foot.hidden = empty || view === 'done';
    const shipKnown = view === 'ship' || view === 'data';
    const total = t.sub + (shipKnown ? t.ship : 0);
    q('[data-sub]', foot).textContent = M(t.sub);
    q('[data-save-row]', foot).hidden = !t.save;
    q('[data-save]', foot).textContent = `-${M(t.save)}`;
    q('[data-shipcost]', foot).textContent = !shipKnown ? S.cart.shipLater : t.ship === 0 ? S.cart.free : M(t.ship);
    q('[data-total]', foot).textContent = M(total);
    q('[data-iva]', foot).textContent = fill(S.cart.iva, { amount: M(ivaOf(total)) });
    if (!paying) nextBtn.textContent = view === 'cart' ? S.cart.continue : view === 'data' ? fill(S.checkout.pay, { amount: M(total) }) : S.checkout.next;
  };

  const fail = (msg: string) => { coMsg.textContent = msg; coMsg.hidden = false; };
  const validateData = () => {
    const fd = new FormData(coForm);
    const val = (k: string) => String(fd.get(k) || '').trim();
    const phone = val('phone').replace(/\D/g, '').replace(/^56(?=\d{9}$)/, '');
    const bad = [
      setErr(coForm, 'name', val('name').length < 3),
      setErr(coForm, 'rut', !rutValid(val('rut'))),
      setErr(coForm, 'email', !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val('email'))),
      setErr(coForm, 'phone', phone.length !== 9),
      cart.mode === 'home' ? setErr(coForm, 'address', val('address').length < 5) : setErr(coForm, 'address', false),
      setErr(coForm, 'terms', !fd.get('terms')),
      rxLines().length ? setErr(coForm, 'health', !fd.get('health')) : setErr(coForm, 'health', false),
    ];
    if (bad.some(Boolean)) { focusFirstErr(coForm); return null; }
    return { email: val('email') };
  };
  const pay = (email: string) => {
    paying = true;
    nextBtn.disabled = true;
    nextBtn.textContent = S.checkout.paying;
    later(() => {
      const order: Order = {
        id: `MT-${Math.floor(10000 + Math.random() * 89999)}`, email, eta: etaText(), rx: rxLines().length > 0,
        retained: hasRetained() && rxs.rx?.mode === 'p',
      };
      SS.set(ORDER_KEY, JSON.stringify(order));
      cart = { ...cart, lines: [] };
      saveCart();
      rxs.rx = null;
      rxs.declare = false;
      saveRx();
      swapped.clear();
      coForm.reset();
      paying = false;
      nextBtn.disabled = false;
      renderBadge();
      go('done');
    }, reduced ? 500 : 1400);
  };
  on(nextBtn, 'click', async () => {
    if (paying) return;
    coMsg.hidden = true;
    if (view === 'cart') { go(rxLines().length ? 'rx' : 'ship'); return; }
    if (view === 'rx') { if (!rxOk()) { fail(S.checkout.rxBlocked); return; } go('ship'); return; }
    if (view === 'ship') { if (shipBlocked()) { fail(S.checkout.coldBlocked); return; } go('data'); return; }
    if (view === 'data') {
      const ok = validateData();
      if (!ok) return;
      await yieldToMain();
      pay(ok.email);
    }
  });
  on(q('[data-co-back]', cartDlg), 'click', () => {
    const prev: Record<string, Step> = { rx: 'cart', ship: rxLines().length ? 'rx' : 'cart', data: 'ship' };
    go(prev[view] ?? 'cart');
  });
  on(cartDlg, 'click', (e: MouseEvent) => {
    const t = e.target as Element;
    const dec = t.closest<HTMLElement>('[data-line-dec]');
    if (dec) { const id = Number(dec.dataset.lineDec); setQty(id, (cart.lines.find((l) => l.id === id)?.q ?? 1) - 1); return; }
    const inc = t.closest<HTMLElement>('[data-line-inc]');
    if (inc) { const id = Number(inc.dataset.lineInc); setQty(id, (cart.lines.find((l) => l.id === id)?.q ?? 0) + 1); return; }
    const rm = t.closest<HTMLElement>('[data-line-rm]');
    if (rm) { setQty(Number(rm.dataset.lineRm), 0); return; }
    const sw = t.closest<HTMLElement>('[data-swap]');
    if (sw) { swapLine(Number(sw.dataset.swap), Number(sw.dataset.to)); return; }
    const mode = t.closest<HTMLElement>('[data-mode]');
    if (mode) { cart.mode = mode.dataset.mode === 'pickup' ? 'pickup' : 'home'; saveCart(); coMsg.hidden = true; renderCart(); return; }
    const win = t.closest<HTMLElement>('[data-win]');
    if (win) { if (win.getAttribute('aria-disabled') === 'true') return; cart.win = Number(win.dataset.win); saveCart(); renderCart(); return; }
    const st = t.closest<HTMLElement>('[data-store]');
    if (st) { cart.store = Number(st.dataset.store); saveCart(); renderCart(); return; }
    if (t.closest('[data-cart-explore]') || t.closest('[data-done-close]')) { cartDlg.close(); later(() => catalogSec.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }), 60); }
  });
  on(q('[data-comuna]', cartDlg), 'change', (e: Event) => { cart.comuna = Number((e.target as HTMLSelectElement).value); saveCart(); coMsg.hidden = true; renderCart(); });
  on(q('[data-rx-declare]', cartDlg), 'change', (e: Event) => { rxs.declare = (e.target as HTMLInputElement).checked; saveRx(); coMsg.hidden = true; });
  on(coForm, 'submit', (e: Event) => { e.preventDefault(); nextBtn.click(); });
  liveClear(coForm);
  bindClose(cartDlg, ['cart', 'step'], () => { if (view === 'done') view = 'cart'; });

  // RUT fields: format on blur ("123456785" → "12.345.678-5")
  qa<HTMLInputElement>('[data-rut]').forEach((i) => on(i, 'blur', () => { if (i.value) i.value = rutFormat(i.value); }));

  // ---------------------------------------------------------------- Filters drawer
  bindClose(filtersDlg, ['filters']);
  on(applyBtn, 'click', () => { filtersDlg.close(); later(scrollToCatalog, 60); });

  // ---------------------------------------------------------------- Compliance dialog (tabs)
  const tabs = qa<HTMLButtonElement>('[data-tab]', normaDlg);
  const selectTab = (k: string, focus = false) => {
    tabs.forEach((t) => {
      const on_ = t.dataset.tab === k;
      t.setAttribute('aria-selected', String(on_));
      t.tabIndex = on_ ? 0 : -1;
      if (on_ && focus) t.focus();
      if (on_) t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    qa('[data-panel]', normaDlg).forEach((p) => (p.hidden = p.dataset.panel !== k));
  };
  const showNorma = (k: string) => {
    const topic = TOPICS.includes(k) ? k : TOPICS[0];
    selectTab(topic);
    show(normaDlg);
  };
  bindClose(normaDlg, ['norma']);
  tabs.forEach((t, i) => {
    on(t, 'click', () => { setParams({ norma: t.dataset.tab! }); selectTab(t.dataset.tab!); });
    on(t, 'keydown', (e: KeyboardEvent) => {
      const n = tabs.length;
      const to = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
      if (to < 0) return;
      e.preventDefault();
      const k = tabs[to].dataset.tab!;
      setParams({ norma: k });
      selectTab(k, true);
    });
  });

  // ---------------------------------------------------------------- Pharmacist consultation
  const qfForm = q<HTMLFormElement>('[data-qf-form]', qfDlg);
  const qfSent = q('[data-qf-sent]', qfDlg);
  const showQf = () => {
    if (qfDlg.open) return;
    qfForm.reset();
    qfForm.hidden = false;
    qfSent.hidden = true;
    qa('.mt-err', qfForm).forEach((e) => (e.hidden = true));
    qfDlg.showModal();
  };
  bindClose(qfDlg, ['qf']);
  liveClear(qfForm);
  on(qfForm, 'submit', (e: Event) => {
    e.preventDefault();
    const fd = new FormData(qfForm);
    const bad = [setErr(qfForm, 'message', String(fd.get('message') || '').trim().length < 3), setErr(qfForm, 'contact', String(fd.get('contact') || '').trim().length < 6)];
    if (bad.some(Boolean)) { focusFirstErr(qfForm); return; }
    qfForm.hidden = true;
    qfSent.hidden = false;
    qfSent.tabIndex = -1;
    qfSent.focus();
  });

  // ---------------------------------------------------------------- Large text (accessibility for older customers)
  const largeBtn = q('[data-large]');
  const setLarge = (v: boolean, announce = false) => {
    document.documentElement.classList.toggle('mt-large', v);
    largeBtn?.setAttribute('aria-pressed', String(v));
    if (announce) { LS.set(LARGE_KEY, v ? '1' : '0'); toast(v ? S.toast.large : S.toast.normal); }
  };
  setLarge(LS.get(LARGE_KEY) === '1');
  on(largeBtn, 'click', () => setLarge(largeBtn.getAttribute('aria-pressed') !== 'true', true));

  // ---------------------------------------------------------------- Delegated clicks (cards, triggers, chips)
  on(document, 'click', async (e: MouseEvent) => {
    const t = e.target as Element;
    const opener = t.closest<HTMLElement>('button, a');
    const add = t.closest<HTMLElement>('[data-add]');
    if (add) {
      const p = byId.get(Number(add.dataset.add));
      if (!p) return;
      flashAdded(add, S.card.added, S.card.add);
      await frame();
      await yieldToMain();
      addToCart(p, 1);
      toast(fill(S.toast.added, { name: p.name }));
      return;
    }
    const pv = t.closest<HTMLElement>('[data-p]');
    if (pv && !pv.closest('[data-ghost]')) { openKey({ p: pv.dataset.p! }, pd.open ? undefined : opener ?? pv); return; }
    if (t.closest('[data-open-cart]')) { openKey({ cart: '1' }, opener); return; }
    if (t.closest('[data-open-filters]')) { openKey({ filters: '1' }, opener); return; }
    if (t.closest('[data-open-rx]')) { openKey({ receta: '1' }, opener); return; }
    if (t.closest('[data-open-qf]')) { openKey({ qf: '1' }, opener); return; }
    const nm = t.closest<HTMLElement>('[data-norma-open]');
    if (nm) { openKey({ norma: nm.dataset.normaOpen || TOPICS[0] }, opener); return; }
    const jump = t.closest<HTMLElement>('[data-cat-jump]');
    if (jump) { F.cat = CAT_SLUGS.indexOf(jump.dataset.catJump as (typeof CAT_SLUGS)[number]); applyFilters(true); return; }
    const c = t.closest<HTMLElement>('[data-cat]');
    if (c) { F.cat = CAT_SLUGS.indexOf((c.dataset.cat || '') as (typeof CAT_SLUGS)[number]); applyFilters(); return; }
    const cd = t.closest<HTMLElement>('[data-cond]');
    if (cd) { F.cond = cd.dataset.cond || ''; applyFilters(); return; }
    const s = t.closest<HTMLElement>('[data-sortv]');
    if (s) { F.sort = s.dataset.sortv!; applyFilters(); return; }
    if (t.closest('[data-clear]')) { resetFilters(); return; }
    if (t.closest('[data-scroll-catalog]')) catalogSec.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
  });

  // ---------------------------------------------------------------- URL sync
  function sync(url: URL) {
    const sp = url.searchParams;
    const pid = sp.get('p');
    if (pid) showProduct(Number(pid));
    else if (pd.open) pd.close();
    if (sp.has('cart')) showCart(sp.get('step'));
    else if (cartDlg.open) cartDlg.close();
    if (sp.has('filters')) { if (!filtersDlg.open) { syncFilterUI(); updateMeta(); filtersDlg.showModal(); } }
    else if (filtersDlg.open) filtersDlg.close();
    // overlays last, so they stack above the main dialog
    if (sp.has('receta')) showRx();
    else if (rxDlg.open) rxDlg.close();
    const nt = sp.get('norma');
    if (nt) showNorma(nt);
    else if (normaDlg.open) normaDlg.close();
    if (sp.has('qf')) showQf();
    else if (qfDlg.open) qfDlg.close();
  }
  const offUrl = onUrlState((url) => {
    sync(url);
    // history entries hold older filter values: in-memory filters win
    setParams(filterParams());
  });

  // ---------------------------------------------------------------- Init
  readFilters(new URL(location.href));
  searchInput.value = F.q;
  syncFilterUI();
  if (isFiltered()) applyFilters();
  else updateMeta();
  reobserve();
  renderBadge();
  adoptDeepLink(UI_KEYS);
  sync(new URL(location.href));

  return () => {
    ac.abort();
    io.disconnect();
    offUrl();
    timers.forEach((id) => clearTimeout(id));
    rafs.forEach((id) => cancelAnimationFrame(id));
    [...overlays, ...mains].forEach((d) => d.open && d.close());
    document.documentElement.classList.remove('mt-large');
  };
}
