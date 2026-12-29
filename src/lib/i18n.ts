// The front door to every word on screen: the words are in the words folder, Indonesian in id*.ts and English in en*.ts.
// Indonesian is part of the app. English is only loaded for whoever picks it, so nobody waits for words they never see.
import type { Lang } from './types';
import { id } from './words/id.ts';

export interface Fmt { rp(v: number): string; jt(v: number): string; kg(v: number): string; pct(v: number): string }

export type Words = typeof id;
export type WordKey = keyof Words;

export const T: Record<Lang, Words> = { id, en: id };
/** Has to be done before a language is shown. */
export async function loadWords(lang: Lang) {
  if (lang === 'en' && T.en === id) T.en = (await import('./words/en.ts')).en;
}
