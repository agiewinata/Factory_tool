// Measures a page in the browser: on a computer everything has to stand in one column, and nowhere may it be wider than the window.

/** Things that are one piece although their parts stand next to each other: tables, charts, drawings, rows, forms' own buttons. */
const ONE_PIECE = 'table, svg, canvas, button, a, label, .row, .bars, .chart, .cal, .wbar, .wsec, .wh, .seg, .acts, .alinks, .silos, .scroll, .tl, [role=img]';

/** What is wrong with the page that is open; an empty list when it is fine. Runs inside the page. */
function measure(onePiece) {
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
  /** Two parts of the same block next to each other, both big enough to be a card or a tile. */
  const look = (e) => {
    if (e.matches(onePiece)) return;
    const parts = [...e.children].map((part) => [part, seen(part)]).filter(([, r]) => r);
    for (const [i, [a, x]] of parts.entries()) {
      const next = parts.slice(i + 1).find(([, y]) => Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 20 && (y.left >= x.right - 1 || x.left >= y.right - 1));
      // A label with its number on one line is fine: together they are one row of the column.
      const oneLine = e.matches('.kpis>div, .wfig>div, .duo>div, .htot>div');
      if (next && !oneLine) { wrong.push(`${name(e)}: ${name(a)} stands next to ${name(next[0])}`); break; }
    }
    for (const [part] of parts) look(part);
  };
  blocks.forEach(look);
  return [...new Set(wrong)];
}
export const layoutProblems = (p) => p.evaluate(`(${measure})(${JSON.stringify(ONE_PIECE)})`);
