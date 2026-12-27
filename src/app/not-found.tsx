import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="auth">
      <h1 className="ttl">404</h1>
      <p className="lab">Halaman ini tidak ada. / This page does not exist.</p>
      <p><Link className="swap" href="/">Giling</Link></p>
    </div>
  );
}
