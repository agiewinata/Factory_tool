// Saving what is not weighed: farmers, warnings, reports to the owner, and documents. The rest is in saves.ts.
import { errMsg, refuse, toast } from './actions';
import { shrinkPhoto } from './files';
import { queue } from './outbox';
import * as records from './records';
import { refresh } from './refresh';
import { change, mill, org, savedHere, t } from './saves';
import { getApp } from './store';
import { uuid } from './sync';
import type { Values } from '@/components/ui/Form';
import type { Farmer, Id, Notice } from './types';

const textOf = (v: Values, name: string) => v[name]?.trim() || null;

// ------------------------------------------------------------ farmers

function farmerOf(v: Values, others: Farmer[]) {
  const name = textOf(v, 'name');
  if (!name) throw refuse(t('nameNeeded'));
  if (others.some((x) => !x.deleted_at && x.name.trim().toLowerCase() === name.toLowerCase())) throw refuse(t('farmerSame'));
  return { name, village: textOf(v, 'village'), phone: textOf(v, 'phone') };
}
export async function addFarmer(v: Values) {
  queue(org(), 'farmers', { mill_id: mill(), ...farmerOf(v, getApp().data.farmers) });
  return savedHere();
}
export async function saveFarmer(id: Id, v: Values) {
  await records.change('farmers', id, farmerOf(v, getApp().data.farmers.filter((x) => x.id !== id)));
}

// ------------------------------------------------------------ warnings and reports

/** A warning for everyone at this mill, or a report to the owner, with a photo when there is one. */
export async function writeNotice(kind: Notice['kind'], v: Values, photo = '') {
  const body = textOf(v, 'body');
  if (!body) throw refuse(t('wordsNeeded'));
  const { S } = getApp();
  const file = photo ? { file: { id: uuid(), name: t('photoL'), data: photo } } : {};
  queue(org(), 'notices', { mill_id: mill(), kind, topic: v.topic || 'other', body, urgent: v.urgent === 'on', due_on: v.due_on || null }, { author: S.email.split('@')[0], created_by: S.user?.id ?? null }, file);
  return savedHere(t(kind === 'report' ? 'reportSent' : 'warningSaved'));
}
export const finishNotice = (id: Id) => change('notices', id, { done_at: new Date().toISOString() }, t('markedDone'));
/** The owner's answer to a report. It stays open until the owner marks it as done. */
export async function answerReport(id: Id, v: Values) {
  const reply = textOf(v, 'reply');
  if (!reply) throw refuse(t('wordsNeeded'));
  await records.change('notices', id, { reply });
}

// ------------------------------------------------------------ documents of a permit

const MOST_BYTES = 4_000_000;
/** A PDF goes as it is, a photo is made smaller first. */
async function readyToSend(file: File): Promise<Blob> {
  if (file.type === 'application/pdf') return file;
  if (!file.type.startsWith('image/')) throw refuse(t('fileKind'));
  return fetch(await shrinkPhoto(file).catch(() => { throw refuse(t('photoErr')); })).then((r) => r.blob());
}
/** Hangs a document on a permit. This needs signal. */
export async function addDocument(permit: Id, file: File) {
  try {
    const data = await readyToSend(file);
    if (data.size > MOST_BYTES) throw refuse(t('fileBig'));
    await records.sendFile(uuid(), { org: org(), permit, name: file.name.slice(-120) || t('document') }, data);
    toast(t('docSaved'));
    await refresh({ force: true });
  } catch (e) { toast(errMsg(e)); }
}
/** Saves a document on this phone or computer, to open it there. */
export async function downloadDocument({ id, name }: { id: Id; name: string }) {
  try {
    const a = document.createElement('a');
    a.href = await records.fileUrl(`files/${id}`);
    a.download = name;
    a.click();
  } catch (e) { toast(errMsg(e)); }
}
