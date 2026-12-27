'use client';

// People in the team: inviting someone, the name of a person, taking them out, and the name of the company.
import { useState } from 'react';
import { closeSheet } from '@/lib/actions';
import { waLink } from '@/lib/receipt';
import { addMember, renameCompany, saveMember } from '@/lib/save-forms';
import { removeMember } from '@/lib/saves';
import { useApp } from '@/lib/store';
import type { Role } from '@/lib/types';
import { Field, Pick, SaveForm } from '../../ui/Form';
import Icon from '../../ui/Icon';
import { Facts } from '../../ui/Layout';
import type { FormProps } from '../FormSheet';

export function InviteForm() {
  const { V, t } = useApp();
  const [role, setRole] = useState<Role>('clerk');
  return (
    <SaveForm name="member" onSave={addMember}>
      <Field name="name" label={t('nameL')} required maxLength={80} autoComplete="off" />
      <Field name="email" label={t('email')} type="email" required autoComplete="off" hint={t('inviteHint')} />
      <Pick name="role" label={t('role')} value={role} options={Object.entries(t('roles'))} hint={t('roleCan')[role]} onChange={(e) => setRole(e.target.value as Role)} />
      {role !== 'owner' && V.mills.length > 1 && <Pick name="mill_id" label={t('millL')} options={[['', t('allMills')], ...V.mills.map((m) => [m.id, m.name] as const)]} />}
    </SaveForm>
  );
}

/** One person: the invitation to send, their name, and the button that takes them out of the team. */
export function MemberForm({ id }: FormProps) {
  const { S, V, data, t } = useApp();
  const m = data.members.find((x) => x.id === id);
  if (!m) return null;
  const me = m.email === S.email, link = waLink('', t('inviteText')({ name: m.name || '', company: V.company, email: m.email, link: location.origin }));
  return (
    <>
      <Facts rows={[
        { label: t('email'), value: m.email }, { label: t('role'), value: t('roles')[m.role], note: t('roleCan')[m.role] },
        V.mills.length > 1 && { label: t('millL'), value: m.mill_id ? V.snapOf(m.mill_id)?.name || '' : t('allMills') },
      ]} />
      {!me && <a className="btn wide" data-invite href={link} target="_blank" rel="noopener"><Icon name="wa" />{t('inviteWa')}</a>}
      <SaveForm name="membername" onSave={async (v) => { await saveMember(m.id!, v); closeSheet(); }}>
        <Field name="name" label={t('nameL')} value={m.name} maxLength={80} autoComplete="off" hint={t('nameHint')} />
      </SaveForm>
      {!me && <button className="btn bad wide" data-unmember={m.id} onClick={() => removeMember(m)}><Icon name="trash" />{t('removeBtn')}</button>}
    </>
  );
}

export function CompanyForm() {
  const { V, t } = useApp();
  return <SaveForm name="company" onSave={async (v) => { await renameCompany(v); closeSheet(); }}><Field name="name" label={t('company')} value={V.company} required maxLength={120} hint={t('companyHint')} /></SaveForm>;
}
