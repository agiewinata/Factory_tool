// Moving to another page from code that is not a link: after saving something, or from an alert.
// In a component, use <PageLink to="..."> instead.
import type { useRouter } from 'next/navigation';
import { isExtra, settled } from './back';
import { PAGES, type PageName } from './pages';

type Router = ReturnType<typeof useRouter>;
let router: Router | null = null;
/** components/Giling.tsx hands over the router of Next.js when the app opens. */
export const setRouter = (r: Router) => { router = r; };

/** goTo('mill', '?id=...') */
export async function goTo(name: PageName, query = '') {
  await settled();
  const how = isExtra() ? 'replace' : 'push'; // from something that is open on top, the new page takes its place
  router?.[how](PAGES[name].path + query, { scroll: false });
}
/** The same, without leaving the old address in the browser's history. */
export const swapTo = (name: PageName) => router?.replace(PAGES[name].path, { scroll: false });

/** The back arrow: the page before this one, or the page above it when the app was opened right here. */
export function goBack(from: PageName) {
  const { navigation } = window as { navigation?: { canGoBack: boolean } };
  if (navigation?.canGoBack) router?.back();
  else goTo(PAGES[from].parent ?? 'home');
}
