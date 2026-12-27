'use client';

// The owner's rules: above which amount the owner says yes first, and which mills must take a photo of the scale.
import { SaveForm } from '@/components/ui/Form';
import { Rows, Section } from '@/components/ui/Layout';
import { MoneyField } from '@/components/ui/Money';
import Page from '@/components/ui/Page';
import { saveLimit } from '@/lib/save-forms';
import { togglePhotoRule } from '@/lib/saves';
import { useApp } from '@/lib/store';

export default function RulesPage() {
  const { V, t } = useApp();
  return (
    <Page name="rules">
      <Section title={t('okLimitT')}>
        <SaveForm name="rules" onSave={saveLimit}><MoneyField name="limit" label={t('okLimitL')} value={V.limit} hint={t('okLimitHint')} /></SaveForm>
      </Section>
      <Section title={t('photoRule')}>
        <Rows>
          {V.mills.map((m) => (
            <div key={m.id} className="row">
              <span className="rm"><span className="rt">{m.name}</span><span className="rs">{m.need_photo ? t('photoOn') : t('photoOff')}</span></span>
              <button className="sw" role="switch" aria-checked={!!m.need_photo} aria-label={`${t('photoRule')}: ${m.name}`} data-photorule={m.id} onClick={() => togglePhotoRule(m)} />
            </div>
          ))}
        </Rows>
      </Section>
    </Page>
  );
}
