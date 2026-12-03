import type { MainTab } from './TopBar';
import { getAdminPortal, type UserProfile } from '../types/portal';

interface ServiceTabsBarProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  user: UserProfile | null;
}

export function ServiceTabsBar({
  activeTab,
  onSelectTab,
  user,
}: ServiceTabsBarProps) {
  const tabs: Array<{ id: MainTab; label: string }> = [
    { id: 'homepage', label: 'Announcements' },
    { id: 'cessca', label: 'CESSCA Services' },
    { id: 'sports', label: 'Sports' },
    { id: 'culture', label: 'Culture and the Arts' },
    { id: 'organizations', label: 'Other Services · All Organizations' },
  ];

  if (user) {
    tabs.push({
      id: 'profile',
      label:
        user.role === 'super_admin'
          ? 'CESSCA Super Admin Console'
          : user.role === 'admin'
            ? 'Admin Profile & Queue'
            : 'My Appointments & Profile',
    });
  }

  const visibleTabs =
    user?.role === 'admin'
      ? tabs.filter(
          (tab) =>
            tab.id === 'homepage' ||
            tab.id === 'profile' ||
            tab.id === getAdminPortal(user.department)
        )
      : tabs;

  return (
    <section aria-label="Tabs for services" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-6">
      <div className="overflow-x-auto overscroll-x-contain border-b border-white/20 pb-1">
        <div className="mx-auto flex w-max min-w-full justify-start sm:justify-center items-center gap-1 sm:gap-2">
          {visibleTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`px-3 sm:px-5 py-3 text-xs sm:text-base font-medium rounded-t-lg border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-white bg-white text-[#0A3933]'
                    : 'border-transparent text-stone-100 hover:text-white hover:bg-white/10'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
