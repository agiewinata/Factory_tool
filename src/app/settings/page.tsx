'use client';

// Settings: the company and the language, the way to each kind of setting, help, and signing out.
import { Pick } from '@/components/ui/Form';
import LangSwitch from '@/components/ui/Lang';
import Page from '@/components/ui/Page';
import { PageRow } from '@/components/ui/PageLink';
import { PendingBar } from '@/components/ui/Row';
import { mayOpen, SETTINGS } from '@/lib/pages';
import { pickOrg, signOut } from '@/lib/session';
import { set, useApp } from '@/lib/store';

export default function SettingsPage() {
  const { S, V } = useApp();
  return (
    <Page name="settings" sub={S.email}>
      <PendingBar />
      <Company />
      {SETTINGS.filter((p) => mayOpen(V, p)).map((p) => <PageRow key={p} to={p} />)}
      <Help />
      <LastButtons />
    </Page>
  );
}

/** Which company is open (a list when there are several) and the language. */
function Company() {
  const { S, company, t } = useApp();
  return (
    <div className="set">
      {S.orgs.length > 1
        ? <Pick label={t('orgPick')} data-org value={S.orgId!} options={S.orgs.map((o) => [o.id, o.name] as const)} onChange={(e) => pickOrg(e.target.value)} />
        : <p className="lab">{company}</p>}
      <LangSwitch long label style={{ margin: '14px 0' }} />
    </div>
  );
}

function Help() {
  const { t } = useApp();
  return (
    <div className="set">
      <h2 className="sec">{t('helpT')}</h2>
      <div className="alinks" style={{ justifyContent: 'flex-start' }}>
        <a className="swap" href="/panduan.html" target="_blank" rel="noopener">{t('guideL')}</a>
        <a className="swap" href="/privasi.html" target="_blank" rel="noopener">{t('privacyL')}</a>
      </div>
    </div>
  );
}

/** Start another company, and sign out. */
function LastButtons() {
  const { t } = useApp();
  return (
    <div className="set">
      <button className="pill o" data-new-org style={{ width: '100%', marginTop: 20 }} onClick={() => set({ setup: true })}>{t('setupT')}: {t('company').toLowerCase()}</button>
      <button className="pill o" data-signout style={{ width: '100%', marginTop: 10 }} onClick={signOut}>{t('signOut')}</button>
    </div>
  );
}
