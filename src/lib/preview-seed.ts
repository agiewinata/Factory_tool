// The demo only: starts the sample company in this browser and plays the days of its three mills (sample/), each record at its own time.
import type { Id, Me, Mill, OrgData, PermitKind, Person, Role } from './types';
import { COMPANY, MILLS, sampleSteps, type Step } from './sample';
import type { MillFacts, Staff } from './sample/mills.ts';
import { addDays, dayKey, daysBetween, monthStart } from './model/time.ts';

const ORG = 'giling-demo';
/** The machines that every new mill starts with, as in create_org() in db/06_limits.sql. */
const MACHINES: [name: string, days: number][] = [['Pemecah kulit', 30], ['Pemutih', 60], ['Pengilap', 60], ['Pemilah warna', 90]];

/** The permits that have their paper with them, and how that file is called. */
const PAPERS: Partial<Record<PermitKind, string>> = { nib: 'NIB PB Sumber Rejeki.pdf', scale: 'Surat tera.pdf', halal: 'Sertifikat halal.pdf' };

export interface Sample { me: Me; data: OrgData; /** Photos and documents that were added, by their address. */ blobs: Record<string, string> }
/** The first day: a whole year and the last three months of the year before it, or a bit more. */
const firstDay = (today: string) => { const [year, month] = today.split('-').map(Number); return monthStart(year, month - 16); };

/** Ids that come out the same all day, so what someone marked as checked stays checked. */
function counter(day: string) {
  let last = 0;
  return (): Id => `d0000000-0000-4000-8000-${day.replaceAll('-', '').slice(2)}${String(++last).padStart(6, '0')}`;
}

const person = (name: string): Person => ({ user_id: name === MILLS[0].staff.owner ? 'demo-owner' : `demo-${name}`, email: `${name}@contoh.id` });

/** A company with its mills and people, and nothing recorded yet. */
function emptyCompany(newId: () => Id, at: string): Sample {
  const org_id = ORG;
  const mills = MILLS.map((facts): Mill => ({ id: newId(), org_id, name: facts.name, capacity_t_day: facts.capacity, milling_cost_per_kg: 0, byproduct_per_kg: 0, hpp_per_kg: 0, het_per_kg: 0, lat: null, lon: null, created_at: at }));
  // The owner and the accountant work for all mills, the others at one.
  const jobs = MILLS.flatMap(({ staff }, i) => (Object.entries(staff) as [Role, string][]).map(([role, name]) => ({ role, ...person(name), mill_id: role === 'owner' || role === 'accountant' ? null : mills[i].id })));
  const team = [...new Map(jobs.map((job) => [job.email, job])).values()];
  const members = team.map(({ role, email, mill_id }) => ({ id: newId(), org_id, mill_id, role, email, created_at: at }));
  return {
    me: { user: { id: 'demo-owner', email: person(MILLS[0].staff.owner).email }, orgs: [{ id: org_id, name: COMPANY.id }], mine: [members[0]] }, blobs: {},
    data: {
      orgId: org_id, mills, members, people: team.map(({ user_id, email }) => ({ user_id, email })), tax: { org_id, entity: 'person', regime: 'final05' },
      machines: mills.flatMap(({ id: mill_id }) => MACHINES.map(([name, service_every_days]) => ({ id: newId(), mill_id, name, service_every_days, last_service_on: dayKey(at), created_at: at }))),
      farmers: [], buyers: [], stock: [], expenses: [], advances: [], advBal: [], orders: [], orderStatus: [], turnover: [], cash: [], adj: [], activity: [], permits: [], notices: [], files: [], sold: [], firstYear: null,
      gate: [], buys: [], runs: [], sales: [], riceToday: [], tollOwners: [], tollTerms: [], tollLots: [], tollRuns: [], tollOuts: [], tollFees: [], sheets: [], devices: [], drying: [], plantings: [], debts: [], imports: [],
    },
  };
}

/** Does one step at its own time, as the person who did it. */
type Play = (step: Step, who: Person) => void;

/** Starts the sample. `begin` puts the empty company in place; after that every step goes through the demo's own server. */
export function plantSample(now: number, begin: (sample: Sample) => void, play: Play): void {
  const today = dayKey(now), days = daysBetween(firstDay(today), today), start = new Date(`${addDays(today, -days)}T06:00:00+07:00`).toISOString();
  const newId = counter(today), sample = emptyCompany(newId, start);
  begin(sample);
  sample.data.mills.map((m) => m.id).forEach((millId, i) => {
    const facts: MillFacts = MILLS[i], people = Object.fromEntries(Object.entries(facts.staff).map(([role, name]) => [role, person(name)])) as Record<Staff, Person>;
    const steps = sampleSteps({ orgId: ORG, millId, facts, now, days, lang: 'id', newId, hasStaff: true }, sample.data.machines.filter((m) => m.mill_id === millId), !i);
    for (const step of steps) play(step, people[step.by]);
  });
  for (const { id: permit_id, kind } of sample.data.permits) {
    const id = newId(), name = PAPERS[kind];
    if (name) play({ table: 'files', at: start, by: 'owner', id, row: { id, org_id: ORG, permit_id, notice_id: null, name, type: 'application/pdf', size: 640 } }, person(MILLS[0].staff.owner));
  }
}
