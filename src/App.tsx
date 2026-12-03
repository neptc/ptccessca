import { useEffect, useState } from 'react';
import { AnnouncementsSection } from './components/AnnouncementsSection';
import { AuthModal } from './components/AuthModal';
import { MissionVisionSection } from './components/MissionVisionSection';
import { ProfileAndConsole } from './components/ProfileAndConsole';
import { PtcBannerSection } from './components/PtcBannerSection';
import { ServicePortals } from './components/ServicePortals';
import { ServiceTabsBar } from './components/ServiceTabsBar';
import { TopBar, type MainTab } from './components/TopBar';
import { api } from './lib/api';
import type {
  AnnouncementItem,
  BootstrapStatus,
  SiteSettings,
  UserProfile,
} from './types/portal';

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('homepage');
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Bearer token held strictly in React memory (never localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);

  const [bootstrapStatus, setBootstrapStatus] = useState<BootstrapStatus>({
    hasSuperAdmin: true,
    storageMode: 'localhost-file',
    blobMode: 'localhost-uploads',
  });

  const [siteSettings, setSiteSettings] = useState<SiteSettings>({
    ptcBannerUrl: '',
    ptcBannerCaption: '',
    missionText: '',
    visionText: '',
    updatedAt: '',
    updatedBy: '',
  });

  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);

  useEffect(() => {
    Promise.all([
      api.getBootstrapStatus(),
      api.getSiteSettings(),
      api.listAnnouncements(),
    ])
      .then(([boot, site, ann]) => {
        setBootstrapStatus(boot);
        setSiteSettings(site.settings);
        setAnnouncements(ann.announcements);
      })
      .catch(() => {})
      .finally(() => setLoadingInitial(false));
  }, []);

  function handleAuthenticated(nextToken: string, nextUser: UserProfile) {
    setToken(nextToken);
    setUser(nextUser);
    setBootstrapStatus((prev) => ({
      ...prev,
      hasSuperAdmin: prev.hasSuperAdmin || nextUser.role === 'super_admin',
    }));
    // Immediately present profile on login for Admins and Super Admin
    if (nextUser.role === 'super_admin' || nextUser.role === 'admin') {
      setActiveTab('profile');
    }
  }

  function handleSignOut() {
    setToken(null);
    setUser(null);
    if (activeTab === 'profile') {
      setActiveTab('homepage');
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-stone-900">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        onOpenAuth={() => setAuthModalOpen(true)}
        onSignOut={handleSignOut}
      />

      <main className="flex-1">
        {/* Sketch Zone 1: PTC PICTURE */}
        <PtcBannerSection
          settings={siteSettings}
          user={user}
          token={token}
          onSettingsUpdated={setSiteSettings}
        />

        {/* Sketch Zone 2: TABS FOR SERVICES */}
        <ServiceTabsBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          user={user}
        />

        {/* Sketch Zone 3: Active Portal View */}
        {activeTab === 'homepage' && (
          <AnnouncementsSection
            announcements={announcements}
            loading={loadingInitial}
            user={user}
            token={token}
            onAnnouncementCreated={(item) =>
              setAnnouncements((prev) => [item, ...prev])
            }
            onAnnouncementDeleted={(id) =>
              setAnnouncements((prev) => prev.filter((a) => a.id !== id))
            }
          />
        )}

        {(activeTab === 'cessca' ||
          activeTab === 'sports' ||
          activeTab === 'culture' ||
          activeTab === 'organizations') && (
          <ServicePortals
            portal={activeTab}
            user={user}
            token={token}
            onSubmissionCreated={() => {}}
          />
        )}

        {activeTab === 'profile' && user && token && (
          <ProfileAndConsole
            user={user}
            token={token}
            bootstrapStatus={bootstrapStatus}
            siteSettings={siteSettings}
            onProfileUpdated={setUser}
            onSiteSettingsUpdated={setSiteSettings}
            onSignOut={handleSignOut}
          />
        )}

        {/* Sketch Zone 4: MISSION | VISION */}
        <MissionVisionSection
          settings={siteSettings}
          user={user}
          token={token}
          onSettingsUpdated={setSiteSettings}
        />
      </main>

      <footer className="border-t border-stone-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-500">
          <p>
            Pateros Technological College · Center for Student Services, Sports, Culture, and the Arts (CESSCA)
          </p>
          <p>Localhost Campus Portal</p>
        </div>
      </footer>

      <AuthModal
        open={authModalOpen}
        bootstrapStatus={bootstrapStatus}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
