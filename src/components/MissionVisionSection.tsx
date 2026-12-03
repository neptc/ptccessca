import { useState, type FormEvent } from 'react';
import { Pencil } from 'lucide-react';
import { api } from '../lib/api';
import type { SiteSettings, UserProfile } from '../types/portal';

interface MissionVisionSectionProps {
  settings: SiteSettings;
  user: UserProfile | null;
  token: string | null;
  onSettingsUpdated: (next: SiteSettings) => void;
}

export function MissionVisionSection({
  settings,
  user,
  token,
  onSettingsUpdated,
}: MissionVisionSectionProps) {
  const [editing, setEditing] = useState(false);
  const [mission, setMission] = useState(settings.missionText);
  const [vision, setVision] = useState(settings.visionText);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isSuperAdmin = user?.role === 'super_admin';

  function openEditor() {
    setMission(settings.missionText);
    setVision(settings.visionText);
    setEditing(true);
    setError('');
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setError('');
    try {
      const res = await api.saveSiteSettings(token, {
        missionText: mission,
        visionText: vision,
      });
      onSettingsUpdated(res.settings);
      setEditing(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="border-y border-stone-300 py-8 sm:py-10">
        <div className="flex items-center justify-between gap-4 mb-6">
          <p className="text-xs font-medium text-stone-500">
            Pateros Technological College · Institutional Charter
          </p>
          {isSuperAdmin && !editing && (
            <button
              type="button"
              onClick={openEditor}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit Mission &amp; Vision</span>
            </button>
          )}
        </div>

        {editing && isSuperAdmin ? (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-xs font-semibold text-stone-800 mb-2">
                  PTC Mission
                </label>
                <textarea
                  rows={5}
                  value={mission}
                  onChange={(e) => setMission(e.target.value)}
                  placeholder="Enter Pateros Technological College official Mission statement..."
                  className="w-full px-3 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-800 mb-2">
                  PTC Vision
                </label>
                <textarea
                  rows={5}
                  value={vision}
                  onChange={(e) => setVision(e.target.value)}
                  placeholder="Enter Pateros Technological College official Vision statement..."
                  className="w-full px-3 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
                />
              </div>
            </div>
            {error && <p className="text-xs text-red-700">{error}</p>}
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-4 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Charter'}
              </button>
            </div>
          </form>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12">
            <div>
              <h2 className="font-display text-2xl font-semibold text-stone-900">
                Mission
              </h2>
              <p className="text-sm sm:text-base text-stone-700 leading-relaxed mt-3 whitespace-pre-line">
                {settings.missionText ||
                  'No Mission statement has been saved yet. Sign in as CESSCA Super Admin to publish PTC’s official Mission.'}
              </p>
            </div>
            <div className="md:border-l md:border-stone-200 md:pl-12">
              <h2 className="font-display text-2xl font-semibold text-stone-900">
                Vision
              </h2>
              <p className="text-sm sm:text-base text-stone-700 leading-relaxed mt-3 whitespace-pre-line">
                {settings.visionText ||
                  'No Vision statement has been saved yet. Sign in as CESSCA Super Admin to publish PTC’s official Vision.'}
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
