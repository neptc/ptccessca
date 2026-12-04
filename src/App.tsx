import { useEffect, useState } from 'react';
import { AnnouncementsSection } from './components/AnnouncementsSection';
import { AuthModal } from './components/AuthModal';
import { MissionVisionSection } from './components/MissionVisionSection';
import { ProfileAndConsole } from './components/ProfileAndConsole';
import { PtcBannerSection } from './components/PtcBannerSection';
import { RegistrationPage } from './components/RegistrationPage';
import { ServicePortals } from './components/ServicePortals';
import { ServiceTabsBar } from './components/ServiceTabsBar';
import { StudentAccessPage } from './components/StudentAccessPage';
import { TopBar, type MainTab } from './components/TopBar';
import {
  ANNOUNCEMENTS_PAGE_SIZE,
  LIVE_REFRESH_INTERVAL_MS,
  api,
} from './lib/api';
import type {
  AnnouncementItem,
  BootstrapStatus,
  EmailNotificationResult,
  SiteSettings,
  UserProfile,
} from './types/portal';

const AUTH_STORAGE_KEY = 'ptc-cessca-session';

interface AuthSession {
  token: string;
  user: UserProfile | null;
}

function clearStoredSession() {
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch (error) {
    console.error('Unable to clear the saved sign-in session:', error);
  }
}

