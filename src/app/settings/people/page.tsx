'use client';

// Personal details of farmers and buyers (the UU PDP law): owners and managers can erase a phone number or village.
import { useApp } from '@/lib/store';
import { erasePerson } from '@/lib/saves';
import Page from '@/components/ui/Page';

export default function PeoplePage() {
  const { data, t } = useApp();
  const people = [
    ...data.farmers.map((p) => ({ table: 'farmers' as const, p })),
    ...(data.buyers || []).map((p) => ({ table: 'buyers' as const, p })),
  ].filter(({ p }) => p.phone || p.village);
  return (
    <Page name="people">
      <p className="lab">{t('pdpS')}</p>
      {people.map(({ table, p }) => (
        <div className="row" key={p.id}>
          <div className="main">
            <div className="t" style={{ fontSize: 16 }}>{p.name}</div>
            <div className="s">{[p.phone, p.village].filter(Boolean).join(' · ')}</div>
          </div>
          <button className="swap" data-unpd={`${table}:${p.id}`} onClick={() => erasePerson(table, p.id)}>{t('pdpErase')}</button>
        </div>
      ))}
      {!people.length && <p className="lab">{t('pdpNone')}</p>}
    </Page>
  );
}
