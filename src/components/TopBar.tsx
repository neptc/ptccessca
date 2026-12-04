import type { UserProfile } from '../types/portal';
import ptcLogo from '../images/ptc logo.png';

export type MainTab =
  | 'homepage'
  | 'cessca'
  | 'sports'
  | 'culture'
  | 'organizations'
  | 'profile';

interface TopBarProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  user: UserProfile | null;
  onOpenAuth: () => void;
  onSignOut: () => void;
  showLoginButton?: boolean;
}

export function TopBar({
  activeTab,
  onSelectTab,
  user,
  onOpenAuth,
  showLoginButton = true,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-40 bg-[#0A3933]/95 backdrop-blur-sm border-b border-white/15">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-8">
        <button
          type="button"
          onClick={() => onSelectTab('homepage')}
          aria-label="PTC CESSCA home"
          className="shrink-0 rounded-sm transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <img src={ptcLogo} alt="Pateros Technological College" className="h-10 w-10 sm:h-12 sm:w-12 object-contain" />
        </button>

        <div className="mx-1 sm:mx-4 min-w-0 flex-1 overflow-hidden">
          <span className="sr-only">Pateros Technological College</span>
          <div className="college-marquee flex w-max" aria-hidden="true">
            <span className="pr-16 text-base sm:text-2xl font-semibold tracking-wide text-white">
              PATEROS TECHNOLOGICAL COLLEGE
            </span>
            <span className="pr-16 text-base sm:text-2xl font-semibold tracking-wide text-white">
              PATEROS TECHNOLOGICAL COLLEGE
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => onSelectTab('profile')}
              className={`flex items-center gap-2.5 px-3 py-1.5 rounded-lg border text-left transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'profile'
                  ? 'bg-white text-[#0A3933] border-white'
                  : 'bg-white text-stone-900 border-stone-200 hover:border-stone-400'
              }`}
            >
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.fullName}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-full object-cover shrink-0 border border-stone-200"
                />
              ) : (
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${
                    activeTab === 'profile'
                      ? 'bg-[#0A3933]/10 text-[#0A3933]'
                      : 'bg-emerald-900 text-white'
                  }`}
                >
                  {user.fullName.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="text-xs font-medium max-w-[140px] truncate">
                {user.fullName}
              </span>
            </button>
          ) : showLoginButton ? (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3 sm:px-4 py-2 text-xs font-semibold text-[#0A3933] bg-white rounded-lg hover:bg-stone-100 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A3933]"
            >
              Login
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
