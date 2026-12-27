import { PATHS } from './icon-paths';

export type IconName = keyof typeof PATHS;

/** <Icon name="chev" /> is the small arrow at the end of a row. The word next to it says what it is, so it is hidden from screen readers. */
export default function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return <svg className={`ico ${className}`} viewBox="0 0 256 256" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}
