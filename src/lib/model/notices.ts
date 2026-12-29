// What people at a mill write themselves: warnings for everyone, and reports to the owner.
import type { FileInfo, Id, Notice, OrgData, Topic } from '../types';
import { live, memo } from './basics.ts';
import { dayKey, daysBetween } from './time.ts';

export const TOPICS: Topic[] = ['machine', 'stock', 'farmer', 'people', 'other'];
export type NoticeRow = Notice & { /** Days until it has to be done; below 0 is late. */ daysLeft: number | null; late: boolean; photo?: FileInfo };

/** Warnings or reports: what is still open first (urgent and late ones on top), then what was done last. */
export function noticeRows(data: OrgData, kind: Notice['kind'], now = Date.now()): NoticeRow[] {
  return memo(data, `notices|${kind}|${dayKey(now)}`, () => {
    const today = dayKey(now), photos = new Map(live(data.files).filter((f) => f.notice_id).map((f) => [f.notice_id!, f]));
    const rows = live(data.notices).filter((r) => r.kind === kind).map((r): NoticeRow => {
      const daysLeft = r.due_on ? daysBetween(today, r.due_on) : null;
      return { ...r, daysLeft, late: !r.done_at && daysLeft != null && daysLeft < 0, photo: photos.get(r.id) };
    });
    const rank = (r: NoticeRow) => (r.done_at ? 3 : r.late || r.urgent ? 0 : r.daysLeft != null ? 1 : 2);
    return rows.sort((a, b) => rank(a) - rank(b) || (a.daysLeft ?? 1e6) - (b.daysLeft ?? 1e6) || ((a.done_at ?? a.created_at) < (b.done_at ?? b.created_at) ? 1 : -1));
  });
}

/** The documents of a permit, oldest first. */
export const filesOf = (data: OrgData, permit: Id): FileInfo[] =>
  live(data.files).filter((f) => f.permit_id === permit).sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
