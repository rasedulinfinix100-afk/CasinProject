import SiteHeader from './SiteHeader';
import HomeBanner from './HomeBanner';
import HomeCrashGames from './HomeCrashGames';

export default function LandingPage() {
  return (
    <main className="landing-page">
      <SiteHeader />
      <div className="landing-content" aria-label="Home"><HomeBanner /><HomeCrashGames /></div>
    </main>
  );
}
