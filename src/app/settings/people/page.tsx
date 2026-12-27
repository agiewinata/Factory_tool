'use client';

// Personal details of farmers and buyers (the UU PDP law): owners and managers can erase a phone number or village.
import { Empty, Rows } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { Row } from '@/components/ui/Row';
import { erasePerson } from '@/lib/saves';
import { useApp } from '@/lib/store';

export default function PeoplePage() {
  const { data, t } = useApp();
  const people = [...data.farmers.map((p) => ({ table: 'farmers' as const, p })), ...data.buyers.map((p) => ({ table: 'buyers' as const, p }))].filter(({ p }) => p.phone || p.village);
  return (
    <Page name="people" sub={t('pdpS')}>
      {people.length ? (
        <Rows>
          {people.map(({ table, p }) => (
            <Row key={p.id} title={p.name} parts={[p.phone, p.village]}><button className="btn" data-unpd={`${table}:${p.id}`} onClick={() => erasePerson(table, p)}>{t('pdpErase')}</button></Row>
          ))}
        </Rows>
      ) : <Empty>{t('pdpNone')}</Empty>}
    </Page>
  );
}
