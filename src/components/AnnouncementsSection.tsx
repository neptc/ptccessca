import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  canManageAnnouncementCategory,
  type AnnouncementItem,
  type UserProfile,
} from '../types/portal';

interface AnnouncementsSectionProps {
  announcements: AnnouncementItem[];
  hasMore: boolean;
  loading: boolean;
  user: UserProfile | null;
  token: string | null;
  onLoadMore: (offset: number) => Promise<void>;
  onAnnouncementCreated: (item: AnnouncementItem) => void;
  onAnnouncementUpdated: (item: AnnouncementItem) => void;
  onAnnouncementDeleted: (id: string) => void;
}

export function AnnouncementsSection({
  announcements,
  hasMore,
  loading,
  user,
  token,
  onLoadMore,
  onAnnouncementCreated,
  onAnnouncementUpdated,
  onAnnouncementDeleted,
}: AnnouncementsSectionProps) {
  const announcementsTrackRef = useRef<HTMLDivElement>(null);
  const composerFormRef = useRef<HTMLFormElement>(null);
  const [selectedNotice, setSelectedNotice] = useState<AnnouncementItem | null>(null);
  const [selectedImage, setSelectedImage] = useState<{ url: string; alt: string } | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<AnnouncementItem | null>(null);
  const [openAnnouncementMenu, setOpenAnnouncementMenu] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('CESSCA Advisory');
  const [summary, setSummary] = useState('');
  const [body, setBody] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState('');
  const [error, setError] = useState('');

  const announcementCategories = useMemo(
    () =>
      user?.role === 'super_admin' || user?.role === 'admin'
        ? [
            'CESSCA Advisory',
            'Admission Center',
            'Scholarship Program',
            'Guidance & Discipline',
            'Good Moral',
            'Alumni & Clinic',
            'Sports',
            'Culture and the Arts',
            'Student Organizations',
          ].filter((item) =>
            user
              ? canManageAnnouncementCategory(user.role, user.department, item)
              : false
          )
        : [],
    [user]
  );
  const canManage = announcementCategories.length > 0;

  useEffect(() => {
    if (canManage && !announcementCategories.includes(category)) {
      setCategory(announcementCategories[0] ?? '');
    }
  }, [announcementCategories, canManage, category]);

  useEffect(() => {
    if (composerOpen && editingAnnouncement) {
      composerFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [composerOpen, editingAnnouncement]);

  function slideAnnouncements(direction: 'previous' | 'next') {
    const track = announcementsTrackRef.current;
    if (!track) return;

    const maxScroll = track.scrollWidth - track.clientWidth;
    const firstCard = track.firstElementChild as HTMLElement | null;
    const distance = (firstCard?.offsetWidth ?? track.clientWidth) + 24;
    if (direction === 'previous' && track.scrollLeft <= 1) {
      track.scrollTo({ left: maxScroll, behavior: 'smooth' });
      return;
    }
    if (direction === 'next' && track.scrollLeft >= maxScroll - 1) {
      track.scrollTo({ left: 0, behavior: 'smooth' });
      return;
    }

    track.scrollBy({ left: direction === 'next' ? distance : -distance, behavior: 'smooth' });
  }

  const previousSlideButton = (
    <button
      type="button"
      onClick={() => slideAnnouncements('previous')}
      aria-label="Show previous announcement"
      className="hidden sm:inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 transition-colors"
    >
      <ChevronLeft className="h-5 w-5" />
    </button>
  );
  const nextSlideButton = (
    <button
      type="button"
      onClick={() => slideAnnouncements('next')}
      aria-label="Show next announcement"
      className="hidden sm:inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 transition-colors"
    >
      <ChevronRight className="h-5 w-5" />
    </button>
  );
  const mobileSlideControls = (
    <div className="flex justify-center gap-3 sm:hidden">
      <button
        type="button"
        onClick={() => slideAnnouncements('previous')}
        aria-label="Show previous announcement"
        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 transition-colors"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={() => slideAnnouncements('next')}
        aria-label="Show next announcement"
        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 transition-colors"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  );

  async function handleImageUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !token) return;
    setError('');
    setUploading(true);
    try {
      const res = await api.uploadFile(token, file, 'announcements');
      setImageUrl(res.url);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handlePublish(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        title,
        category,
        summary,
        body: body.trim() || summary,
        imageUrl,
      };
      if (editingAnnouncement) {
        const res = await api.updateAnnouncement(token, editingAnnouncement.id, payload);
        onAnnouncementUpdated(res.announcement);
      } else {
        const res = await api.createAnnouncement(token, payload);
        onAnnouncementCreated(res.announcement);
      }
      setTitle('');
      setCategory(announcementCategories[0] ?? 'CESSCA Advisory');
      setSummary('');
      setBody('');
      setImageUrl('');
      setEditingAnnouncement(null);
      setComposerOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    if (!token) return;
    try {
      await api.deleteAnnouncement(token, id);
      onAnnouncementDeleted(id);
      setOpenAnnouncementMenu(null);
      if (selectedNotice?.id === id) setSelectedNotice(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  function canManageAnnouncement(item: AnnouncementItem): boolean {
    return Boolean(
      user &&
        canManageAnnouncementCategory(user.role, user.department, item.category)
    );
  }

  function handleEdit(item: AnnouncementItem) {
    setEditingAnnouncement(item);
    setTitle(item.title);
    setCategory(item.category);
    setSummary(item.summary);
    setBody(item.body);
    setImageUrl(item.imageUrl);
    setError('');
    setComposerOpen(true);
    setOpenAnnouncementMenu(null);
  }

  async function handleLoadMore() {
    setLoadingMore(true);
    setLoadMoreError('');
    try {
      await onLoadMore(announcements.length);
    } catch (err) {
      setLoadMoreError(err instanceof Error ? err.message : 'Could not load older announcements.');
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/20">
        <div>
          <p className="text-xs font-medium text-stone-200">
            Official Campus Bulletins
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white mt-1">
            Announcements
          </h2>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => {
              if (composerOpen) {
                setComposerOpen(false);
                setEditingAnnouncement(null);
              } else {
                setComposerOpen(true);
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0A3933] bg-white rounded-lg hover:bg-stone-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{composerOpen ? 'Close Composer' : 'Publish Announcement'}</span>
          </button>
        )}
      </div>

      {user?.role === 'admin' && !canManage && (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950" role="alert">
          No announcement category is assigned to this Admin account (department: {user.department}). Ask the Super Admin to assign a department.
        </p>
      )}

      {composerOpen && canManage && (
        <form
          ref={composerFormRef}
          onSubmit={handlePublish}
          className="mt-6 bg-white border border-stone-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-3 border-b border-stone-200 pb-4">
            <h3 className="font-display text-lg font-semibold text-stone-900">
              {editingAnnouncement ? 'Edit Announcement' : 'Publish Announcement'}
            </h3>
            {editingAnnouncement && (
              <button
                type="button"
                onClick={() => {
                  setEditingAnnouncement(null);
                  setComposerOpen(false);
                }}
                className="min-h-11 rounded-lg border border-stone-300 px-3 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                Cancel edit
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Announcement Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter official PTC announcement headline"
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Office / Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:border-emerald-900"
              >
                {announcementCategories.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1.5">
              Short Summary
            </label>
            <input
              type="text"
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="One-sentence overview shown on the homepage card"
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1.5">
              Full Details
            </label>
            <textarea
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Complete announcement instructions, schedule, or requirements..."
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-900"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-stone-800 bg-stone-100 border border-stone-200 rounded-lg cursor-pointer hover:bg-stone-200 transition-colors">
                <ImagePlus className="w-4 h-4" />
                <span>{uploading ? 'Uploading...' : 'Attach Image (Optional)'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleImageUpload}
                  disabled={uploading}
                  className="sr-only"
                />
              </label>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setSelectedImage({ url: imageUrl, alt: title || 'Announcement image' })}
                  className="flex items-center gap-2 text-xs text-emerald-900 font-medium"
                >
                  <img
                    src={imageUrl}
                    alt=""
                    className="h-12 w-16 rounded border border-stone-200 object-cover"
                  />
                  Preview uploaded image
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || uploading}
              className="px-5 py-2 text-xs font-semibold text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors"
            >
              {submitting
                ? editingAnnouncement ? 'Saving...' : 'Publishing...'
                : editingAnnouncement ? 'Save Changes' : 'Post to Homepage'}
            </button>
          </div>

          {error && <p className="text-xs text-red-700">{error}</p>}
        </form>
      )}

      {loading ? (
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          {previousSlideButton}
          <div
            ref={announcementsTrackRef}
            className="min-w-0 w-full flex-1 flex snap-x snap-mandatory gap-6 overflow-x-auto scroll-smooth pb-2 sm:w-auto"
          >
            {[0, 1, 2].map((slot) => (
              <div
                key={slot}
                className="h-[420px] w-full shrink-0 snap-start bg-white border border-stone-200 rounded-xl p-6 animate-pulse flex flex-col justify-between sm:w-[calc(50%-0.75rem)]"
              >
                <div className="h-52 bg-stone-100 rounded-lg" />
                <div className="space-y-2.5">
                  <div className="h-3 w-1/2 bg-stone-100 rounded" />
                  <div className="h-5 w-4/5 bg-stone-100 rounded" />
                  <div className="h-4 w-full bg-stone-100 rounded" />
                </div>
              </div>
            ))}
          </div>
          {mobileSlideControls}
          {nextSlideButton}
        </div>
      ) : announcements.length === 0 ? (
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          {previousSlideButton}
          <div
            ref={announcementsTrackRef}
            className="min-w-0 w-full flex-1 flex snap-x snap-mandatory gap-6 overflow-x-auto scroll-smooth pb-2 sm:w-auto"
          >
            {[1, 2, 3].map((slot) => (
              <div
                key={slot}
                className="min-h-[400px] w-full shrink-0 snap-start bg-white border border-stone-200 rounded-xl p-7 flex flex-col justify-between sm:w-[calc(50%-0.75rem)]"
              >
                <div className="h-48 rounded-lg border border-dashed border-stone-300 bg-stone-50 flex items-center justify-center text-sm text-stone-500">
                  Announcement Image Slot 0{slot}
                </div>
                <div className="pt-5">
                  <p className="text-sm text-stone-500 font-mono tabular-nums">
                    Bulletin 0{slot} · Pending Post
                  </p>
                  <h3 className="font-display text-xl font-semibold text-stone-900 mt-2">
                    No announcements published yet
                  </h3>
                  <p className="text-base text-stone-600 mt-3 leading-relaxed">
                    {canManage
                      ? 'Use "Publish Announcement" above to post official PTC updates and upload images.'
                      : 'Official CESSCA, Sports, Culture, and Organization notices will appear here once published.'}
                  </p>
                </div>
              </div>
            ))}
          </div>
          {mobileSlideControls}
          {nextSlideButton}
        </div>
      ) : (
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          {previousSlideButton}
          <div
            ref={announcementsTrackRef}
            className="min-w-0 w-full flex-1 flex snap-x snap-mandatory gap-6 overflow-x-auto scroll-smooth pb-2 sm:w-auto"
          >
            {announcements.map((item) => (
              <article
                key={item.id}
                className="w-full shrink-0 snap-start bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col justify-between sm:w-[calc(50%-0.75rem)]"
              >
                <div>
                  {item.imageUrl ? (
                    <div className="aspect-[16/10] bg-stone-100 overflow-hidden border-b border-stone-200">
                      <button
                        type="button"
                        onClick={() => setSelectedImage({ url: item.imageUrl, alt: item.title })}
                        aria-label={`View full-size image for ${item.title}`}
                        className="h-full w-full cursor-zoom-in"
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    </div>
                  ) : (
                    <div className="aspect-[16/10] bg-stone-100 border-b border-stone-200 p-6 flex flex-col justify-between">
                      <span className="text-sm font-medium text-stone-500">
                        {item.category}
                      </span>
                      <p className="font-display text-xl font-semibold text-stone-800 leading-snug">
                        {item.title}
                      </p>
                    </div>
                  )}

                  <div className="p-6">
                    <div className="flex items-center gap-2 text-sm text-stone-500">
                      <span>{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {new Date(item.publishedAt).toLocaleDateString()}
                      </span>
                    </div>
                    <h3 className="font-display text-xl font-semibold text-stone-900 mt-2 text-balance">
                      {item.title}
                    </h3>
                    <p className="text-base text-stone-600 mt-3 leading-relaxed line-clamp-3">
                      {item.summary}
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-2 flex items-center justify-between gap-3 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => setSelectedNotice(item)}
                    className="text-xs font-semibold text-emerald-900 hover:text-emerald-700 transition-colors"
                  >
                    Read Full Notice
                  </button>
                  {canManageAnnouncement(item) && (
                    <div className="flex items-center gap-2">
                      {openAnnouncementMenu === item.id && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleEdit(item)}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-stone-300 px-3 text-xs font-medium text-stone-700 hover:bg-stone-50"
                          >
                            <Pencil className="h-4 w-4" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(item.id)}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-red-200 px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4" />
                            Delete
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setOpenAnnouncementMenu((current) => current === item.id ? null : item.id)
                        }
                        aria-label={`Announcement actions for ${item.title}`}
                        aria-expanded={openAnnouncementMenu === item.id}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-full text-stone-500 hover:bg-stone-100 hover:text-stone-900"
                      >
                        <MoreVertical className="h-5 w-5" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
          {mobileSlideControls}
          {nextSlideButton}
        </div>
      )}

      {hasMore && (
        <div className="mt-5 flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={loadingMore}
            className="rounded-lg border border-white/40 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10 disabled:opacity-60"
          >
            {loadingMore ? 'Loading older announcements...' : 'Load older announcements'}
          </button>
          {loadMoreError && (
            <p className="text-sm text-red-200" role="alert">
              {loadMoreError}
            </p>
          )}
        </div>
      )}

      {selectedNotice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white border border-stone-200 rounded-xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="p-5 border-b border-stone-200 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-stone-500">
                  {selectedNotice.category} · {new Date(selectedNotice.publishedAt).toLocaleDateString()} · Posted by {selectedNotice.authorName}
                </p>
                <h3 className="font-display text-2xl font-semibold text-stone-900 mt-1">
                  {selectedNotice.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNotice(null)}
                className="p-2 text-stone-500 hover:text-stone-900 rounded-lg hover:bg-stone-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4">
              {selectedNotice.imageUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedImage({
                      url: selectedNotice.imageUrl,
                      alt: selectedNotice.title,
                    })
                  }
                  aria-label={`View full-size image for ${selectedNotice.title}`}
                  className="w-full cursor-zoom-in"
                >
                  <img
                    src={selectedNotice.imageUrl}
                    alt={selectedNotice.title}
                    referrerPolicy="no-referrer"
                    className="w-full max-h-72 object-contain rounded-lg border border-stone-200"
                  />
                </button>
              )}
              <p className="text-sm font-medium text-stone-800 leading-relaxed">
                {selectedNotice.summary}
              </p>
              <div className="text-sm text-stone-700 leading-relaxed whitespace-pre-line">
                {selectedNotice.body}
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedImage && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Full-size announcement image"
        >
          <button
            type="button"
            onClick={() => setSelectedImage(null)}
            aria-label="Close full-size image"
            className="absolute right-4 top-4 rounded-full bg-white/10 p-3 text-white hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={selectedImage.url}
            alt={selectedImage.alt}
            referrerPolicy="no-referrer"
            className="max-h-[90vh] max-w-[95vw] object-contain"
          />
        </div>
      )}
    </section>
  );
}
