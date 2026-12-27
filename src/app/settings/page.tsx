'use client';

// Settings: the company, the language and the size of the letters, the way to each kind of setting, help, and signing out.
import { Pick } from '@/components/ui/Form';
import Icon from '@/components/ui/Icon';
import { LangChoice, SizeChoice } from '@/components/ui/Lang';
import { Rows, Section } from '@/components/ui/Layout';
import Page from '@/components/ui/Page';
import { PageRow } from '@/components/ui/PageLink';
import PendingBar from '@/components/ui/PendingBar';
import { Row } from '@/components/ui/Row';
import { openForm } from '@/lib/actions';
import { mayOpen, SETTINGS } from '@/lib/pages';
import { pickOrg, signOut } from '@/lib/session';
import { set, useApp } from '@/lib/store';

export default function SettingsPage() {
  const { S, V, t } = useApp();
  return (
    <Page name="settings" sub={S.email}>
      <PendingBar />
      <Company />
      <Section title={t('lang')}><LangChoice /></Section>
      <Section title={t('lettersL')}><SizeChoice /></Section>
      <Section title={t('manageT')}><Rows>{SETTINGS.filter((p) => mayOpen(V, p)).map((p) => <PageRow key={p} to={p} />)}</Rows></Section>
      <Section title={t('helpT')}>
        <div className="stack">
          <a className="link" href="/panduan.html" target="_blank" rel="noopener">{t('guideL')}</a>
          <a className="link" href="/privasi.html" target="_blank" rel="noopener">{t('privacyL')}</a>
        </div>
      </Section>
      <div className="sec btns"><button className="btn" data-signout onClick={signOut}><Icon name="signout" />{t('signOut')}</button></div>
    </Page>
  );
}

/** Which company is open (a list when there are several), its name, and starting another one. */
function Company() {
  const { S, V, t } = useApp();
  return (
    <Section title={t('orgPick')}>
      {S.orgs.length > 1 && <Pick name="org" label={t('orgOpen')} data-org value={S.orgId!} options={S.orgs.map((o) => [o.id, o.name] as const)} onChange={(e) => pickOrg(e.target.value)} />}
      <Rows>
        <Row title={V.company} parts={[V.owner && t('companyEdit')]} data={{ 'data-company': '' }} onOpen={V.owner ? () => openForm('company') : undefined} />
        {V.owner && <Row title={t('newOrg')} parts={[t('newOrgS')]} data={{ 'data-new-org': '' }} onOpen={() => set({ setup: true })} />}
      </Rows>
    </Section>
  );
}
