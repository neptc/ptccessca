import type { MainTab } from './TopBar';
import type { UserProfile } from '../types/portal';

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

  return (
    <section aria-label="Tabs for services" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-6">
      <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-stone-200">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`px-4 py-2.5 text-xs sm:text-sm font-medium rounded-t-lg border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'border-emerald-900 bg-white text-emerald-950'
                  : 'border-transparent text-stone-600 hover:text-stone-900 hover:bg-stone-100/80'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
