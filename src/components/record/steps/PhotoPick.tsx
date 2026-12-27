'use client';

// The photo of the scale on the last step of a purchase. Some mills ask for it every time (`needed`).
import { shrinkPhoto } from '@/lib/files';
import type { StepProps } from '@/lib/flow';
import { useApp } from '@/lib/store';
import Icon from '../../ui/Icon';

export default function PhotoPick({ flow: { photo, photoBusy }, change, needed }: Omit<StepProps, 's'> & { needed: boolean }) {
  const { t } = useApp();
  const pick = (file?: File) => {
    if (!file) return;
    change({ photoBusy: true });
    shrinkPhoto(file).then((small) => change({ photo: small, photoBusy: false }), () => change({ photoBusy: false, err: t('photoErr') }));
  };
  return (
    <div className="shotpick">
      {photo && <img src={photo} alt={t('photoBtn')} />}
      <label className="btn wide" tabIndex={0}>
        <Icon name="camera" />{photoBusy ? t('loading') : photo ? t('photoAgain') : needed ? t('photoTakeMust') : t('photoTake')}
        <input data-photoin type="file" accept="image/*" capture="environment" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
    </div>
  );
}
