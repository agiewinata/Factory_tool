'use client';

// Taking or picking a photo, made small enough to send. Some mills ask for one of the scale with every purchase (`needed`).
import { useApp } from '@/lib/store';
import { shrinkPhoto } from '@/lib/files';
import Icon from '../ui/Icon';

export interface PhotoState { photo: string; photoBusy: boolean; err: string }
export default function PhotoPick({ photo, photoBusy, change, label, needed = false }: Omit<PhotoState, 'err'> & { change: (patch: Partial<PhotoState>) => void; label?: string; needed?: boolean }) {
  const { t } = useApp();
  const pick = (file?: File) => {
    if (!file) return;
    change({ photoBusy: true });
    shrinkPhoto(file).then((small) => change({ photo: small, photoBusy: false, err: '' }), () => change({ photoBusy: false, err: t('photoErr') }));
  };
  return (
    <div className={`pp ${photo ? 'has' : ''}`}>
      {photo && <img src={photo} alt={label ?? t('photoBtn')} />}
      <label className={`pill ${needed && !photo ? 'k' : 'o'}`} style={{ width: '100%' }}>
        <Icon name="camera" />{photoBusy ? t('loading') : photo ? t('photoAgain') : label ?? t('photoTake')}
        {needed && !photo && <> <span className="lab" style={{ color: 'inherit', opacity: 0.7 }}>· {t('photoMust')}</span></>}
        <input data-photoin type="file" accept="image/*" capture="environment" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
    </div>
  );
}
