import { test, expect } from './fixtures';
import { installReloadProbe, docState, expectSameDocument } from './helpers';

const PAGE = 'es/demos/matico/';

test('matico: product sheet → cart → prescription gate, overlays stack and Back unwinds them', async ({ page }) => {
  await installReloadProbe(page);
  await page.goto(PAGE);
  const { docId } = await docState(page);

  const card = page.locator('.mt-grid .mc', { hasText: 'Losartán 50 mg' }).first();
  await card.scrollIntoViewIfNeeded();
  await card.locator('.mc__name button').click();
  await expect(page.locator('#mt-pd')).toBeVisible();
  expect(page.url()).toMatch(/[?&]p=\d+/);
  // bioequivalent alternatives of the same active ingredient, cheapest first
  await expect(page.locator('[data-pd-alt-list] li')).toHaveCount(3);
  await expect(page.locator('[data-pd-unit]')).toContainText('$133 por comprimido');

  await page.locator('[data-pd-add]').click();
  await page.locator('[data-pd-gocart]').click();
  await expect(page.locator('#mt-cart')).toBeVisible();
  await expect(page.locator('#mt-pd')).toBeHidden();
  await expect(page.locator('[data-cart-count]')).toHaveText('1');

  // prescription step blocks until a prescription is attached and declared
  await page.locator('[data-co-next]').click();
  expect(page.url()).toContain('step=rx');
  await page.locator('[data-co-next]').click();
  await expect(page.locator('[data-co-msg]')).toBeVisible();

  // upload dialog stacks over the cart with its own history entry
  await page.locator('[data-rx-attach]').click();
  await expect(page.locator('#mt-rx')).toBeVisible();
  await expect(page.locator('#mt-cart')).toBeVisible();
  expect(page.url()).toContain('receta=1');
  await page.locator('#mt-rx button[type=submit]').click();
  await expect(page.locator('#mt-rx [data-err="folio"]')).toBeVisible();
  await page.locator('#mt-rx input[name=folio]').fill('12345678');
  await page.locator('#mt-rx input[name=rut]').fill('12.345.678-9');
  await page.locator('#mt-rx input[name=consent]').check();
  await page.locator('#mt-rx button[type=submit]').click();
  await expect(page.locator('#mt-rx [data-err="rut"]')).toBeVisible(); // wrong check digit
  await page.locator('#mt-rx input[name=rut]').fill('12.345.678-5');
  await page.locator('#mt-rx button[type=submit]').click();
  await expect(page.locator('[data-rx-ok]')).toBeVisible({ timeout: 5000 });

  // Back closes only the overlay
  await page.goBack();
  await expect(page.locator('#mt-rx')).toBeHidden();
  await expect(page.locator('#mt-cart')).toBeVisible();
  expect(page.url()).toContain('step=rx');
  await expect(page.locator('[data-rx-status]')).toContainText('••••5678');

  await page.locator('[data-rx-declare]').check();
  await page.locator('[data-co-next]').click();
  expect(page.url()).toContain('step=ship');
  await page.goBack();
  await expect(page.locator('#mt-cart')).toBeHidden();
  expect(page.url()).not.toMatch(/cart=|step=|receta=/);
  await expectSameDocument(page, docId);
});

test('matico: a deep link cannot skip the prescription step', async ({ page }) => {
  await page.goto(PAGE);
  await page.evaluate(() => localStorage.setItem('matico:cart:v1', JSON.stringify({ lines: [{ id: 17, q: 1 }] })));
  await page.goto(`${PAGE}?cart=1&step=data`);
  await expect(page.locator('#mt-cart')).toBeVisible();
  await expect(page.locator('[data-view="rx"]')).toBeVisible();
  expect(page.url()).toContain('step=rx');
  await page.goBack();
  await expect(page.locator('#mt-cart')).toBeHidden();
  expect(new URL(page.url()).pathname).toMatch(/\/es\/demos\/matico\/$/);
});

