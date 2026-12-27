'use client';

// Settings, the same on the phone and the web: company and language, mills, stock, team, backup, personal details, 2-step login, help.
import { useApp, set } from '@/lib/store';
import { pickOrg, signOut } from '@/lib/actions';
import LangSwitch from '../ui/Lang';
import { Pick } from '../ui/Form';
import MillSettings, { AddMill } from './settings/MillSettings';
import StockAdjust from './settings/StockAdjust';
import Team from './settings/Team';
import Backup from './settings/Backup';
import PersonalDetails from './settings/PersonalDetails';
import TwoStep from './settings/TwoStep';

export default function Settings() {
  const { V } = useApp();
  const owner = V.canAt(null, 'settings');
  const stockMills = V.millsWhere('adjust');
  return (
    <>
      <Company />
      {owner && V.mills.map((m) => <MillSettings key={m.id} mill={m} />)}
      {owner && <AddMill />}
      {stockMills.length > 0 && <StockAdjust mills={stockMills} />}
      {owner && <Team />}
      {owner && <Backup />}
      {V.canSee('adjust') && <PersonalDetails />}
      <TwoStep />
      <Help />
      <LastButtons />
    </>
  );
}

/** Which company is open (a list when there are several) and the language. */
function Company() {
  const { S, V, t } = useApp();
  return (
    <div className="set">
      {S.orgs.length > 1
        ? <Pick label={t('orgPick')} data-org value={S.orgId!} options={S.orgs.map((o) => [o.id, o.name] as const)} onChange={(e) => pickOrg(e.target.value)} />
        : <p className="lab">{V.company}</p>}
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
        <a className="swap" href="panduan.html" target="_blank" rel="noopener">{t('guideL')}</a>
        <a className="swap" href="privasi.html" target="_blank" rel="noopener">{t('privacyL')}</a>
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
