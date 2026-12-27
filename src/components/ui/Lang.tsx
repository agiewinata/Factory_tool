'use client';

import { useBase } from '@/lib/store';
import { setBig, setLang } from '@/lib/actions';
import { Tabs } from './Layout';

/** The language, small, at the top of a page. */
export default function LangSwitch() {
  const { S } = useBase();
  return (
    <div className="lang" role="group" aria-label="Bahasa / Language">
      <button data-lang="id" aria-pressed={S.lang === 'id'} aria-label="Bahasa Indonesia" onClick={() => setLang('id')}>ID</button>
      <button data-lang="en" aria-pressed={S.lang === 'en'} aria-label="English" onClick={() => setLang('en')}>EN</button>
    </div>
  );
}
/** The language and the size of the letters, written out, for the settings page. */
export const LangChoice = () => {
  const { S, t } = useBase();
  return <Tabs attr="lang" label={t('lang')} value={S.lang} onPick={setLang} items={[['id', 'Bahasa Indonesia'], ['en', 'English']]} />;
};
export const SizeChoice = () => {
  const { S, t } = useBase();
  return <Tabs attr="big" label={t('lettersL')} value={S.big ? 'big' : 'normal'} onPick={(k) => setBig(k === 'big')} items={[['normal', t('lettersNormal')], ['big', t('lettersBig')]]} />;
};
