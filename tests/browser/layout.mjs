// Measures a page in the browser: on a computer everything has to stand in one column with one line under a heading, and nowhere may it be wider than the window.

/** Things that are one piece although their parts stand next to each other: tables, drawings, the days and bars of a chart, rows of a list. */
const ONE_PIECE = 'table, svg, button, a, label, .row, .bars, .stack, .days, .months, .hours, .wbar, .wh, .silos, .tl, [role=img]';
/** From this size on (pixels) something is a card, a tile or a block, and not a word with its number on one line. */
const CARD = { width: 100, height: 44 };

/** What is wrong with the page that is open; an empty list when it is fine. Runs inside the page. */
function measure(onePiece, card) {
  const wrong = [], name = (e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().replace(/\s+/g, '.') : ''}`;
  const seen = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.position !== 'absolute' && s.position !== 'fixed' && s.visibility !== 'hidden' ? r : null; };
  const wide = document.documentElement.scrollWidth - innerWidth;
  if (wide > 0) wrong.push(`the page is ${wide}px wider than the window`);
  const main = document.querySelector('#wm');
  if (!main) return wrong;
  if (main.scrollWidth > main.clientWidth) wrong.push(`the page scrolls sideways by ${main.scrollWidth - main.clientWidth}px`);
  const blocks = [...main.children].filter((e) => !e.matches('.wbar') && seen(e));
  const lefts = new Set(blocks.map((e) => Math.round(e.getBoundingClientRect().left)));
  if (lefts.size > 1) wrong.push(`blocks start at different places: ${blocks.map((e) => `${name(e)} at ${Math.round(e.getBoundingClientRect().left)}`).join(', ')}`);
  /** Two parts of the same block next to each other, both big enough to be a card. */
  const look = (e) => {
    if (e.matches(onePiece)) return;
    const parts = [...e.children].map((part) => [part, seen(part)]).filter(([, r]) => r);
    const cards = parts.filter(([, r]) => r.width >= card.width && r.height >= card.height);
    for (const [i, [a, x]] of cards.entries()) {
      const next = cards.slice(i + 1).find(([, y]) => Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 20 && (y.left >= x.right - 1 || x.left >= y.right - 1));
      if (next) { wrong.push(`${name(e)}: ${name(a)} stands next to ${name(next[0])}`); break; }
    }
    for (const [part] of parts) look(part);
  };
  blocks.forEach(look);
  // A heading has a line below it, so the block under it must not start with one of its own.
  const line = (e, side) => e && seen(e) && parseFloat(getComputedStyle(e)[`border${side}Width`]) > 0;
  for (const heading of main.querySelectorAll('.wsec')) {
    const next = heading.nextElementSibling;
    if (line(heading, 'Bottom') && line(next, 'Top')) wrong.push(`two lines below each other under "${heading.innerText.split('\n')[0]}"`);
  }
  return [...new Set(wrong)];
}
export const layoutProblems = (p) => p.evaluate(`(${measure})(${JSON.stringify(ONE_PIECE)}, ${JSON.stringify(CARD)})`);
