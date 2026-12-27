'use client';

// The photo of the scale on the last step of a purchase. Some mills ask for it every time (`needed`).
import { useApp } from '@/lib/store';
import { shrinkPhoto } from '@/lib/files';
import type { StepProps } from '@/lib/flow';
import Icon from '../ui/Icon';

export default function PhotoPick({ flow: { photo, photoBusy }, change, needed }: Omit<StepProps, 's'> & { needed: boolean }) {
  const { t } = useApp();
  const pick = (file?: File) => {
    if (!file) return;
    change({ photoBusy: true });
    shrinkPhoto(file).then((small) => change({ photo: small, photoBusy: false }), () => change({ photoBusy: false, err: t('photoErr') }));
  };
  return (
    <div className={`pp ${photo ? 'has' : ''}`}>
      {photo && <img src={photo} alt={t('photoBtn')} />}
      <label className={`pill ${needed && !photo ? 'k' : 'o'}`} style={{ width: '100%' }}>
        <Icon name="camera" />{photoBusy ? t('loading') : photo ? t('photoAgain') : t('photoTake')}
        {needed && !photo && <> <span className="lab" style={{ color: 'inherit', opacity: 0.7 }}>· {t('photoMust')}</span></>}
        <input data-photoin type="file" accept="image/*" capture="environment" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
    </div>
  );
}
