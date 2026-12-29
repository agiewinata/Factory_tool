// The demo only: starts the sample company in this browser and plays the days of the sample mill (sample/), each record at its own time.
import type { Id, Me, Mill, OrgData, Role } from './types';
import { COMPANY, STAFF, sampleSteps, type Step } from './sample';
import { dayKey } from './model/time.ts';

const DAYS = 90; // as far back as the app looks
const ORG = 'giling-demo';
/** The machines that every new mill starts with, as in create_org() in db/06_limits.sql. */
const MACHINES: [name: string, days: number][] = [['Pemecah kulit', 30], ['Pemutih', 60], ['Pengilap', 60], ['Pemilah warna', 90]];

export interface Sample { me: Me; data: OrgData; photos?: Record<string, string> }
const email = (role: keyof typeof STAFF) => `${STAFF[role]}@contoh.id`;

/** Ids that come out the same all day, so what someone marked as checked stays checked. */
function counter(day: string) {
  let last = 0;
  return (): Id => `d0000000-0000-4000-8000-${day.replaceAll('-', '').slice(2)}${String(++last).padStart(6, '0')}`;
}

/** A company with one mill and its people, and nothing recorded yet. */
function emptyCompany(newId: () => Id, at: string): Sample {
  const org_id = ORG, mill: Mill = {
    id: newId(), org_id, name: COMPANY.mill, capacity_t_day: COMPANY.capacity, milling_cost_per_kg: 450, byproduct_per_kg: 300, hpp_per_kg: 6500, het_per_kg: 13500, lat: null, lon: null, created_at: at,
  };
  const people = (Object.keys(STAFF) as (keyof typeof STAFF)[]).map((role) => ({ user_id: `demo-${role}`, email: email(role), role: role as Role }));
  const members = people.map(({ email, role }) => ({ id: newId(), org_id, mill_id: null, role, email, created_at: at }));
  return {
    me: { user: { id: 'demo-owner', email: email('owner') }, orgs: [{ id: org_id, name: COMPANY.name.id }], mine: [members[0]] },
    data: {
      orgId: org_id, mills: [mill], members, people: people.map(({ user_id, email }) => ({ user_id, email })), tax: { org_id, entity: 'person', regime: 'final05' },
      machines: MACHINES.map(([name, service_every_days]) => ({ id: newId(), mill_id: mill.id, name, service_every_days, last_service_on: dayKey(at), created_at: at })),
      farmers: [], buyers: [], stock: [], expenses: [], advances: [], advBal: [], orders: [], orderStatus: [], turnover: [], cash: [], adj: [], activity: [], permits: [], gate: [], buys: [], runs: [], sales: [],
    },
  };
}

/** Does one step at its own time, as the person who did it. */
type Play = (step: Pick<Step, 'at' | 'by' | 'table' | 'id' | 'row' | 'change'>) => void;

/** Starts the sample. `begin` puts the empty company in place; after that every step goes through the demo's own server. */
export function plantSample(now: number, begin: (sample: Sample) => void, play: Play): void {
  const newId = counter(dayKey(now)), start = new Date(now - DAYS * 86400000).toISOString(), sample = emptyCompany(newId, start), [mill] = sample.data.mills;
  begin(sample);
  sampleSteps({ orgId: ORG, millId: mill.id, now, days: DAYS, lang: 'id', newId, hasStaff: true }, sample.data.machines).forEach(play);
}
