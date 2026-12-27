// Everything that writes a record. New records go through the outbox on this phone (db.queue), so they also work
// with no signal; changes to saved records (paid, approve, delete, settings) need signal.
// The database checks every one of these again: who may do it, and whether the numbers make sense.
import * as db from './db';
import * as M from './model';
import { closeSheet, errMsg, onSession, openMill, openNewOrg, recovered, refresh, refuse, sendOutbox, setAuthMode, toast } from './actions';
import { getApp, getBase, set } from './store';
import { makeDemo } from './demo';
import type { Values } from '@/components/ui/Form';
import type { Id, Machine, Mill } from './types';

const t: ReturnType<typeof getBase>['t'] = (k) => getBase().t(k);
const num = (x: string | null | undefined) => (x === '' || x == null ? null : Number(x));
export const today = () => M.dayKey(Date.now());
const nowIso = () => new Date().toISOString();
/** The company that is open. */
const org = () => getApp().S.orgId!;

export const sendNow = () => { sendOutbox(); };

/** A change to a saved record, with the message to show. Says why when it is refused. */
async function change(table: string, id: Id, values: Record<string, unknown>, done: string, force = true) {
  try {
    await db.update(table, { id }, values);
    toast(done);
    await refresh({ force });
  } catch (e) { toast(errMsg(e)); }
}

// ------------------------------------------------------------ one tap

/** Deletes a record (it is hidden, never removed for good). */
export async function hideRecord(table: string, id: Id) {
  if (confirm(t('hideQ'))) await change(table, id, { deleted_at: nowIso() }, t('hidden'), false);
}
export async function markPaid(table: 'paddy_purchases' | 'sales', id: Id) {
  if (confirm(t('payQ'))) await change(table, id, { paid: true }, t('paidOk'), false);
}
export const markServiced = (machineId: Id) => change('machines', machineId, { last_service_on: getApp().V.day }, t('servicedOk'), false);
export async function closeOrder(id: Id) {
  if (confirm(t('closeQ'))) await change('orders', id, { closed_at: nowIso() }, t('closed'));
}
/** The owner says yes to an advance, an expense, or paying a farmer above the limit. */
export function approve(table: 'advances' | 'expenses' | 'pay', id: Id) {
  return table === 'pay' ? change('paddy_purchases', id, { pay_ok_at: nowIso() }, t('okDone')) : change(table, id, { approved_at: nowIso() }, t('okDone'));
}
export async function refuseRecord(table: 'advances' | 'expenses', id: Id) {
  if (confirm(t('okNoQ'))) await change(table, id, { deleted_at: nowIso() }, t('okRefused'));
}
export const togglePhotoRule = (m: Mill) => change('mills', m.id, { need_photo: !m.need_photo }, t('setSaved'));
/** Erases a farmer's or buyer's phone number and village (UU PDP). */
export async function erasePerson(table: 'farmers' | 'buyers', id: Id) {
  if (confirm(t('pdpQ'))) await change(table, id, table === 'farmers' ? { phone: null, village: null } : { phone: null }, t('pdpDone'));
}
export async function removeMember(id: Id) {
  if (!confirm(t('remove') + '?')) return;
  try { await db.remove('memberships', { id }); await refresh(); } catch (e) { toast(errMsg(e)); }
}

// ------------------------------------------------------------ settings

