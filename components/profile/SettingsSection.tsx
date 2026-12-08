import SettingsRow from './SettingsRow';
import './SettingsSection.css';

export default function SettingsSection() {
  return (
    <div className="profile-settings">
      <section className="settings-group" aria-label="Account settings">
        <SettingsRow icon="bell" title="Notifications" detail="Manage alerts" />
        <SettingsRow icon="moon" title="Do Not Disturb" detail="Coming soon" />
      </section>
      <section className="settings-group" aria-label="Security settings">
        <SettingsRow icon="shield" title="Security" detail="Password and sessions" />
        <SettingsRow icon="key" title="Change Password" detail="Coming soon" />
      </section>
      <section className="settings-group" aria-label="Preferences">
        <SettingsRow icon="globe" title="Language" detail="English" />
        <SettingsRow icon="volume" title="Sound" detail="Coming soon" />
      </section>
      <section className="settings-group" aria-label="Account">
        <SettingsRow icon="help" title="Help & Support" detail="Coming soon" />
        <SettingsRow icon="logout" title="Log out" detail="Coming soon" danger />
      </section>
    </div>
  );
}
