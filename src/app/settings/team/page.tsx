'use client';

// The team: who may open this company, with which job and at which mill. Only the owner sees this.
import { Rows } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { Row } from '@/components/ui/Row';
import { openForm } from '@/lib/actions';
import { useApp } from '@/lib/store';

export default function TeamPage() {
  const { S, V, data, t } = useApp();
  return (
    <Page name="team" actions={<button className="btn k" data-form-open="invite" onClick={() => openForm('invite')}>{t('invite')}</button>}>
      <Rows>
        {data.members.map((m) => {
          const you = m.email === S.email ? ` (${t('you').toLowerCase()})` : '';
          return <Row key={m.id} title={(m.name || m.email) + you} parts={[t('roles')[m.role], V.mills.length > 1 && (V.snapOf(m.mill_id)?.name ?? t('allMills')), m.name && m.email]} data={{ 'data-member': m.id! }} onOpen={() => openForm('member', m.id)} />;
        })}
      </Rows>
    </Page>
  );
}