export async function saveMill(id: Id, v: Values) {
  const whole = (x: string) => Math.round(num(x)!);
  await db.update('mills', { id }, {
    name: v.name.trim(), capacity_t_day: num(v.capacity_t_day), milling_cost_per_kg: whole(v.milling_cost_per_kg), byproduct_per_kg: whole(v.byproduct_per_kg),
    hpp_per_kg: whole(v.hpp_per_kg), het_per_kg: whole(v.het_per_kg), lat: num(v.lat), lon: num(v.lon),
  });
  set({ calc: null });
}
export async function addMill(v: Values) {
  await db.insert('mills', { org_id: org(), name: v.name.trim(), capacity_t_day: num(v.capacity_t_day) });
}
/** The add-mill sheet: the new mill can start with the first mill's settings and machines. */
export async function addMillLike(v: Values): Promise<'done'> {
  const { V, data } = getApp();
  const name = v.name.trim(), cap = num(v.capacity_t_day);
  if (!name) throw refuse(t('nameNeeded'));
  if (!(cap! > 0)) throw refuse(t('mustPos'));
  if (V.mills.some((m) => m.name.trim().toLowerCase() === name.toLowerCase())) throw refuse(t('millSame'));
  const from = V.mills[0], copy = v.copy === 'on' && from;
  const keep = copy ? { milling_cost_per_kg: from.milling_cost_per_kg, byproduct_per_kg: from.byproduct_per_kg, hpp_per_kg: from.hpp_per_kg, het_per_kg: from.het_per_kg, need_photo: !!from.need_photo } : {};
  const [m] = await db.insert('mills', { org_id: org(), name, capacity_t_day: cap, ...keep });
  if (copy) {
    const machines = (data.machines || []).filter((x: Machine) => x.mill_id === from.id && !x.deleted_at);
    for (const x of machines) await db.insert('machines', { mill_id: m.id, name: x.name, service_every_days: x.service_every_days });
  }
  closeSheet();
  toast(t('millAdded')(name));
  await refresh({ force: true });
  openMill(m.id);
  return 'done';
}
/** Opening stock, or the difference found at a recount. */
export async function adjustStock(v: Values) {
  if (!num(v.kg)) throw refuse(t('mustPos'));
  db.queue(org(), 'stock_adjustments', { mill_id: v.mill_id, item: v.item, kg: num(v.kg), note: v.note || null });
  await sendOutbox();
}
export async function addMember(v: Values) {
  await db.insert('memberships', { org_id: org(), email: v.email.trim().toLowerCase(), role: v.role, mill_id: v.role === 'owner' ? null : v.mill_id || null });
}

// ------------------------------------------------------------ expenses, advances (kasbon) and orders

/** Until the server answers: an amount above the limit, from someone other than the owner, waits for the owner. */
function waitsFor(amount: number) {
  const { V } = getApp();
  return V.limit && !V.owner && amount > V.limit ? { approved_at: null } : {};
}
export async function addExpense(v: Values) {
  const amount = num(v.amount_rp)!;
  if (!(amount > 0)) throw refuse(t('mustPos'));
  if (v.spent_on > today()) throw refuse(t('noFuture'));
  db.queue(org(), 'expenses', { mill_id: v.mill_id, kind: v.kind, amount_rp: Math.round(amount), spent_on: v.spent_on, note: v.note.trim() || null }, waitsFor(amount));
  await sendOutbox();
}
export async function giveAdvance(v: Values) {
  const { V, data } = getApp();
  const amount = num(v.amount_rp)!;
  if (!(amount > 0)) throw refuse(t('mustPos'));
  if (v.given_on > today()) throw refuse(t('noFuture'));
  const name = v.farmer.trim();
  if (!name) throw refuse(t('nameNeeded'));
  const found = data.farmers.find((x) => x.name.toLowerCase() === name.toLowerCase());
  const farmer = found ? found.id : db.queue(org(), 'farmers', { org_id: org(), name });
  db.queue(org(), 'advances', { org_id: org(), farmer_id: farmer, mill_id: v.mill_id || null, kind: 'give', amount_rp: Math.round(amount), given_on: v.given_on, note: v.note.trim() || null }, waitsFor(amount));
  if (V.limit && !V.owner && amount > V.limit) toast(t('okSent'));
  await sendOutbox();
}
export async function repayAdvance(farmerId: Id, v: Values) {
  const left = getApp().V.advLeft.get(farmerId)?.left || 0, amount = Math.round(num(v.amount_rp)!);
  if (!(amount > 0) || amount > left) throw refuse(t('repayBad'));
  db.queue(org(), 'advances', { org_id: org(), farmer_id: farmerId, kind: 'repay', amount_rp: amount, given_on: today() });
  await sendOutbox();
}
export async function addOrder(v: Values) {
  if (!(num(v.kg)! > 0)) throw refuse(t('mustPos'));
  const name = v.buyer.trim();
  if (!name) throw refuse(t('nameNeeded'));
  const found = (getApp().data.buyers || []).find((b) => b.name.toLowerCase() === name.toLowerCase());
  const buyer = found ? found.id : db.queue(org(), 'buyers', { org_id: org(), name });
  db.queue(org(), 'orders', { mill_id: v.mill_id, buyer_id: buyer, item: v.item, kg: num(v.kg), price_per_kg: v.price_per_kg ? Math.round(num(v.price_per_kg)!) : null, due_on: v.due_on || null, note: v.note.trim() || null });
  await sendOutbox();
}

