import SiteHeader from './SiteHeader';
import SiteFooter from './SiteFooter';

export default function LandingPage() {
  return (
    <main className="landing-page">
      <SiteHeader />
      <div className="landing-content" aria-label="Home" />
      <SiteFooter />
    </main>
  );
}
