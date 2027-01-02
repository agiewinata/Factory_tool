// Keeping the screen and the server in step: send what waits on this phone, fetch what others changed, show the result.
import { errMsg, toast } from './actions';
import { loadOrg, sameData } from './load';
import { flush, outbox, withPending } from './outbox';
import * as records from './records';
import { forgetCompanies, savedCompany, saved } from './storage';
import { getBase, set } from './store';
import { isRetryable } from './sync';
import { gateDone } from './view';
import type { Id, OrgData } from './types';

const S = () => getBase().S;

/** Trucks that were weighed are marked done on the server, once nothing else waits on this phone. */
async function closeTrucks() {
  for (const id of gateDone()) {
    const error = await records.change('gate_visits', id, { done_at: new Date().toISOString() }).then(() => null, (e) => e);
    if (error && isRetryable(error)) return;
    saved.set('giling:gatedone', gateDone().filter((x) => x !== id));
  }
}

/** Sends what is waiting, then shows the result. With andRefresh, also fetches what others changed. */
export async function sendOutbox({ andRefresh = false } = {}) {
  const { sent, failed, offline } = await flush();
  if (!offline && !outbox().length) await closeTrucks();
  set({ online: !offline && navigator.onLine });
  if (failed.length) toast((failed.length > 1 ? getBase().t('refusedN')(failed.length) + ' ' : '') + errMsg(failed[0].error));
  return refresh({ fetch: andRefresh || sent > 0 || failed.length > 0 });
}

/** What a person does where, to see that it changed. */
const jobsIn = (rows: { org_id: Id; mill_id: Id | null; role: string; email: string }[], org: Id) =>
  rows.filter((m) => m.org_id === org && m.email === S().email).map((m) => `${m.mill_id}:${m.role}`).sort().join();
let onNewJob = async () => {};
/** lib/session.ts reads again who this is. */
export const whenJobChanges = (run: () => Promise<void>): void => { onNewJob = run; };
/** Somebody got another job, or none: what the old one could see goes from this phone, and everything comes down again as the new one sees it. */
async function loadAgain(org: Id, had: OrgData | null): Promise<OrgData> {
  const next = await loadOrg(org, had);
  if (jobsIn(next.members, org) === jobsIn(S().mine, org)) return next;
  forgetCompanies([]);
  set({ books: {}, years: {} });
  await onNewJob();
  return loadOrg(org);
}

/** fetch: download changes first. force: draw even if nothing changed. */
interface Options { fetch?: boolean; force?: boolean }
let shown = ''; // what was waiting on this phone when the screen was last drawn
async function run({ fetch = true, force = false }: Options) {
  const { orgId: org, raw } = S();
  const have = raw && raw.orgId === org ? raw : null;
  let next = have ?? savedCompany(org!), online = S().online;
  if (fetch) {
    try {
      next = await loadAgain(org!, have);
      online = true;
    } catch (e) {
      if (!isRetryable(e)) toast(errMsg(e));
      online = false;
    }
  }
  if (org !== S().orgId || !S().user) return; // switched company or signed out in the meantime
  const waiting = [org, online, ...outbox().map((x) => x.row.id), ...gateDone()].join();
  const changed = force || waiting !== shown || !S().data || !have || !sameData(have, next);
  shown = waiting;
  set({ raw: next, online, ...(changed ? { data: withPending(next, org!) } : {}) });
}

let running: Promise<void> | null = null;
let again: Options | null = null;
/** Brings the screen up to date. One at a time: an ask during another runs right after it. */
export function refresh(options: Options = {}): Promise<void> {
  if (!S().user || !S().orgId) return Promise.resolve();
  if (running) {
    again = { fetch: (options.fetch ?? true) || again?.fetch, force: options.force || again?.force };
    return running;
  }
  running = run(options).finally(() => {
    running = null;
    if (again) { const next = again; again = null; refresh(next); }
  });
  return running;
}
/** Shows a record straight away, before it is sent. */
export function showPending() {
  const { raw, orgId } = S();
  if (raw && orgId) set({ data: withPending(raw, orgId) });
}
