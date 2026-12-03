import type { UserProfile } from '../types/portal';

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
}

export function TopBar({
  activeTab,
  onSelectTab,
  user,
  onOpenAuth,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-40 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-stone-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('homepage')}
          className="font-display text-lg sm:text-xl font-semibold tracking-tight text-stone-900 whitespace-nowrap shrink-0 hover:text-emerald-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-900 rounded-sm"
        >
          PTC · CESSCA
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600"
        >
          <button
            type="button"
            onClick={() => onSelectTab('homepage')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              activeTab === 'homepage'
                ? 'border-emerald-900 text-stone-900'
                : 'border-transparent hover:text-stone-900'
            }`}
          >
            Announcements
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('cessca')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              activeTab === 'cessca'
                ? 'border-emerald-900 text-stone-900'
                : 'border-transparent hover:text-stone-900'
            }`}
          >
            CESSCA Services
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('sports')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              activeTab === 'sports'
                ? 'border-emerald-900 text-stone-900'
                : 'border-transparent hover:text-stone-900'
            }`}
          >
            Sports
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('culture')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              activeTab === 'culture'
                ? 'border-emerald-900 text-stone-900'
                : 'border-transparent hover:text-stone-900'
            }`}
          >
            Culture &amp; Arts
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('organizations')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              activeTab === 'organizations'
                ? 'border-emerald-900 text-stone-900'
                : 'border-transparent hover:text-stone-900'
            }`}
          >
            Organizations
          </button>
        </nav>

        {/* Zone 3: Top Login / Profile Action */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => onSelectTab('profile')}
              className={`flex items-center gap-2.5 px-3 py-1.5 rounded-lg border text-left transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'profile'
                  ? 'bg-emerald-900 text-white border-emerald-900'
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
                      ? 'bg-white/20 text-white'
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
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-900 focus-visible:ring-offset-2"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
