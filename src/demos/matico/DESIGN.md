---
name: Matico
kind: pharmacy-ecommerce (Chile)
colors:
  slate-900: "#132B42"   # brand: logo tile, header CTA, footer, primary dark buttons
  slate-700: "#2A4763"
  slate-100: "#E3EBF2"
  mist: "#F1F5F8"        # alternate section surface (cool, never cream)
  white: "#FFFFFF"       # main canvas and cards
  ink: "#0E1B2B"         # text (16:1 on white)
  muted: "#4A5A6B"       # secondary text (7.1:1 on white)
  line: "#D5DEE6"
  copper: "#B4501F"      # the one action colour: add to cart, primary CTA (white text 5.1:1)
  copper-ink: "#9A4219"  # copper text on white / hover (6.6:1)
  copper-50: "#FBEFE8"   # promo tint (only on non-prescription products)
  bioeq: "#FFD447"       # Bioequivalente tag (ink text 13:1)
  vd: { fg: "#17663F", bg: "#E5F4EC" }    # venta directa
  r:  { fg: "#1D4F86", bg: "#E6EFF9" }    # receta simple
  rr: { fg: "#7A4300", bg: "#FFF0D9" }    # receta retenida
  rch: { fg: "#9B1F2A", bg: "#FBE9EB" }   # receta cheque (not sold online)
  cold: { fg: "#0C6378", bg: "#E1F3F7" }  # cadena de frío
  ok: "#17663F"
typography:
  family: "Atkinson Hyperlegible Next 400 / 700 (--font-matico): designed for low-vision readers; pharmacy customers skew older"
  h1: "clamp(2.1rem, 5vw, 3.5rem)/1.05 700 -0.02em"
  h2: "clamp(1.6rem, 3.2vw, 2.25rem)/1.15 700 -0.015em"
  h3: "1.125rem/1.3 700"
  body: "1.0625rem/1.55 400 (17px base: one step larger than the other demos)"
  small: "0.875rem/1.45 400"
  numbers: "tabular-nums on prices, unit prices, totals, steps"
spacing: [4, 8, 12, 16, 24, 32, 48, 64, 96]
radius: { sm: 6, md: 10, lg: 14, xl: 18 }
shadow:
  card: "0 0 0 1px #D5DEE6"
  lift: "0 0 0 1px #C7D3DE, 0 10px 28px -12px rgb(19 43 66 / .28)"
  float: "0 0 0 1px rgb(19 43 66 / .06), 0 18px 44px -14px rgb(19 43 66 / .32)"
motion:
  ease: "cubic-bezier(0.22, 1, 0.36, 1)"
  drawer: "cubic-bezier(0.32, 0.72, 0, 1)"
  durations: [160, 240, 360]
---

## Overview
Matico is a fictional Chilean online pharmacy (Región Metropolitana, despacho a todo Chile). The pitch for a real pharmacy client: "it sells like a modern store and complies like a pharmacy". Every screen shows the rules a Chilean pharmacy must follow online (condición de venta, receta validada por un químico farmacéutico, bioequivalentes, precio por unidad, datos de salud, derechos del consumidor) as **features**, not fine print. Tone: calm, precise, clinical but warm; short sentences; Chilean Spanish ("remedios", "carro", "despacho", "comuna", "boleta", "RUT"). Never alarmist, never medical advice.

It must look nothing like the other demos: not Brinco's loud black/vermilion discount store, not Turnio's forest SaaS, not Tesela's editorial monochrome. White canvas, deep slate, one copper action colour, and a small system of semantic colours for the sale conditions.

## Colors
- White canvas; `mist` alternates sections; `slate-900` for the logo tile, footer, dark buttons and the info strip text.
- `copper` is the only action colour (add, pay, upload prescription). Max one copper block per card; never as a background band.
- Semantic tags are the heart of the system and always come with a text label (never colour alone): Venta directa (green), Receta simple (blue), Receta retenida (amber), Receta cheque (red), Cadena de frío (cyan), Bioequivalente (yellow tag, ink text).
- Avoid the signature colours of real Chilean chains (solid green crosses, red/white or blue/white schemes). No crosses in the logo.

## Typography
Atkinson Hyperlegible Next, static 400 and 700 only (700 preloaded: it is the h1). Base size 17 px. Headings 700 with slight negative tracking and `text-wrap: balance`. Active ingredient (DCI) always first and bold; laboratory and presentation in `muted`. Prices 700 with tabular figures; unit price on its own line in `muted`. No italics, no monospace.