function readStoredSession(): AuthSession | null {
  try {
    const stored = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!stored) return null;

    const session = JSON.parse(stored) as Partial<AuthSession>;
    if (
      typeof session.token !== 'string' ||
      !session.token ||
      (session.user !== null &&
        (typeof session.user !== 'object' ||
          typeof session.user.id !== 'string' ||
          typeof session.user.fullName !== 'string' ||
          typeof session.user.email !== 'string' ||
          !['super_admin', 'admin', 'user'].includes(session.user.role)))
    ) {
      clearStoredSession();
      return null;
    }

    return { token: session.token, user: session.user ?? null };
  } catch (error) {
    console.error('Unable to read the saved sign-in session:', error);
    clearStoredSession();
    return null;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('homepage');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [inspectionWarningOpen, setInspectionWarningOpen] = useState(false);

  const [session, setSession] = useState<AuthSession | null>(readStoredSession);
  const token = session?.token ?? null;
  const user = session?.user ?? null;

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
  const [registrationEmailNotification, setRegistrationEmailNotification] =
    useState<EmailNotificationResult | null>(null);
  const isRegistrationPage = window.location.pathname.replace(/\/+$/, '') === '/register';
  const inviteCode =
    isRegistrationPage && window.location.hash.length > 1
      ? decodeURIComponent(window.location.hash.slice(1))
      : '';

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const key = event.key.toLowerCase();
      const hasModifier = event.ctrlKey || event.metaKey;
      const isInspectionShortcut =
        event.key === 'F12' ||
        (hasModifier &&
          (key === 'u' || (event.shiftKey && ['i', 'j', 'c'].includes(key))));

      if (!isInspectionShortcut) return;

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest('input, textarea, select, [contenteditable="true"]'))
      ) {
        return;
      }

      event.preventDefault();
      event.stopImmediatePropagation();
      setInspectionWarningOpen(true);
    }

    function handleContextMenu(event: MouseEvent) {
      event.preventDefault();
      setInspectionWarningOpen(true);
    }

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('contextmenu', handleContextMenu, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('contextmenu', handleContextMenu, true);
    };
  }, []);

  useEffect(() => {
    if (!session?.token) {
      clearStoredSession();
      return;
    }

    try {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    } catch (error) {
      console.error('Unable to persist the sign-in session in this browser:', error);
    }
  }, [session]);

  useEffect(() => {
    if (!session?.token) return;
    let active = true;
    api.getMe(session.token)
      .then(({ user: verifiedUser }) => {
        if (active) {
          setSession((current) =>
            current?.token === session.token ? { token: session.token, user: verifiedUser } : current
          );
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof Error && error.message === 'Authentication required.') {
          setSession((current) => current?.token === session.token ? null : current);
        } else {
          console.error('Unable to validate the restored sign-in session:', error);
        }
      });

    return () => {
      active = false;
    };
  }, [session?.token]);

  useEffect(() => {
    if (isRegistrationPage) return;

    let active = true;
    let refreshing = false;
    async function refreshLiveContent() {
      if (!active || refreshing || document.visibilityState === 'hidden') return;
      refreshing = true;
      try {
        const [announcementResult, siteResult] = await Promise.all([
          api.listAnnouncements({ limit: ANNOUNCEMENTS_PAGE_SIZE, offset: 0 }),
          activeTab === 'profile' ? Promise.resolve(null) : api.getSiteSettings(),
        ]);
        if (!active) return;

        if (siteResult) setSiteSettings(siteResult.settings);
        setAnnouncements((current) => {
          const latestIds = new Set(announcementResult.announcements.map((item) => item.id));
          const previouslyLoadedOlderItems = current
            .slice(ANNOUNCEMENTS_PAGE_SIZE)
            .filter((item) => !latestIds.has(item.id));
          return [...announcementResult.announcements, ...previouslyLoadedOlderItems];
        });
        setHasMoreAnnouncements(announcementResult.hasMore);
      } catch (error) {
        if (active) console.error('Unable to refresh live site content:', error);
      } finally {
        refreshing = false;
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') void refreshLiveContent();
    }

    const intervalId = window.setInterval(
      () => void refreshLiveContent(),
      LIVE_REFRESH_INTERVAL_MS
    );
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeTab, isRegistrationPage]);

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
    setSession({ token: nextToken, user: nextUser });
    setBootstrapStatus((prev) => ({
      ...prev,
      hasSuperAdmin: prev.hasSuperAdmin || nextUser.role === 'super_admin',
    }));
    // Immediately present profile on login for Admins and Super Admin
    if (nextUser.role === 'super_admin' || nextUser.role === 'admin') {
      setActiveTab('profile');
    }
  }

  function handleStudentRegistered(
    nextToken: string,
    nextUser: UserProfile,
    emailNotification: EmailNotificationResult
  ) {
    setRegistrationEmailNotification(emailNotification);
    handleAuthenticated(nextToken, nextUser);
  }

  function handleSignOut() {
    setSession(null);
    if (activeTab === 'profile') {
      setActiveTab('homepage');
    }
  }

  function handleProfileUpdated(nextUser: UserProfile) {
    setSession((current) =>
      current ? { ...current, user: nextUser } : current
    );
  }

  const inspectionWarning = inspectionWarningOpen && (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-6 text-center"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="inspection-warning-title"
    >
      <div className="max-w-5xl">
        <h2
          id="inspection-warning-title"
          className="font-sans text-5xl font-black leading-tight text-red-500 sm:text-7xl md:text-8xl"
        >
          PROHIBITED SECTION
        </h2>
        <p className="mt-6 text-2xl font-bold text-white sm:text-4xl md:text-5xl">
          SCHOOL ADMINS CAN SEE YOU!
        </p>
        <button
          type="button"
          className="mt-10 rounded-lg border border-white/40 px-6 py-3 text-lg font-semibold text-white transition hover:bg-white/10"
          onClick={() => setInspectionWarningOpen(false)}
        >
          Close
        </button>
      </div>
    </div>
  );

  if (isRegistrationPage) {
    return (
      <>
        <RegistrationPage
          inviteCode={inviteCode}
          onRegistered={handleAuthenticated}
        />
        {inspectionWarning}
      </>
    );
  }

  if (!user) {
    return (
      <>
        <StudentAccessPage
          onOpenLogin={() => setAuthModalOpen(true)}
          onRegistered={handleStudentRegistered}
        />
        <AuthModal
          open={authModalOpen}
          hasSuperAdmin={bootstrapStatus.hasSuperAdmin}
          bootstrapLoading={!bootstrapChecked}
          bootstrapError={bootstrapError}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={handleAuthenticated}
        />
        {inspectionWarning}
      </>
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
        {registrationEmailNotification && (
          <div
            className={`mx-auto mt-4 flex max-w-7xl items-start justify-between gap-4 rounded-lg border px-4 py-3 text-sm ${
              registrationEmailNotification.sent
                ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                : 'border-amber-200 bg-amber-50 text-amber-950'
            }`}
            role={registrationEmailNotification.sent ? 'status' : 'alert'}
          >
            <p>
              {registrationEmailNotification.sent
                ? `Registration confirmation was accepted for delivery to ${user.email}. Check Inbox and Spam.`
                : `Your account was created, but the registration email could not be sent: ${registrationEmailNotification.message}`}
            </p>
            <button
              type="button"
              onClick={() => setRegistrationEmailNotification(null)}
              className="shrink-0 font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}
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
            onAnnouncementUpdated={(item) =>
              setAnnouncements((prev) => prev.map((current) => current.id === item.id ? item : current))
            }
            onAnnouncementDeleted={(id) =>
              setAnnouncements((prev) => prev.filter((a) => a.id !== id))
            }
          />
        )}

        {(activeTab === 'cessca' ||
          activeTab === 'sports' ||
          activeTab === 'culture' ||
          activeTab === 'organizations') && user && token && (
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
            onProfileUpdated={handleProfileUpdated}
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
      {inspectionWarning}
    </div>
  );
}
