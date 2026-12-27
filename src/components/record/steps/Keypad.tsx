'use client';

// The big number keys. `decimal` swaps the 00 key for a comma.
import { useApp } from '@/lib/store';
import Icon from '../../ui/Icon';

export default function Keypad({ decimal, onKey }: { decimal: boolean; onKey: (key: string) => void }) {
  const { t } = useApp();
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', decimal ? ',' : '00', '0', '⌫'];
  return (
    <div className="keys">
      {keys.map((k) => <button key={k} type="button" data-key={k} aria-label={k === '⌫' ? t('eraseKey') : k} onClick={() => onKey(k)}>{k === '⌫' ? <Icon name="erase" /> : k}</button>)}
    </div>
  );
}
