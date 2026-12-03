import { useEffect, useState } from 'react';
import { AnnouncementsSection } from './components/AnnouncementsSection';
import { AuthModal } from './components/AuthModal';
import { MissionVisionSection } from './components/MissionVisionSection';
import { ProfileAndConsole } from './components/ProfileAndConsole';
import { PtcBannerSection } from './components/PtcBannerSection';
import { RegistrationPage } from './components/RegistrationPage';
import { ServicePortals } from './components/ServicePortals';
import { ServiceTabsBar } from './components/ServiceTabsBar';
import { TopBar, type MainTab } from './components/TopBar';
import { ANNOUNCEMENTS_PAGE_SIZE, api } from './lib/api';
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
  });
  const [bootstrapChecked, setBootstrapChecked] = useState(false);
  const [bootstrapError, setBootstrapError] = useState('');

  const [siteSettings, setSiteSettings] = useState<SiteSettings>({
    ptcBannerUrl: '',
    ptcBannerCaption: '',
    missionText: '',
    visionText: '',
    updatedAt: '',
    updatedBy: '',
  });

  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [hasMoreAnnouncements, setHasMoreAnnouncements] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const isRegistrationPage = window.location.pathname.replace(/\/+$/, '') === '/register';
  const inviteCode =
    isRegistrationPage && window.location.hash.length > 1
      ? decodeURIComponent(window.location.hash.slice(1))
      : '';

  useEffect(() => {
    api.getBootstrapStatus()
      .then(setBootstrapStatus)
      .catch((error: unknown) => {
        setBootstrapError(
          error instanceof Error ? error.message : 'Could not check CESSCA account setup.'
        );
      })
      .finally(() => setBootstrapChecked(true));

    Promise.all([
      api.getSiteSettings(),
      api.listAnnouncements({ limit: ANNOUNCEMENTS_PAGE_SIZE, offset: 0 }),
    ])
      .then(([site, ann]) => {
        setSiteSettings(site.settings);
        setAnnouncements(ann.announcements);
        setHasMoreAnnouncements(ann.hasMore);
      })
      .catch(() => {})
      .finally(() => setLoadingInitial(false));
  }, []);

  async function loadMoreAnnouncements(offset: number) {
    const result = await api.listAnnouncements({
      limit: ANNOUNCEMENTS_PAGE_SIZE,
      offset,
    });
    setAnnouncements((current) => {
      const currentIds = new Set(current.map((item) => item.id));
      return [
        ...current,
        ...result.announcements.filter((item) => !currentIds.has(item.id)),
      ];
    });
    setHasMoreAnnouncements(result.hasMore);
  }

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

  if (isRegistrationPage) {
    return (
      <RegistrationPage
        inviteCode={inviteCode}
        onRegistered={handleAuthenticated}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#0A3933] text-stone-100">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        onOpenAuth={() => setAuthModalOpen(true)}
        onSignOut={handleSignOut}
      />

      <main className="flex-1">
        {/* Sketch Zone 1: PTC PICTURE */}
        <PtcBannerSection />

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
            hasMore={hasMoreAnnouncements}
            loading={loadingInitial}
            user={user}
            token={token}
            onLoadMore={loadMoreAnnouncements}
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

      <AuthModal
        open={authModalOpen}
        hasSuperAdmin={bootstrapStatus.hasSuperAdmin}
        bootstrapLoading={!bootstrapChecked}
        bootstrapError={bootstrapError}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
