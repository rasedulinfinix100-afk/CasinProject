'use client';

export default function NotFoundPage() {
  return (
    <main className="not-found-page">
      <section className="not-found-card" aria-labelledby="not-found-title">
        <span className="not-found-code">404</span>
        <h1 id="not-found-title">Page not found</h1>
        <p>The page you are looking for doesn’t exist or may have moved.</p>
        <a className="not-found-home" href="/CasinProject/">Back to home</a>
      </section>
    </main>
  );
}