## Layout
Max width 1280, gutter clamp(16px, 4vw, 40px). Structure: info strip (36 px) → sticky header (logo, search, receta, carro) + category row → hero (copy left, live order-tracker mock right) → compliance band (6 cards, each opens the "cómo cumplimos" dialog) → offers row (only venta directa / non-medicines) → catalog (toolbar + grid 2/3/4 columns) → pharmacist band → FAQ → final band → legal footer. Sections 64–96 px vertical.

## Elevation & Depth
Hairline rings (`0 0 0 1px line`) instead of borders on cards; `lift` on hover via an `::after` opacity fade (never animating box-shadow). Dialogs and drawers use `float`. No glassmorphism, no gradients except a soft radial light behind product art.

## Shapes
Buttons radius 10, cards 14, dialogs 18, tags 6. No pills, no circles except status dots and the step markers. Product art: drawn packaging (box, bottle, tube, blister, inhaler, jar, vial, device) from one SVG sprite recoloured per product with CSS variables.

## Motion
- Feedback first: add-to-cart flips the button to "Agregado ✓" for 1.2 s, the cart count bumps (transform only).
- Hero tracker: the three order steps tick in sequence once after load (opacity/transform), then the courier dot travels along the route (transform loop, paused with reduced motion).
- Compliance cards and catalog cards reveal with CSS scroll-driven animations (`view()`, final state by default, inside `@supports` + `prefers-reduced-motion: no-preference`, `animation-timeline` through a `var()`).
- Dialogs: fade + 12 px rise; drawers slide from the right (bottom sheet on mobile for filters). Durations 160/240/360 ms.

## Components
Info strip · Header (logo, search with DCI/síntoma hint, "Subir receta", carro with count) · Category row (buttons that filter) · Hero with order-tracker mock · Compliance band → `?norma=` dialog with 6 tabs (law + "en esta tienda") · Offers row · Catalog toolbar (chips, sort, filters drawer `?filters=1`: condición de venta, solo bioequivalentes, precio máximo, orden) · Product card (art, condition tag, bioeq tag, DCI + strength, presentation, lab, price, unit price, add) · Product dialog `?p=` (DCI, presentation, registro ISP (ficticio), condición, bioeq alternatives with "ahorras", folleto summary, cold chain, add) · Prescription dialog `?receta=1` (electrónica: folio + RUT; papel: foto/PDF that never leaves the browser; simulated QF validation) · Cart drawer `?cart=1&step=rx|ship|data|pay|done` (bioeq suggestion per line, receta per line, comuna + franja or retiro, datos with RUT check and separate consents, resumen with total + plazo, confirmación) · Pharmacist dialog `?qf=1` · FAQ `<details>` · Legal footer (razón social, RUT, dirección, director técnico, autorizaciones, horarios, lista de precios CSV) · "Texto grande" toggle.

## Do's and Don'ts
- Do: DCI first; condition tag on every medicine; unit price everywhere; total with despacho and plazo before the pay button; separate, unticked consents; label every sample number and authorisation as fictional.
- Do: promotions only on venta directa and non-medicines (Código Sanitario art. 100).
- Don't: discounts, "más vendido" or urgency on prescription medicines; prescription items purchasable without a prescription; receta-cheque products in the cart; medical advice in copy; real chain names, real lab names, real drug brand names, real authorisation numbers.
- Don't: cream backgrounds, italic highlights, numbered labels, monospace labels, pills, purple-blue gradients, glassmorphism, emoji icons.

## Responsive Behavior
390 px: info strip shows one line; header = logo + receta icon + carro, search on its own row; category row scrolls horizontally; hero mock below the copy at reduced height; catalog 2 columns; drawers full width; filters as bottom sheet. 1440 px: hero 6/6, catalog 4 columns, footer 4 columns. Touch targets ≥ 44 px; no horizontal scroll.

## Agent Prompt Guide
"Chilean online pharmacy Matico: white canvas, deep slate #132B42, one copper #B4501F action colour, semantic tags for venta directa / receta simple / receta retenida / receta cheque / cadena de frío and a yellow Bioequivalente tag. Atkinson Hyperlegible Next 400/700, 17 px base. Show the regulation as features: receta validada por QF, bioequivalentes, precio por unidad con IVA, datos de salud, retracto. Invented brand, labs and numbers, clearly labelled."
