/** Cálculos de los planes de gasto. No tocan saldos ni estadísticas. */
import type { Plan, PlanItem, PlanStatus } from './types';

export function planStatus(p: Plan, today: string): PlanStatus {
  if (p.status !== 'auto') return p.status;
  if (today < p.start_date) return 'upcoming';
  if (today > p.end_date) return 'done';
  return 'active';
}

export function planSummary(p: Plan, all: PlanItem[]) {
  const items = all.filter((i) => i.plan_id === p.id).sort((a, b) => a.position - b.position || a.id - b.id);
  let estimated = 0;
  let spent = 0;
  let estimatedDone = 0;
  let done = 0;
  for (const i of items) {
    estimated += i.estimated_cents;
    if (i.done) {
      done++;
      spent += i.real_cents ?? 0;
      estimatedDone += i.estimated_cents;
    }
  }
  const budget = p.budget_cents;
  return {
    items, estimated, spent, done, pending: items.length - done,
    difference: estimated - spent,
    /** Ahorro (+) o desvío (-) de lo ya realizado frente a lo que se estimó para ello. */
    savedVsEstimate: estimatedDone - spent,
    remaining: budget === null ? null : budget - spent,
    percent: budget === null ? null : Math.round((spent * 100) / budget),
    estimateOverBudget: budget !== null && estimated > budget ? estimated - budget : 0,
  };
}

/** Lo estimado y lo pagado en cada categoría, de mayor a menor estimación. */
export function byCategory(items: PlanItem[]) {
  const map = new Map<number, { category_id: number; estimated: number; spent: number; count: number }>();
  for (const i of items) {
    const g = map.get(i.category_id) ?? { category_id: i.category_id, estimated: 0, spent: 0, count: 0 };
    g.estimated += i.estimated_cents;
    g.spent += i.done ? i.real_cents ?? 0 : 0;
    g.count++;
    map.set(i.category_id, g);
  }
  return [...map.values()].sort((a, b) => b.estimated - a.estimated || a.category_id - b.category_id);
}

export type PlanSort = 'date' | 'budget' | 'name';

export function sortPlans(plans: Plan[], by: PlanSort): Plan[] {
  return [...plans].sort((a, b) => {
    if (by === 'name') return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }) || a.id - b.id;
    if (by === 'budget') return (b.budget_cents ?? -1) - (a.budget_cents ?? -1) || a.id - b.id;
    return a.start_date.localeCompare(b.start_date) || a.id - b.id;
  });
}