// ------------------------------------------------------------ oversight, permits and tax

/** The owner's approval limit; empty turns it off. */
export async function saveLimit(v: Values) {
  const limit = v.limit === '' ? null : Math.round(Number(v.limit));
  if (limit != null && !(limit > 0)) throw refuse(t('mustPos'));
  await db.update('organizations', { id: org() }, { approve_over_rp: limit });
  set({ orgs: getApp().S.orgs.map((o) => (o.id === org() ? { ...o, approve_over_rp: limit } : o)) });
}
export async function countCash(v: Values) {
  const amount = Math.round(Number(v.counted_rp));
  if (!(amount >= 0) || v.counted_rp === '') throw refuse(t('badValue'));
  db.queue(org(), 'cash_counts', { mill_id: v.mill_id, counted_rp: amount, note: v.note.trim() || null }, { created_by: getApp().S.session?.user?.id || null });
  await sendOutbox();
}
export async function saveTax(v: Values) {
  const whole = (x: string) => { const k = Math.round(num(x)!); if (!(k >= 0)) throw refuse(t('badValue')); return k; };
  const reg = v.registered_on || null;
  if (reg && !(reg >= '1950-01-01' && reg <= today())) throw refuse(t('badValue'));
  await db.update('tax_settings', { org_id: org() }, {
    entity: v.entity, regime: v.regime, registered_on: reg, prior_year: Number(today().slice(0, 4)), prior_turnover_rp: whole(v.prior_turnover_rp),
    pph25_monthly: whole(v.pph25_monthly), pph21_monthly: whole(v.pph21_monthly), pph23_monthly: whole(v.pph23_monthly), updated_at: nowIso(),
  });
}
/** A new permit, or a renewed one: then the old one (`renew`) is hidden. */
export async function savePermit(v: Values, renew: Id | null): Promise<'done'> {
  const name = v.name.trim();
  if (!name) throw refuse(t('nameNeeded'));
  const from = v.issued_on || null, until = v.expires_on || null;
  if (from && until && until < from) throw refuse(t('permitDates'));
  db.queue(org(), 'permits', { org_id: org(), mill_id: v.mill_id || null, kind: v.kind, name, number: v.number.trim() || null, issued_on: from, expires_on: until, note: v.note.trim() || null });
  closeSheet();
  await sendOutbox();
  if (renew) { try { await db.update('permits', { id: renew }, { deleted_at: nowIso() }); } catch (e) { toast(errMsg(e)); } }
  toast(renew ? t('permitRenewed') : t('permitSaved'));
  await refresh({ force: true });
  return 'done';
}

// ------------------------------------------------------------ signing in, and starting a company

