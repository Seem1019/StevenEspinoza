import type { Scene } from '../../../showcase/types';

/**
 * Matico build (≈37 s) inside the simulated browser. Targets: data-build ids of BuildPreview.astro.
 * Messages: i18n `matico` → showcase.say.* / showcase.flags.*
 * Errors (all pharmacy-specific): an unreadable "receta retenida" tag, an offer badge on a prescription medicine
 * (not allowed: Código Sanitario art. 100), a wrong unit price, and the order tracker on top of the headline.
 */
const pile = (i: number) => ({ x: -304 * i + i * 9, y: i * 7, r: [0, 3, -2, 4][i] });

const scene: Scene = {
  id: 'matico',
  ns: 'matico',
  prefix: 'showcase',
  duration: 37,
  errors: [
    { id: 'tag-contrast', target: '[data-build=card3] .mpb-tag--rr', owner: 'design', flag: 'tagContrast', paint: { color: '#f5c98a' } },
    { id: 'promo-rx', target: '[data-build=card4] .mpb-off', owner: 'copy', flag: 'promoRx', paint: { opacity: '1' } },
    { id: 'unit-price', target: '[data-build=card2] .mpb-unit', owner: 'frontend', flag: 'unitPrice', swap: ['133', '331'] },
    { id: 'tracker-overlap', target: 'tracker', owner: 'frontend', flag: 'trackerOverlap', xf: { x: -170, y: 34 } },
  ],
  events: [
    { at: 0, do: 'phase', phase: 'kickoff' },
    { at: 0.1, do: 'spawn' },
    { at: 1.1, do: 'assign', to: 'design', say: 'aDesign' },
    { at: 1.4, do: 'assign', to: 'copy', say: 'aCopy' },
    { at: 1.7, do: 'assign', to: 'frontend', say: 'aFrontend' },
    { at: 2.0, do: 'assign', to: 'qa', status: 'idle', say: 'aQa' },

    { at: 2.4, do: 'phase', phase: 'build' },
    // Design: bars, header, categories, layout grid
    { at: 2.4, do: 'move', agent: 'design', target: 'header', anchor: 'tl' },
    { at: 3.0, do: 'reveal', target: 'strip', state: 'skeleton' },
    { at: 3.1, do: 'reveal', target: 'header', state: 'skeleton' },
    { at: 3.2, do: 'select', agent: 'design', target: 'header' },
    { at: 3.4, do: 'say', agent: 'design', say: 'dPalette' },
    { at: 3.8, do: 'reveal', target: 'cats', state: 'skeleton' },
    { at: 4.2, do: 'deselect', agent: 'design' },
    { at: 4.2, do: 'reveal', target: 'copy', state: 'skeleton' },
    { at: 4.3, do: 'reveal', target: 'tracker', state: 'skeleton' },
    { at: 4.3, do: 'grid', agent: 'design', target: 'copy', cols: 12 },
    { at: 4.6, do: 'reveal', target: 'law', state: 'skeleton' },
    { at: 4.8, do: 'reveal', target: 'toolbar', state: 'skeleton' },
    { at: 4.9, do: 'reveal', target: 'grid', state: 'skeleton' },
    { at: 5.0, do: 'reveal', target: 'header', state: 'content' },
    { at: 5.0, do: 'reveal', target: 'strip', state: 'content' },
    { at: 5.2, do: 'reveal', target: 'cats', state: 'content' },

    // Copy types the headline
    { at: 3.0, do: 'move', agent: 'copy', target: 'copy', anchor: 'l' },
    { at: 5.4, do: 'say', agent: 'copy', say: 'cHero' },
    { at: 6.2, do: 'reveal', target: 'copy', state: 'content' },
    { at: 6.2, do: 'type', agent: 'copy', target: '.mpb-h1', dur: 1.6 },
    { at: 8.0, do: 'type', agent: 'copy', target: '.mpb-sub', dur: 1.4 },

    // Frontend: the order tracker lands (in the wrong place)
    { at: 3.4, do: 'move', agent: 'frontend', target: 'tracker', anchor: 'center' },
    { at: 5.8, do: 'err', error: 'tracker-overlap' },
    { at: 5.8, do: 'reveal', target: 'tracker', state: 'content' },
    { at: 6.0, do: 'say', agent: 'frontend', say: 'fTracker' },

    // Copy: the compliance cards
    { at: 9.6, do: 'move', agent: 'copy', target: 'law', anchor: 'tl' },
    { at: 10.2, do: 'reveal', target: 'law', state: 'content' },
    { at: 10.4, do: 'say', agent: 'copy', say: 'cLaw' },
    { at: 10.2, do: 'grid', target: 'copy', cols: 0 },

    // Catalog: cards arrive in a pile and get dragged into columns
    { at: 9.0, do: 'move', agent: 'frontend', target: 'grid', anchor: 'tl' },
    { at: 9.8, do: 'reveal', target: 'toolbar', state: 'content' },
    { at: 10.0, do: 'reveal', target: 'grid', state: 'content' },
    { at: 10.0, do: 'place', target: 'card1', xf: pile(0) },
    { at: 10.0, do: 'place', target: 'card2', xf: pile(1) },
    { at: 10.0, do: 'place', target: 'card3', xf: pile(2) },
    { at: 10.0, do: 'place', target: 'card4', xf: pile(3) },
    { at: 10.0, do: 'err', error: 'tag-contrast' },
    { at: 10.0, do: 'err', error: 'promo-rx' },
    { at: 10.0, do: 'err', error: 'unit-price' },
    { at: 10.1, do: 'reveal', target: 'card1' },
    { at: 10.2, do: 'reveal', target: 'card2' },
    { at: 10.3, do: 'reveal', target: 'card3' },
    { at: 10.4, do: 'reveal', target: 'card4' },
    { at: 10.6, do: 'move', agent: 'frontend', target: 'card4', anchor: 't', dur: 0.5 },
    { at: 11.2, do: 'drag', agent: 'frontend', target: 'card4', dur: 0.8 },
    { at: 12.1, do: 'move', agent: 'frontend', target: 'card3', anchor: 't', dur: 0.45 },
    { at: 12.6, do: 'drag', agent: 'frontend', target: 'card3', dur: 0.7 },
    { at: 13.4, do: 'move', agent: 'frontend', target: 'card2', anchor: 't', dur: 0.4 },
    { at: 13.8, do: 'drag', agent: 'frontend', target: 'card2', dur: 0.6 },
    { at: 14.5, do: 'say', agent: 'frontend', say: 'fGrid' },

    // Design: condition tags; Copy and Design hand over; Design builds the cart and the footer
    { at: 11.0, do: 'move', agent: 'design', target: '[data-build=card1] .mpb-tags', anchor: 'l' },
    { at: 11.6, do: 'say', agent: 'design', say: 'dTags' },
    { at: 12.4, do: 'say', agent: 'copy', to: 'design', say: 'cMeet' },
    { at: 13.0, do: 'say', agent: 'design', to: 'copy', say: 'dMeet' },
    { at: 13.2, do: 'move', agent: 'design', target: 'cart', anchor: 'tl' },
    { at: 13.6, do: 'reveal', target: 'pharm', state: 'skeleton' },
    { at: 13.7, do: 'reveal', target: 'cart', state: 'skeleton' },
    { at: 13.9, do: 'reveal', target: 'footer', state: 'skeleton' },
    { at: 14.6, do: 'reveal', target: 'pharm', state: 'content' },
    { at: 14.8, do: 'move', agent: 'frontend', target: 'cart', anchor: 'center', dur: 0.6 },
    { at: 15.0, do: 'reveal', target: 'cart', state: 'content' },
    { at: 15.2, do: 'say', agent: 'frontend', say: 'fCart' },
    { at: 15.0, do: 'reveal', target: 'footer', state: 'content' },
    { at: 15.2, do: 'deliver', agent: 'design', say: 'dDone' },
    { at: 15.5, do: 'deliver', agent: 'copy', say: 'cDone' },
    { at: 16.0, do: 'reveal', target: 'tracker', state: 'motion' },
    { at: 16.0, do: 'reveal', target: 'cart', state: 'motion' },
    { at: 16.1, do: 'reveal', target: 'card1', state: 'motion' },
    { at: 16.3, do: 'deliver', agent: 'frontend', say: 'fDone' },

    // Review
    { at: 16.8, do: 'phase', phase: 'review' },
    { at: 16.8, do: 'assign', to: 'qa', say: 'aReview' },
    { at: 17.0, do: 'move', agent: 'qa', target: 'strip', anchor: 'tr' },
    { at: 17.7, do: 'sweep', agent: 'qa', dur: 4.2 },
    { at: 22.1, do: 'say', agent: 'qa', to: 'orch', say: 'qaFound' },
    { at: 22.3, do: 'deliver', agent: 'qa' },

    // Frontend: tracker back to its column, then the unit price
    { at: 22.6, do: 'assign', to: 'frontend', status: 'fixing', say: 'rTracker' },
    { at: 22.8, do: 'move', agent: 'frontend', target: 'tracker', anchor: 't' },
    { at: 23.6, do: 'select', agent: 'frontend', target: 'tracker' },
    { at: 23.8, do: 'drag', agent: 'frontend', target: 'tracker', error: 'tracker-overlap', dur: 0.8 },
    { at: 24.7, do: 'deselect', agent: 'frontend' },
    { at: 24.8, do: 'say', agent: 'frontend', say: 'fFixTracker' },
    { at: 25.4, do: 'assign', to: 'frontend', status: 'fixing', say: 'rUnit' },
    { at: 25.6, do: 'move', agent: 'frontend', target: '[data-build=card2] .mpb-unit', anchor: 'l' },
    { at: 26.4, do: 'select', agent: 'frontend', target: '[data-build=card2] .mpb-unit' },
    { at: 26.6, do: 'count', agent: 'frontend', target: '[data-build=card2] .mpb-unit', error: 'unit-price', dur: 0.9 },
    { at: 27.6, do: 'deselect', agent: 'frontend' },
    { at: 27.7, do: 'say', agent: 'frontend', say: 'fFixUnit' },

    // Copy: no offers on prescription medicines
    { at: 24.4, do: 'assign', to: 'copy', status: 'fixing', say: 'rPromo' },
    { at: 24.6, do: 'move', agent: 'copy', target: '[data-build=card4] .mpb-off', anchor: 'center' },
    { at: 25.5, do: 'select', agent: 'copy', target: '[data-build=card4] .mpb-off' },
    { at: 25.7, do: 'fix', agent: 'copy', error: 'promo-rx', dur: 0.6 },
    { at: 26.4, do: 'deselect', agent: 'copy' },
    { at: 26.5, do: 'say', agent: 'copy', say: 'cFixPromo' },

    // Design: readable "receta retenida" tag
    { at: 26.8, do: 'assign', to: 'design', status: 'fixing', say: 'rTag' },
    { at: 27.0, do: 'move', agent: 'design', target: '[data-build=cart] .mpb-tag--rr', anchor: 'center' },
    { at: 27.9, do: 'pick', agent: 'design', color: '#7a4300' },
    { at: 28.0, do: 'say', agent: 'design', say: 'dPick' },
    { at: 28.7, do: 'move', agent: 'design', target: '[data-build=card3] .mpb-tag--rr', anchor: 'center' },
    { at: 29.6, do: 'fix', agent: 'design', error: 'tag-contrast', dur: 0.6 },
    { at: 30.3, do: 'say', agent: 'design', say: 'dFixTag' },

    { at: 27.0, do: 'deliver', agent: 'copy' },
    { at: 28.2, do: 'deliver', agent: 'frontend' },
    { at: 30.7, do: 'deliver', agent: 'design' },
    { at: 31.0, do: 'assign', to: 'qa', say: 'aRecheck' },
    { at: 31.2, do: 'move', agent: 'qa', target: 'strip', anchor: 'tr', dur: 0.7 },
    { at: 32.0, do: 'sweep', agent: 'qa', dur: 2.2 },

    { at: 34.4, do: 'phase', phase: 'close' },
    { at: 34.4, do: 'say', agent: 'qa', to: 'orch', say: 'qaOk' },
    { at: 34.6, do: 'approve' },
    { at: 34.7, do: 'deliver', agent: 'qa' },
    { at: 36.4, do: 'park' },
  ],
};

export default scene;
