'use client';

import { useBase } from '@/lib/store';
import { setLang } from '@/lib/actions';

/** The language switch. `long` writes the languages in full. */
export default function LangSwitch({ long = false, label = false, style }: { long?: boolean; label?: boolean; style?: React.CSSProperties }) {
  const { S, t } = useBase();
  return (
    <div className="lang" role="group" aria-label={label ? t('lang') : undefined} style={style}>
      <button data-lang="id" aria-pressed={S.lang === 'id'} onClick={() => setLang('id')}>{long ? 'Bahasa Indonesia' : 'ID'}</button>
      <button data-lang="en" aria-pressed={S.lang === 'en'} onClick={() => setLang('en')}>{long ? 'English' : 'EN'}</button>
    </div>
  );
}
