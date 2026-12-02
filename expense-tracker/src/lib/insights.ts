import type { Category, Expense, Settings } from '../data/types';
import { budgetStatus, categoryMap, fundBalance, inMonth, isBudgeted, isFund, risingCategories, sum } from './calc';
import { addMonths, daysInMonth, monthLabel, rs } from './format';

export type InsightTone = 'good' | 'warn' | 'bad' | 'info';
export interface Insight {
  tone: InsightTone;
  text: string;
}

const pct = (x: number) => `${Math.round(Math.abs(x) * 100)}%`;
const ratio = (x: number) => (x >= 10 ? Math.round(x).toString() : x.toFixed(1).replace(/\.0$/, ''));

/**
 * Plain-English observations for a month. `today` (YYYY-MM-DD) lets us talk
 * about "days left" when looking at the current month.
 */
export function generateInsights(
  categories: Category[],
  expenses: Expense[],
  settings: Settings,
  month: string,
  today: string,
): Insight[] {
  const out: Insight[] = [];
  const cats = categoryMap(categories);
  const name = (id: string) => cats.get(id)?.name ?? 'Unknown';
  const thisMonth = expenses.filter(inMonth(month)).filter(isBudgeted);
  const prevMonth = expenses.filter(inMonth(addMonths(month, -1))).filter(isBudgeted);
  const total = sum(thisMonth.map((e) => e.amount));

  if (!thisMonth.length) {
    out.push({ tone: 'info', text: `No expenses logged for ${monthLabel(month)} yet.` });
    return out;
  }

  const byCat = (list: Expense[]) => {
    const m = new Map<string, number>();
    for (const e of list) m.set(e.categoryId, (m.get(e.categoryId) ?? 0) + e.amount);
    return m;
  };
  const cur = byCat(thisMonth);
  const prev = byCat(prevMonth);

  // Top 3 categories (excluding rent — it's fixed and always on top)
  const top = [...cur.entries()]
    .filter(([id]) => id !== 'rent')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  if (top.length)
    out.push({
      tone: 'info',
      text: `Top ${top.length} spends${cur.has('rent') ? ' after rent' : ''}: ${top.map(([id, v]) => `${name(id)} (${rs(v)})`).join(', ')}.`,
    });

  // Biggest single expense
  const biggest = [...thisMonth].sort((a, b) => b.amount - a.amount).find((e) => e.categoryId !== 'rent');
  if (biggest)
    out.push({
      tone: 'info',
      text: `Biggest single expense: ${biggest.item} — ${rs(biggest.amount)} (${pct(biggest.amount / total)} of the month)${biggest.oneOff ? ', marked one-off' : ''}.`,
    });

  // Dining vs groceries
  const dining = cur.get('dining') ?? 0;
  const groceries = cur.get('groceries') ?? 0;
  if (dining > 0 && groceries > 0) {
    const r = dining / groceries;
    if (r >= 1.5) out.push({ tone: 'warn', text: `Dining out is ${ratio(r)}× groceries this month.` });
    else if (r <= 0.25) out.push({ tone: 'good', text: `Eating in: dining out is only ${pct(r)} of what you spent on groceries.` });
  } else if (dining > 0 && groceries === 0) {
    out.push({ tone: 'warn', text: `${rs(dining)} on dining out and nothing logged for groceries yet.` });
  }

  // Opposite movers vs last month (e.g. "Rides rose while Fuel fell")
  if (prevMonth.length) {
    const changes = categories
      .map((c) => {
        const a = prev.get(c.id) ?? 0;
        const b = cur.get(c.id) ?? 0;
        return { id: c.id, a, b, change: a > 0 ? b / a - 1 : 0 };
      })
      .filter((x) => x.a >= 1000 && x.b >= 0);
    const riser = [...changes].sort((a, b) => b.change - a.change)[0];
    const faller = [...changes].sort((a, b) => a.change - b.change)[0];
    // Prefer the classic fuel ↔ rides pair if it applies
    const fuel = changes.find((x) => x.id === 'fuel');
    const rides = changes.find((x) => x.id === 'rides');
    if (fuel && rides && rides.change > 0.15 && fuel.change < -0.15) {
      out.push({ tone: 'info', text: `${name('rides')} rose ${pct(rides.change)} while fuel fell ${pct(fuel.change)} — car off the road more?` });
    } else if (fuel && rides && fuel.change > 0.15 && rides.change < -0.15) {
      out.push({ tone: 'info', text: `Fuel rose ${pct(fuel.change)} while ${name('rides')} fell ${pct(rides.change)} — driving more, fewer rides.` });
    } else if (riser && faller && riser.change > 0.25 && faller.change < -0.25) {
      out.push({ tone: 'info', text: `${name(riser.id)} rose ${pct(riser.change)} while ${name(faller.id)} fell ${pct(faller.change)} vs ${monthLabel(addMonths(month, -1))}.` });
    }

    const prevTotal = sum(prevMonth.map((e) => e.amount));
    if (prevTotal > 0 && month < today.slice(0, 7)) {
      const d = total / prevTotal - 1;
      if (Math.abs(d) >= 0.05)
        out.push({
          tone: d > 0 ? 'warn' : 'good',
          text: `Total spending ${d > 0 ? 'up' : 'down'} ${pct(d)} on ${monthLabel(addMonths(month, -1))} (${rs(prevTotal)} → ${rs(total)}).`,
        });
    }
  }

  // Budgets
  // Funds that still have money cover their own overspend, so they don't count as "over budget".
  const fundBal = new Map(categories.filter(isFund).map((c) => [c.id, fundBalance(c, expenses, month)]));
  const status = budgetStatus(categories, expenses, month).filter((s) => !((fundBal.get(s.category.id) ?? -1) >= 0));
  const over = status.filter((s) => s.level === 'over');
  const warn = status.filter((s) => s.level === 'warn');
  if (over.length)
    out.push({
      tone: 'bad',
      text: `Over budget: ${over.map((s) => `${s.category.name} by ${rs(s.spent - s.budget)}`).join(', ')}.`,
    });
  if (warn.length) out.push({ tone: 'warn', text: `Close to the limit (80%+): ${warn.map((s) => s.category.name).join(', ')}.` });
  if (!over.length && !warn.length) out.push({ tone: 'good', text: 'Every category is under 80% of its budget. 👏' });

  // Pace for the current month
  if (month === today.slice(0, 7)) {
    const day = Number(today.slice(8, 10));
    const dim = daysInMonth(month);
    const variable = status.filter((s) => s.category.id !== 'rent');
    const varBudget = sum(variable.map((s) => s.budget));
    const varSpent = sum(variable.map((s) => s.spent));
    const expected = (varBudget * day) / dim;
    if (day >= 5 && varBudget > 0) {
      if (varSpent > expected * 1.1)
        out.push({ tone: 'warn', text: `Day ${day} of ${dim}: day-to-day spending is ${pct(varSpent / expected - 1)} ahead of pace. ${rs(Math.max(0, varBudget - varSpent) / Math.max(1, dim - day + 1))}/day left to stay on budget.` });
      else out.push({ tone: 'good', text: `Day ${day} of ${dim}: on pace. You can spend about ${rs(Math.max(0, varBudget - varSpent) / Math.max(1, dim - day + 1))}/day for the rest of the month.` });
    }
  }

  // Rising vs 3-month average
  for (const f of risingCategories(expenses, month).slice(0, 3))
    out.push({ tone: 'warn', text: `${name(f.categoryId)} is ${pct(f.change)} above its 3-month average (${rs(f.current)} vs ${rs(f.avg3)}).` });

  // One-offs
  const oneOffs = thisMonth.filter((e) => e.oneOff);
  if (oneOffs.length)
    out.push({
      tone: 'info',
      text: `${oneOffs.length} one-off expense${oneOffs.length > 1 ? 's' : ''} (${rs(sum(oneOffs.map((e) => e.amount)))}) kept out of the trends.`,
    });

  // Car fund
  // Funds
  for (const c of categories.filter(isFund)) {
    const bal = fundBal.get(c.id)!;
    const spent = cur.get(c.id) ?? 0;
    if (spent > c.budget)
      out.push({ tone: bal >= 0 ? 'info' : 'bad', text: `${c.name} (${rs(spent)}) dipped into its fund — balance now ${rs(bal)}.` });
    else if (bal < 0) out.push({ tone: 'bad', text: `The ${c.name} fund is ${rs(-bal)} in the red.` });
  }

  // Personal: who spends on what
  const p1Personal = sum(thisMonth.filter((e) => e.paidBy === 'p1' && cats.get(e.categoryId)?.kind === 'personal').map((e) => e.amount));
  const p2Personal = sum(thisMonth.filter((e) => e.paidBy === 'p2' && cats.get(e.categoryId)?.kind === 'personal').map((e) => e.amount));
  if (p1Personal + p2Personal > 0)
    out.push({
      tone: 'info',
      text: `Personal spending: ${settings.payerNames.p1} ${rs(p1Personal)}, ${settings.payerNames.p2} ${rs(p2Personal)}.`,
    });

  return out;
}
