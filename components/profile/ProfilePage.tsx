'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAccountState } from '../../lib/useAccountState';
import SiteFooter from '../SiteFooter';
import ProfileTopBar from './ProfileTopBar';
import PlayerCard from './PlayerCard';
import LevelCard from './LevelCard';
import WalletOverview from './WalletOverview';
import WalletActions from './WalletActions';
import AccountShortcuts from './AccountShortcuts';
import SettingsSection from './SettingsSection';
import './ProfilePage.css';

export default function ProfilePage() {
  const router = useRouter();
  const account = useAccountState();

  useEffect(() => {
    if (!account.loading && !account.userId) {
      router.replace('/User/Account/login/');
    }
  }, [account.loading, account.userId, router]);

  if (account.loading || !account.userId) {
    return <main className="profile-page"><ProfileTopBar /><div className="profile-loading" role="status" aria-live="polite"><span className="profile-loading__spinner" aria-hidden="true" /><span className="profile-loading__text">Loading your profile…</span></div></main>;
  }

  return (
    <main className="profile-page">
      <ProfileTopBar />
      <div className="profile-content">
        <PlayerCard />
        <LevelCard />
        <WalletOverview />
        <WalletActions />
        <AccountShortcuts />
        <SettingsSection />
      </div>
      <SiteFooter />
    </main>
  );
}