test('matico: filters live in the URL; search ignores accents', async ({ page }) => {
  await page.goto(`${PAGE}?cond=rr`);
  const cards = page.locator('.mt-grid > .mc:not([data-ghost])');
  await expect(cards).toHaveCount(6);
  await expect(page.locator('[data-filter-n]')).toHaveText('1');

  await page.locator('[data-open-filters]').click();
  await expect(page.locator('#mt-filters')).toBeVisible();
  expect(page.url()).toContain('filters=1');
  await page.locator('#mt-filters [data-bio]').check();
  await expect(page.locator('[data-f-apply]')).toHaveText('Ver 3 productos');
  await page.goBack();
  await expect(page.locator('#mt-filters')).toBeHidden();
  expect(page.url()).toContain('cond=rr');
  expect(page.url()).toContain('bio=1');

  await page.goto(PAGE);
  await page.locator('#mt-q').fill('losartan');
  await page.locator('#mt-q').press('Enter');
  await expect(cards).toHaveCount(3);
  expect(page.url()).toContain('q=losartan');
});

test('matico: compliance — no offers on prescription medicines, receta cheque is never purchasable, price list CSV', async ({ page, request }) => {
  for (const cond of ['r', 'rr']) {
    await page.goto(`${PAGE}?cond=${cond}`);
    const offers = await page.$$eval('.mt-grid > .mc:not([data-ghost]) .mc__off', (els) => els.filter((e) => !(e as HTMLElement).hidden).length);
    expect(offers, `offer badge on a ${cond} medicine`).toBe(0);
  }
  await page.goto(`${PAGE}?cond=rch`);
  const rch = page.locator('.mt-grid > .mc:not([data-ghost])');
  await expect(rch).toHaveCount(1);
  await expect(rch.locator('.mc__add')).toBeHidden();
  await expect(rch.locator('.mc__store')).toBeVisible();

  const csv = await (await request.get('es/demos/matico/precios.csv')).text();
  const rows = csv.trim().split(/\r\n/);
  expect(rows[0]).toContain('precio_por_unidad_clp');
  expect(rows).toHaveLength(73);
});

test('matico: cold-chain items cannot ship to another region', async ({ page }) => {
  await page.goto(PAGE);
  await page.locator('#mt-q').fill('insulina');
  await page.locator('#mt-q').press('Enter');
  const card = page.locator('.mt-grid > .mc:not([data-ghost])').first();
  await expect(card.locator('.mc__cold')).toBeVisible();
  await card.locator('.mc__add').click();
  await expect(page.locator('[data-cart-count]')).toHaveText('1');
  // attach a prescription so the cart can reach delivery
  await page.evaluate(() => sessionStorage.setItem('matico:rx:v1', JSON.stringify({ rx: { mode: 'e', folio: '••••5678' }, declare: true })));
  await page.goto(`${PAGE}?cart=1&step=ship`);
  await expect(page.locator('[data-cold-warn]')).toBeVisible();
  await page.locator('[data-comuna]').selectOption({ index: 9 });
  await expect(page.locator('[data-cold-blocked]')).toBeVisible();
  await page.locator('[data-co-next]').click();
  expect(page.url()).toContain('step=ship');
  await page.locator('[data-mode="pickup"]').click();
  await page.locator('[data-co-next]').click();
  expect(page.url()).toContain('step=data');
});

test('matico: compliance dialog deep link opens the right tab', async ({ page }) => {
  await page.goto(`en/demos/matico/?norma=precios`);
  await expect(page.locator('#mt-norma')).toBeVisible();
  await expect(page.locator('#mt-tab-precios')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#mt-panel-precios')).toBeVisible();
  await page.locator('#mt-tab-precios').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#mt-tab-despacho')).toHaveAttribute('aria-selected', 'true');
  expect(page.url()).toContain('norma=despacho');
  await page.keyboard.press('Escape');
  await expect(page.locator('#mt-norma')).toBeHidden();
  await expect(page).not.toHaveURL(/norma=/);
});
