'use client';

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
