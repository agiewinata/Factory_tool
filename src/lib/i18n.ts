// The front door to every word on screen: the words are in the words folder, Indonesian in id*.ts and English in en*.ts.
import type { Lang } from './types';
import { en } from './words/en.ts';
import { id } from './words/id.ts';

export interface Fmt { rp(v: number): string; jt(v: number): string; kg(v: number): string; pct(v: number): string }

export type Words = typeof id;
export type WordKey = keyof Words;

export const T: Record<Lang, Words> = { id, en };
