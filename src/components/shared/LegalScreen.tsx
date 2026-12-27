'use client';

// Permits and tax: this month's tax with how it is worked out, the tax details, and the business permits.
import { useApp } from '@/lib/store';
import { Heading, SharedScreen } from '../ui/Layout';
import Permits from './Permits';
import { TaxForm, TaxHow } from './TaxDetails';
import TaxSummary from './TaxSummary';

export default function LegalScreen() {
  const { S, V, t } = useApp();
  const tax = V.tax && V.money && <><Heading top={24}>{t('tax')}</Heading><TaxSummary /><TaxHow /><TaxForm /></>;
  const permits = V.canSee('permitsSee') && <Permits />;
  return (
    <SharedScreen title={t('legalT')} sub={t('legalS')} wide>
      {S.mode === 'phone' ? <>{tax}{permits}</> : <div className="wlegal"><div>{tax}</div><div>{permits}</div></div>}
    </SharedScreen>
  );
}
