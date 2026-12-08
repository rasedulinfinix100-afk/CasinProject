import Link from 'next/link';

export default function SiteHeader() {
  return <header className="site-header">
    <Link className="brand" href="/"><span className="brand-mark">C</span><span>CASINO<span className="brand-dot">.</span></span></Link>
    <nav className="header-actions" aria-label="Account">
      <Link className="button button-ghost button-small" href="/User/Account/login">Log in</Link>
      <Link className="button button-primary button-small" href="/User/Account/signup">Join now <span aria-hidden="true">↗</span></Link>
    </nav>
  </header>;
}
