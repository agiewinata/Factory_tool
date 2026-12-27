// Preview mode only: puts the sample mill in this browser, then lets db.ts use it in place of a server.
export async function prepare() {
  const pv = await import('./preview');
  const ref = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split('.')[0];
  await pv.seed(`sb-${ref}-auth-token`);
  (await import('./db')).usePreview(pv);
}
