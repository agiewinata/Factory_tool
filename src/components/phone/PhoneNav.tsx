'use client';

// The menu at the bottom of the phone, with the big + in the middle.
import { useApp, type PhoneView } from '@/lib/store';
import { addKinds, goPhone, toggleAdd } from '@/lib/actions';
import Icon, { type IconName } from '../ui/Icon';

type TabName = 'home' | 'margin' | 'alerts' | 'more';

export default function PhoneNav() {
  const { S, V, t } = useApp();
  return (
    <nav className="pnav" id="pnav" aria-label="Menu">
      <Tab name="home" icon="home" label={t('nHome')} />
      {V.money && <Tab name="margin" icon="coin" label={t('nMargin')} />}
      {addKinds().length > 0 && <button className={`add${S.sheet.on ? ' open' : ''}`} data-add onClick={toggleAdd} aria-label={t('add')}><Icon name="plus" /></button>}
      <Tab name="alerts" icon="bell" label={t('nAlerts')} count={V.alerts.length} />
      <Tab name="more" icon="more" label={t('nMore')} />
    </nav>
  );
}

function Tab({ name, icon, label, count = 0 }: { name: TabName; icon: IconName; label: string; count?: number }) {
  const { S } = useApp();
  return (
    <button data-tab={name} aria-current={tabOf(S.pv, S.back) === name ? 'page' : undefined} onClick={() => goPhone(name)}>
      <Icon name={icon} />{count > 0 && <span className="n">{count}</span>}<span>{label}</span>
    </button>
  );
}

/** Which tab lights up. A mill belongs to the home tab; payments, history and the like to the tab they were opened from. */
function tabOf(pv: PhoneView, back: 'home' | 'more'): TabName {
  if (pv === 'home' || pv === 'margin' || pv === 'alerts' || pv === 'more') return pv;
  return pv === 'mill' ? 'home' : back;
}
