/**
 * The summary under To buy / Bought: label, amount and small notes.
 * SAME RULES AS THE WEBSITE (`renderHome()` in app.js). Change both together;
 * `node scripts/parity-check.mjs` compares them.
 *
 * - Label: "To buy" (planned) or "Spent" (bought). Never "Left to spend": that word is only
 *   for the budget card (budget − spent − planned).
 * - All: counts an item when it and its board are in my budget; the others are "N excluded".
 * - One of my boards: counts items in my budget; a board with Budget off says "Not in your totals".
 * - A board shared with me: its items, "Not in your totals".
 * - Prices in another currency with no rate yet: "N without a EGP price".
 * - Hidden when the board shows its budget card (Budget on + an amount).
 */
export type SumItem = { price?: number | string | null; in_budget?: boolean | null; board_id?: string | null };
export type SumBoard = { id: string; in_budget?: boolean | null; budget?: number | string | null };

export function stashSummary<T extends SumItem>(o: {
  tab: 'tobuy' | 'bought';
  tabItems: T[];
  board: string; // 'all' or a board id
  ownBoards: SumBoard[];
  sharedBoard: boolean;
  cur: string;
  homeAmt: (it: T) => number | null;
}) {
  const own = o.ownBoards.find((b) => b.id === o.board);
  const boardIn = (id?: string | null) => {
    if (!id) return true;
    const b = o.ownBoards.find((x) => x.id === id);
    return b ? b.in_budget !== false : false;
  };
  const inTotals = o.sharedBoard
    ? o.tabItems
    : own
      ? o.tabItems.filter((i) => i.in_budget !== false)
      : o.tabItems.filter((i) => i.in_budget !== false && boardIn(i.board_id));
  let sum = 0, missing = 0;
  for (const i of inTotals) {
    if (i.price == null) continue;
    const a = o.homeAmt(i);
    if (a == null) missing++; else sum += a;
  }
  const notes: string[] = [];
  if (o.sharedBoard) notes.push('Not in your totals');
  const skipped = o.tabItems.length - inTotals.length;
  if (skipped) notes.push(skipped + ' excluded');
  if (missing) notes.push(missing + ' without a ' + o.cur + ' price');
  if (own && own.in_budget === false) notes.push('Not in your totals');
  const hasBudget = !!own && own.in_budget !== false && own.budget != null && own.budget !== '';
  return {
    label: o.tab === 'bought' ? 'Spent' : 'To buy',
    sum,
    notes,
    show: !hasBudget, // the budget card already shows the amounts
    budgetCard: !!own && own.in_budget !== false, // card, or "+ Add a budget" when there's no amount
  };
}

/** Budget card amounts (website `budgetHtml()`): items in my budget; Left = budget − spent − planned. */
export function budgetNumbers<T extends SumItem & { bought?: boolean | null }>(boardItems: T[], budget: number, homeAmt: (it: T) => number | null) {
  const add = (l: T[]) => l.filter((i) => i.in_budget !== false && i.price != null).reduce((a, i) => a + (homeAmt(i) ?? 0), 0);
  const spent = add(boardItems.filter((i) => i.bought));
  const planned = add(boardItems.filter((i) => !i.bought));
  return { spent, planned, left: budget - spent - planned };
}
