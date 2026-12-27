'use client';

// The message at the bottom: what just happened, and a button to take it back when that is possible.
import { hideToast } from '@/lib/actions';
import { useBase } from '@/lib/store';

export default function Toast() {
  const { S: { toast: { on, text, undo } }, t } = useBase();
  return (
    <div className={on ? 'toast on' : 'toast'} id="toast" role="status">
      <span>{text}</span>
      {undo && <button data-undo onClick={() => { hideToast(); undo(); }}>{t('undo')}</button>}
    </div>
  );
}
