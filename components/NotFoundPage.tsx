'use client';

import {useLanguage} from './LanguageProvider';

export default function NotFoundPage() {
  const {t}=useLanguage();
  return (
    <main className="not-found-page">
      <section className="not-found-card" aria-labelledby="not-found-title">
        <span className="not-found-code">404</span>
        <h1 id="not-found-title">{t('Page not found')}</h1>
        <p>{t('The page you are looking for doesn’t exist or may have moved.')}</p>
        <a className="not-found-home" href="/CasinProject/">{t('Back to home')}</a>
      </section>
    </main>
  );
}
