'use client';

// The team: who may open this company, with which role and at which mill. Only the owner sees this.
import { useApp } from '@/lib/store';
import { addMember, removeMember } from '@/lib/saves';
import { Field, Pick, SaveForm } from '@/components/ui/Form';
import Page from '@/components/ui/Page';

export default function TeamPage() {
  const { S, V, data, t } = useApp();
  return (
    <Page name="team">
      {(data.members || []).map((m) => (
        <div className="row" key={m.id}>
          <div className="main">
            <div className="t" style={{ fontSize: 16 }}>{m.email}{m.email === S.email && <> <span className="lab">({t('you')})</span></>}</div>
            <div className="s">{t('roles')[m.role]} · {m.mill_id ? V.mills.find((x) => x.id === m.mill_id)?.name || '' : t('allMills')}</div>
          </div>
          {m.email !== S.email && <button className="swap" data-unmember={m.id} onClick={() => removeMember(m.id!)}>{t('remove')}</button>}
        </div>
      ))}
      <AddPerson />
    </Page>
  );
}

function AddPerson() {
  const { V, t } = useApp();
  return (
    <SaveForm name="member" className="" style={{ marginTop: 14 }} onSave={addMember}>
      <Field name="email" label={t('email')} type="email" required autoComplete="off" />
      <Pick name="role" label={t('role')} value="clerk" options={Object.entries(t('roles'))} />
      <Pick name="mill_id" label={t('mills')} options={[['', t('allMills')], ...V.mills.map((m) => [m.id, m.name] as const)]} />
      <p className="lab">{t('inviteHint')}</p>
      <button className="pill o" type="submit">{t('invite')}</button>
    </SaveForm>
  );
}