/** Signs in, signs up, asks for a new password or saves it. Throws an error whose message can be shown as it is. */
export async function submitAuth(v: Values) {
  const auth = db.sb!.auth;
  const mode = getBase().S.authMode;
  const email = (v.email || '').trim().toLowerCase();
  set({ authNote: '', ...(email ? { lastEmail: email } : {}) });
  if (mode !== 'forgot' && v.password.length < 8) throw new Error(t('pwShort'));
  try {
    if (mode === 'up') {
      const { data, error } = await auth.signUp({ email, password: v.password, options: { emailRedirectTo: location.origin } });
      if (error) throw error;
      if (!data.session) setAuthMode('in', t('checkMail'));
    } else if (mode === 'forgot') {
      const { error } = await auth.resetPasswordForEmail(email, { redirectTo: location.origin });
      if (error) throw error;
      setAuthMode('in', t('linkSent'));
    } else if (mode === 'newpw') {
      // Waits until the login from the email link has been read.
      const { data: cur } = await auth.getSession();
      if (!cur.session) throw refuse(t('linkOld'));
      const { error } = await auth.updateUser({ password: v.password });
      if (error) throw error;
      recovered();
      toast(t('pwChanged'));
    } else {
      const { error } = await auth.signInWithPassword({ email, password: v.password });
      if (error) throw error;
    }
  } catch (e: any) {
    const text = String(e.message || '');
    throw new Error(mode === 'forgot' && e.status >= 500 ? t('mailErr') : /invalid login/i.test(text) ? t('authErr') : /not confirmed/i.test(text) ? t('notConfirmed') : /rate limit|too many/i.test(text) ? t('tooMany') : errMsg(e));
  }
}
/** Starts a company with its first mill. Throws what the database says. */
export async function startCompany(v: Values) {
  const id = await db.rpc('create_org', { p_name: v.org.trim(), p_mill_name: v.mill.trim(), p_capacity: Number(v.cap) });
  await openNewOrg(id);
}
export async function startDemo() {
  await openNewOrg(await makeDemo(getBase().S.lang));
}

// ------------------------------------------------------------ 2-step login

/** Reads whether this person has 2-step login on. */
export async function loadMfa() {
  try {
    const { data, error } = await db.sb!.auth.mfa.listFactors();
    if (error) throw error;
    const on = (data.totp || []).find((x) => x.status === 'verified');
    set({ mfa: { on: on ? { id: on.id } : null, enroll: getBase().S.mfa?.enroll || null } });
  } catch { /* no signal: it stays as it was */ }
}
export async function startMfa() {
  const mfa = db.sb!.auth.mfa;
  try {
    // An earlier setup that was never finished blocks a new one, so clear those first.
    const { data: f } = await mfa.listFactors();
    for (const x of (f?.all || []).filter((x) => x.factor_type === 'totp' && x.status !== 'verified')) await mfa.unenroll({ factorId: x.id });
    const { data, error } = await mfa.enroll({ factorType: 'totp', friendlyName: `Giling ${Date.now().toString(36)}` });
    if (error) throw error;
    set({ mfa: { on: null, enroll: { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret } } });
  } catch (e) { toast(errMsg(e)); }
}
export function cancelMfa() {
  const id = getBase().S.mfa?.enroll?.id;
  set({ mfa: { on: null, enroll: null } });
  if (id) db.sb!.auth.mfa.unenroll({ factorId: id }).catch(() => {});
}
export async function stopMfa(id: string) {
  if (!confirm(t('mfaOffQ'))) return;
  const { error } = await db.sb!.auth.mfa.unenroll({ factorId: id });
  if (error) { toast(db.isNetErr(error) ? t('needSignal') : errMsg(error)); return; }
  await db.sb!.auth.refreshSession().catch(() => {});
  set({ mfa: { on: null, enroll: null } });
  toast(t('mfaOffDone'));
}
/** Checks the 6-digit code: to turn 2-step login on ('mfaon'), or to finish signing in ('mfa'). Throws an error to show. */
export async function checkCode(typed: string, why: 'mfaon' | 'mfa') {
  const code = typed.replace(/\D/g, '');
  const mfa = db.sb!.auth.mfa;
  try {
    let factorId = getBase().S.mfa?.enroll?.id;
    if (why === 'mfa') {
      const { data } = await mfa.listFactors();
      factorId = (data?.totp || []).find((x) => x.status === 'verified')?.id;
    }
    const { error } = await mfa.challengeAndVerify({ factorId: factorId!, code });
    if (error) throw error;
    if (why === 'mfaon') {
      set({ mfa: { on: { id: factorId! }, enroll: null } });
      toast(t('mfaDone'));
    } else {
      const { data } = await db.sb!.auth.getSession();
      onSession(data.session);
    }
  } catch (e: any) {
    throw new Error(db.isNetErr(e) ? t('needSignal') : /invalid|expired|code/i.test(e.message || '') ? t('mfaWrong') : errMsg(e));
  }
}
