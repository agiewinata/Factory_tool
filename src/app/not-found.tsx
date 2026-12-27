import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="page">
      <div className="top"><h1>Halaman tidak ada</h1><p className="lab">This page does not exist.</p></div>
      <p><Link className="link" href="/">Beranda / Home</Link></p>
    </div>
  );
}
