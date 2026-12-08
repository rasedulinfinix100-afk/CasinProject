import { useState } from 'react';
import LandingPage from './components/LandingPage';
import LoginPage from './components/LoginPage';
import SignupPage from './components/SignupPage';

type Page = 'home' | 'login' | 'signup';

export default function App() {
  const [page, setPage] = useState<Page>('home');

  return (
    <div className="app-shell">
      {page === 'home' && <LandingPage onLogin={() => setPage('login')} onSignup={() => setPage('signup')} />}
      {page === 'login' && <LoginPage onBack={() => setPage('home')} onSignup={() => setPage('signup')} />}
      {page === 'signup' && <SignupPage onBack={() => setPage('home')} onLogin={() => setPage('login')} />}
    </div>
  );
}