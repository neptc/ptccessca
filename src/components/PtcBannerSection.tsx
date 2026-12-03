import { useState, type ChangeEvent } from 'react';
import { ImagePlus } from 'lucide-react';
import { api } from '../lib/api';
import type { SiteSettings, UserProfile } from '../types/portal';

interface PtcBannerSectionProps {
  settings: SiteSettings;
  user: UserProfile | null;
  token: string | null;
  onSettingsUpdated: (next: SiteSettings) => void;
}

export function PtcBannerSection({
  settings,
  user,
  token,
  onSettingsUpdated,
}: PtcBannerSectionProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const isSuperAdmin = user?.role === 'super_admin';

  async function handleBannerUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !token) return;
    setError('');
    setUploading(true);
    try {
      const uploaded = await api.uploadFile(token, file, 'ptc-banner');
      const res = await api.saveSiteSettings(token, {
        ptcBannerUrl: uploaded.url,
      });
      onSettingsUpdated(res.settings);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-4">
      <div className="relative w-full h-[280px] sm:h-[360px] lg:h-[420px] rounded-xl overflow-hidden border border-stone-200 bg-stone-100">
        {settings.ptcBannerUrl ? (
          <>
            <img
              src={settings.ptcBannerUrl}
              alt="Pateros Technological College Campus"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
            <div className="absolute bottom-0 inset-x-0 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-stone-200">
                  Pateros Technological College
                </p>
                <h1 className="font-display text-2xl sm:text-4xl font-semibold text-white mt-1 text-balance leading-tight">
                  Center for Student Services, Sports, Culture, and the Arts
                </h1>
                {settings.ptcBannerCaption && (
                  <p className="text-sm text-stone-200 mt-2">
                    {settings.ptcBannerCaption}
                  </p>
                )}
              </div>
              {isSuperAdmin && (
                <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-stone-900 bg-white rounded-lg cursor-pointer hover:bg-stone-100 transition-colors shrink-0">
                  <ImagePlus className="w-4 h-4" />
                  <span>{uploading ? 'Uploading...' : 'Replace PTC Picture'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleBannerUpload}
                    disabled={uploading}
                    className="sr-only"
                  />
                </label>
              )}
            </div>
          </>
        ) : (
          <div className="w-full h-full flex flex-col justify-between p-6 sm:p-10 bg-stone-100">
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs font-medium text-stone-500">
                Pateros Technological College · Official Institutional Banner
              </span>
              {isSuperAdmin && (
                <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-900 rounded-lg cursor-pointer hover:bg-emerald-800 transition-colors shrink-0">
                  <ImagePlus className="w-4 h-4" />
                  <span>{uploading ? 'Uploading...' : 'Upload PTC Picture'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleBannerUpload}
                    disabled={uploading}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            <div className="max-w-3xl">
              <h1 className="font-display text-3xl sm:text-5xl font-semibold text-stone-900 text-balance leading-tight">
                Center for Student Services, Sports, Culture, and the Arts
              </h1>
              <p className="text-sm sm:text-base text-stone-600 mt-3 max-w-2xl leading-relaxed">
                Official PTC CESSCA localhost portal for student services, guidance and clinic appointments, sports tryouts, culture and the arts ensembles, and student organizations.
              </p>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-stone-200 pt-4 text-xs text-stone-500">
              <span>PTC Picture Slot — Upload your campus photo via CESSCA Super Admin</span>
              {error && <span className="text-red-700">{error}</span>}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
