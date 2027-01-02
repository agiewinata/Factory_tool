import type { ReactNode } from 'react';

const PATHS = {
  home: <><path d="M4 11 12 4.5 20 11v8.5H4z" /><path d="M10 19.5v-5h4v5" /></>,
  coin: <><circle cx="12" cy="12" r="8" /><path d="M8.5 12h7M12 8.5v7" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  bell: <path d="M6.5 16v-5a5.5 5.5 0 0 1 11 0v5l1.5 2h-14zM10 20.5h4" />,
  more: <><circle cx="6" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="18" cy="12" r="1.4" /></>,
  back: <path d="M15 5l-7 7 7 7" />,
  chev: <path d="M9 6l6 6-6 6" />,
  mill: <><path d="M4 20V9l5 3V9l5 3V6h6v14z" /><path d="M8 16h2M13 16h2" /></>,
  scale: <path d="M3 19h18M5.5 19l1.8-8h9.4l1.8 8M9 11V7h6v4" />,
  gear: <><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="7.5" /></>,
  truck: <><path d="M2.5 6.5h11v9h-11zM13.5 10h4l3.5 3.5v2h-7.5" /><circle cx="6.5" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></>,
  sack: <path d="M8.5 4h7l-1 3c2.8 1.8 4 4.6 4 7.5a5.5 5.5 0 0 1-5.5 5.5h-2A5.5 5.5 0 0 1 5.5 14.5C5.5 11.6 6.7 8.8 9.5 7z" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  ok: <path d="M5 12l5 5 9-10" />,
  book: <><path d="M5 4.5h11.5a2 2 0 0 1 2 2v13H7a2 2 0 0 1-2-2z" /><path d="M5 17.5a2 2 0 0 1 2-2h11.5M9 8.5h6" /></>,
  doc: <><path d="M7 3.5h7l4 4v13H7z" /><path d="M14 3.5v4h4M10 12h5M10 15.5h5" /></>,
  printer: <><path d="M7 9V4.5h10V9" /><path d="M5 9h14v7h-3M8 16H5V9" /><path d="M8 13.5h8v6H8z" /></>,
  wallet: <><path d="M4 7.5h14.5v11H4z" /><path d="M4 7.5 15 4.5v3" /><circle cx="15" cy="13" r="1.2" /></>,
  list: <><path d="M8 6.5h11M8 12h11M8 17.5h11" /><circle cx="4.5" cy="6.5" r=".9" /><circle cx="4.5" cy="12" r=".9" /><circle cx="4.5" cy="17.5" r=".9" /></>,
  shield: <><path d="M12 3.5 19 6v5.5c0 4.2-3 7.6-7 9-4-1.4-7-4.8-7-9V6z" /><path d="M9 12l2.2 2.2L15.5 10" /></>,
  cash: <><path d="M3.5 7h17v10h-17z" /><circle cx="12" cy="12" r="2.4" /><path d="M6.6 12h.01M17.4 12h.01" /></>,
  calc: <><path d="M6 3.5h12v17H6zM9 7.5h6" /><path d="M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01" /></>,
  clock: <><circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" /></>,
  store: <path d="M3.5 20V9.5l8.5-5 8.5 5V20M7.5 20v-7.5h9V20M7.5 16.2h9" />,
  grid: <path d="M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z" />,
  people: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19c.4-3.4 2.6-5.2 5.5-5.2s5.1 1.8 5.5 5.2M15.5 5.6a3.1 3.1 0 0 1 0 5.9M17 14.2c2 .7 3.2 2.3 3.5 4.8" /></>,
  chat: <><path d="M4 5h16v11.5h-8.5L7 20v-3.5H4z" /><path d="M8 9h8M8 12.5h5" /></>,
  receipt: <><path d="M6 3.5h12v17l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5z" /><path d="M9 8h6M9 11.5h6" /></>,
  swap: <><path d="M4 8.5h13.5M14 5l3.5 3.5L14 12" /><path d="M20 15.5H6.5M10 12l-3.5 3.5L10 19" /></>,
  flame: <path d="M12 3.5c.6 3.2 5.5 5.2 5.5 10a5.5 5.5 0 0 1-11 0c0-2 1-3.4 2.2-4.6.2 1.4.9 2.2 1.8 2.6-.4-3 .2-5.8 1.5-8z" />,
  grain: <><path d="M12 20.5V9" /><path d="M12 9c-2-1-2.4-3.4 0-5.5 2.4 2.1 2 4.5 0 5.5zM12 13.5c-3 .2-4.6-1.4-4.8-4 2.9-.1 4.6 1.4 4.8 4zM12 13.5c3 .2 4.6-1.4 4.8-4-2.9-.1-4.6 1.4-4.8 4zM12 18c-3 .2-4.6-1.4-4.8-4 2.9-.1 4.6 1.4 4.8 4zM12 18c3 .2 4.6-1.4 4.8-4-2.9-.1-4.6 1.4-4.8 4z" /></>,
  bank: <path d="M4 9.5 12 4.5l8 5zM5 19.5h14M6.5 9.5v7M10.2 9.5v7M13.8 9.5v7M17.5 9.5v7M5 16.5h14" />,
  buyer: <><circle cx="8.5" cy="8" r="3" /><path d="M3.5 18.5c.3-3.2 2.2-5 5-5 1.6 0 2.9.6 3.8 1.6" /><path d="M14 16.5h6.5M17.8 13.5l3 3-3 3" /></>,
  calendar: <><path d="M4.5 6h15v13.5h-15zM4.5 10h15M8.5 3.8v3.7M15.5 3.8v3.7" /><path d="M8.5 13.5h.01M12 13.5h.01M15.5 13.5h.01M8.5 16.5h.01M12 16.5h.01" /></>,
  sheet: <path d="M5 4h14v16H5zM5 9h14M5 14.5h14M10.5 9v11" />,
  clip: <path d="M18.5 11.5l-6.8 6.8a4 4 0 0 1-5.7-5.7l7.5-7.5a2.7 2.7 0 0 1 3.8 3.8l-7.4 7.4a1.3 1.3 0 0 1-1.9-1.9l6.6-6.6" />,
  camera: <><path d="M4 8h3.2l1.6-2.5h6.4L16.8 8H20v11H4z" /><circle cx="12" cy="13.3" r="3.4" /></>,
  wa: <><path d="M5 19.5l1.1-3.6A7.5 7.5 0 1 1 9 18.6z" /><path d="M9.5 8.8c0 3 2.6 5.7 5.7 5.7l.9-1.5-1.8-.9-.8.8a4.3 4.3 0 0 1-2.4-2.4l.8-.8-.9-1.8z" /></>,
} satisfies Record<string, ReactNode>;
export type IconName = keyof typeof PATHS;

/** A line icon. <Icon name="chev" className="ico chev" /> is the small arrow at the end of a row. */
export default function Icon({ name, className = 'ico' }: { name: IconName; className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" aria-hidden="true">{PATHS[name]}</svg>;
}
