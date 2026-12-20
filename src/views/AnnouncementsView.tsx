import React, { useState, useEffect, useMemo } from 'react';
import {
  api,
  AnnouncementCategory,
  AnnouncementItem,
  AnnouncementSummary,
} from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import { getLocalDateStr } from '../utils/schedule.js';
import {
  Megaphone,
  Plus,
  RefreshCw,
  Pin,
  PinOff,
  MapPin,
  ArrowRight,
  Search,
  Edit2,
  Trash2,
  X,
  AlertTriangle,
  Calendar,
} from 'lucide-react';
import {
  Button,
  PageHeader,
  StatCard,
  LoadingSkeleton,
  EmptyState,
  ConfirmDialog,
} from '../components/common/index.js';

interface SubjectOption {
  id: string;
  code: string;
  name: string;
  room?: string;
  isActive?: boolean;
}

type CategoryFilter = 'ALL' | 'PINNED' | AnnouncementCategory;

export const AnnouncementsView: React.FC = () => {
  const { user, showToast, language, tr } = useAuth();
  const isMonitor = user?.role === 'CLASS_MONITOR';

  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [summary, setSummary] = useState<AnnouncementSummary>({
    total: 0,
    pinned: 0,
    roomChanges: 0,
    urgent: 0,
  });
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [subjectFilter, setSubjectFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Composer / Edit state
  const [showComposer, setShowComposer] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<AnnouncementItem | null>(null);
  const [category, setCategory] = useState<AnnouncementCategory>('GENERAL');
  const [subjectId, setSubjectId] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [effectiveDate, setEffectiveDate] = useState<string>(getLocalDateStr());
  const [previousRoom, setPreviousRoom] = useState<string>('');
  const [newRoom, setNewRoom] = useState<string>('');
  const [isPinned, setIsPinned] = useState<boolean>(false);
  const [applyRoomUpdate, setApplyRoomUpdate] = useState<boolean>(true);
  const [sendToTelegram, setSendToTelegram] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<AnnouncementItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [annRes, subRes] = await Promise.all([
        api.getAnnouncements(),
        api.getSubjects(),
      ]);

      if (annRes.success) {
        setAnnouncements(annRes.announcements || []);
        setSummary(
          annRes.summary || {
            total: 0,
            pinned: 0,
            roomChanges: 0,
            urgent: 0,
          }
        );
      }

      if (subRes.success) {
        setSubjects(subRes.subjects || []);
      }
    } catch (err: any) {
      showToast(
        err.message || tr('Failed to load announcements.', 'បរាជ័យក្នុងការផ្ទុកសេចក្តីជូនដំណឹង។'),
        'error'
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const resetComposer = () => {
    setEditingItem(null);
    setCategory('GENERAL');
    setSubjectId('');
    setTitle('');
    setMessage('');
    setEffectiveDate(getLocalDateStr());
    setPreviousRoom('');
    setNewRoom('');
    setIsPinned(false);
    setApplyRoomUpdate(true);
    setSendToTelegram(true);
  };

  const openCreateComposer = (presetCategory: AnnouncementCategory = 'GENERAL') => {
    resetComposer();
    setCategory(presetCategory);
    if (presetCategory === 'ROOM_CHANGE' || presetCategory === 'URGENT') {
      setIsPinned(true);
    }
    setShowComposer(true);
  };

  const openEditComposer = (item: AnnouncementItem) => {
    setEditingItem(item);
    setCategory(item.category);
    setSubjectId(item.subjectId || '');
    setTitle(item.title);
    setMessage(item.message);
    setEffectiveDate(item.effectiveDate || '');
    setPreviousRoom(item.previousRoom || '');
    setNewRoom(item.newRoom || '');
    setIsPinned(item.isPinned);
    setApplyRoomUpdate(false);
    setShowComposer(true);
  };

  const handleSubjectChangeInForm = (nextSubjectId: string) => {
    setSubjectId(nextSubjectId);
    const matched = subjects.find((s) => s.id === nextSubjectId);
    if (matched?.room && (!previousRoom || editingItem === null)) {
      setPreviousRoom(matched.room);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanMsg = message.trim();

    if (cleanTitle.length < 3) {
      showToast(
        tr('Title must be at least 3 characters.', 'ចំណងជើងត្រូវមានយ៉ាងតិច ៣ តួអក្សរ។'),
        'error'
      );
      return;
    }
    if (cleanMsg.length < 5) {
      showToast(
        tr('Message must be at least 5 characters.', 'ខ្លឹមសារត្រូវមានយ៉ាងតិច ៥ តួអក្សរ។'),
        'error'
      );
      return;
    }
    if (category === 'ROOM_CHANGE' && !newRoom.trim()) {
      showToast(
        tr('Please enter the new classroom for a room-change notice.', 'សូមបញ្ចូលបន្ទប់ថ្មីសម្រាប់ការផ្លាស់ប្តូរបន្ទប់។'),
        'error'
      );
      return;
    }

    try {
      setIsSaving(true);
      if (editingItem) {
        const res = await api.updateAnnouncement(editingItem.id, {
          title: cleanTitle,
          message: cleanMsg,
          category,
          subjectId: subjectId || null,
          effectiveDate: effectiveDate || null,
          previousRoom: category === 'ROOM_CHANGE' ? previousRoom.trim() || null : null,
          newRoom: category === 'ROOM_CHANGE' ? newRoom.trim() || null : null,
          isPinned,
        });
        if (res.success) {
          showToast(tr('Notice updated.', 'បានកែប្រែសេចក្តីជូនដំណឹង។'), 'success');
          resetComposer();
          setShowComposer(false);
          await loadData();
        }
      } else {
        const res = await api.createAnnouncement({
          title: cleanTitle,
          message: cleanMsg,
          category,
          subjectId: subjectId || null,
          effectiveDate: effectiveDate || null,
          previousRoom: category === 'ROOM_CHANGE' ? previousRoom.trim() || null : null,
          newRoom: category === 'ROOM_CHANGE' ? newRoom.trim() || null : null,
          isPinned,
          applyRoomUpdate: category === 'ROOM_CHANGE' && Boolean(subjectId) && applyRoomUpdate,
          sendToTelegram,
        });
        if (res.success) {
          showToast(
            res.telegramSent
              ? `${res.message || tr('Notice posted to class.', 'បានផ្សាយសេចក្តីជូនដំណឹងទៅថ្នាក់រៀន។')} ${tr('(Telegram sent)', '(បានផ្ញើទៅ Telegram)')}`
              : res.message || tr('Notice posted to class.', 'បានផ្សាយសេចក្តីជូនដំណឹងទៅថ្នាក់រៀន។'),
            'success'
          );
          resetComposer();
          setShowComposer(false);
          await loadData();
        }
      }
    } catch (err: any) {
      showToast(
        err.message || tr('Failed to save announcement.', 'បរាជ័យក្នុងការរក្សាទុកសេចក្តីជូនដំណឹង។'),
        'error'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePin = async (item: AnnouncementItem) => {
    try {
      const res = await api.togglePinAnnouncement(item.id);
      if (res.success) {
        showToast(
          res.announcement.isPinned
            ? tr('Notice pinned to top.', 'បានខ្ទាស់សេចក្តីជូនដំណឹងនៅខាងលើ។')
            : tr('Notice unpinned.', 'បានដកការខ្ទាស់សេចក្តីជូនដំណឹង។'),
          'success'
        );
        await loadData();
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to update pin status.', 'បរាជ័យក្នុងការផ្លាស់ប្តូរការខ្ទាស់។'), 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setIsDeleting(true);
      const res = await api.deleteAnnouncement(deleteTarget.id);
      if (res.success) {
        showToast(tr('Notice deleted.', 'បានលុបសេចក្តីជូនដំណឹង។'), 'success');
        setDeleteTarget(null);
        await loadData();
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to delete notice.', 'បរាជ័យក្នុងការលុបសេចក្តីជូនដំណឹង។'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredAnnouncements = useMemo(() => {
    return announcements.filter((item) => {
      if (categoryFilter === 'PINNED' && !item.isPinned) return false;
      if (categoryFilter !== 'ALL' && categoryFilter !== 'PINNED' && item.category !== categoryFilter) {
        return false;
      }
      if (subjectFilter === 'CLASS_WIDE' && item.subjectId) return false;
      if (subjectFilter && subjectFilter !== 'CLASS_WIDE' && item.subjectId !== subjectFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = [
          item.title,
          item.message,
          item.subjectCode || '',
          item.subjectName || '',
          item.previousRoom || '',
          item.newRoom || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [announcements, categoryFilter, subjectFilter, searchQuery]);

  const getCategoryLabel = (cat: AnnouncementCategory) => {
    switch (cat) {
      case 'ROOM_CHANGE':
        return tr('Room Change', 'ប្តូរបន្ទប់រៀន');
      case 'CANCELLATION':
        return tr('Class Rescheduled / Cancelled', 'លើកម៉ោង / ផ្អាកសិក្សា');
      case 'URGENT':
        return tr('Urgent Alert', 'ជូនដំណឹងបន្ទាន់');
      case 'EXAM':
        return tr('Exam & Assessment', 'ការប្រឡង និងកិច្ចការ');
      default:
        return tr('General Notice', 'សេចក្តីជូនដំណឹងទូទៅ');
    }
  };

  const getCategoryToneClass = (cat: AnnouncementCategory) => {
    switch (cat) {
      case 'ROOM_CHANGE':
        return 'text-[#60A5FA]';
      case 'CANCELLATION':
      case 'URGENT':
        return 'text-rose-400';
      case 'EXAM':
        return 'text-[#F59E0B]';
      default:
        return 'text-[#00C896]';
    }
  };

  if (isLoading && announcements.length === 0) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton variant="kpi" />
        <LoadingSkeleton variant="table" rows={4} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={tr('Class Announcements & Room-Change Notices', 'សេចក្តីជូនដំណឹងថ្នាក់រៀន និងការផ្លាស់ប្តូរបន្ទប់')}
        subtitle={
          isMonitor
            ? tr(
                'Publish classroom moves, schedule updates, and pinned announcements for ES3 students.',
                'ផ្សព្វផ្សាយការប្តូរបន្ទប់រៀន ការផ្លាស់ប្តូរកាលវិភាគ និងសេចក្តីជូនដំណឹងសំខាន់ៗដល់និស្សិត ES3។'
              )
            : tr(
                'Stay updated with classroom transfers, lecture reschedules, and pinned announcements from your Class Monitor.',
                'តាមដានការប្តូរបន្ទប់រៀន ការលើកម៉ោងសិក្សា និងសេចក្តីជូនដំណឹងសំខាន់ៗពីប្រធានថ្នាក់។'
              )
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={loadData}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              {tr('Refresh', 'ផ្ទុកឡើងវិញ')}
            </Button>
            {isMonitor && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => openCreateComposer('ROOM_CHANGE')}
                  leftIcon={<MapPin className="w-3.5 h-3.5" />}
                >
                  {tr('Room Change', 'ប្តូរបន្ទប់រៀន')}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => (showComposer ? setShowComposer(false) : openCreateComposer('GENERAL'))}
                  leftIcon={showComposer ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                >
                  {showComposer
                    ? tr('Close Form', 'បិទទម្រង់')
                    : tr('Post Notice', 'ផ្សាយសេចក្តីជូនដំណឹង')}
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard
          title={tr('Total Notices', 'សេចក្តីជូនដំណឹងសរុប')}
          value={summary.total}
          subtitle={tr('Published to ES3', 'បានផ្សព្វផ្សាយក្នុងក្រុម ES3')}
          icon={<Megaphone className="w-4 h-4" />}
          accentColor="primary"
        />
        <StatCard
          title={tr('Pinned Notices', 'បានខ្ទាស់ខាងលើ')}
          value={summary.pinned}
          subtitle={tr('Highlighted on dashboard', 'បង្ហាញលើផ្ទាំងដើម')}
          icon={<Pin className="w-4 h-4" />}
          accentColor="success"
        />
        <StatCard
          title={tr('Room Changes', 'ការប្តូរបន្ទប់')}
          value={summary.roomChanges}
          subtitle={tr('Classroom transfers', 'ការផ្លាស់ប្តូរបន្ទប់សិក្សា')}
          icon={<MapPin className="w-4 h-4" />}
          accentColor="secondary"
        />
        <StatCard
          title={tr('Urgent / Rescheduled', 'បន្ទាន់ / លើកម៉ោង')}
          value={summary.urgent}
          subtitle={tr('Priority class updates', 'ព័ត៌មានអាទិភាពខ្ពស់')}
          icon={<AlertTriangle className="w-4 h-4" />}
          accentColor={summary.urgent > 0 ? 'warning' : 'primary'}
        />
      </div>

      {/* Monitor Composer Form */}
      {isMonitor && showComposer && (
        <form
          onSubmit={handleSave}
          className="bg-[#0D1424] rounded-xl border border-[#3B82F6]/40 p-4 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-[#263247] pb-3">
            <div>
              <h2 className="text-sm font-bold text-[#F8FAFC]">
                {editingItem
                  ? tr('Edit Announcement', 'កែប្រែសេចក្តីជូនដំណឹង')
                  : tr('Publish Announcement or Room-Change Notice', 'ផ្សាយសេចក្តីជូនដំណឹង ឬការផ្លាស់ប្តូរបន្ទប់')}
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {tr(
                  'All enrolled students immediately see posted notices in their portal and dashboard.',
                  'និស្សិតទាំងអស់នឹងឃើញសេចក្តីជូនដំណឹងភ្លាមៗនៅក្នុងប្រព័ន្ធ និងផ្ទាំងដើមរបស់ពួកគេ។'
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#94A3B8]">
                {tr('Notice Category', 'ប្រភេទសេចក្តីជូនដំណឹង')}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
                className="w-full px-3 py-2 text-xs bg-[#07090D] border border-[#263247] rounded-lg text-[#F8FAFC] focus:outline-none focus:border-[#3B82F6]"
              >
                <option value="GENERAL">{tr('General Notice', 'សេចក្តីជូនដំណឹងទូទៅ')}</option>
                <option value="ROOM_CHANGE">{tr('Room Change', 'ការផ្លាស់ប្តូរបន្ទប់រៀន')}</option>
                <option value="CANCELLATION">{tr('Class Rescheduled / Cancelled', 'លើកម៉ោង ឬផ្អាកសិក្សា')}</option>
                <option value="EXAM">{tr('Exam & Assessment', 'ការប្រឡង និងកិច្ចការ')}</option>
                <option value="URGENT">{tr('Urgent Alert', 'ជូនដំណឹងបន្ទាន់')}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#94A3B8]">
                {tr('Target Subject', 'មុខវិជ្ជាពាក់ព័ន្ធ')}
              </label>
              <select
                value={subjectId}
                onChange={(e) => handleSubjectChangeInForm(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#07090D] border border-[#263247] rounded-lg text-[#F8FAFC] focus:outline-none focus:border-[#3B82F6]"
              >
                <option value="">{tr('Class-wide (All ES3)', 'ទូទាំងថ្នាក់ ES3')}</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.code} — {sub.name} {sub.room ? `(${sub.room})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-[#94A3B8]">
                  {tr('Effective Date (Optional)', 'ថ្ងៃមានប្រសិទ្ធភាព (ស្រេចចិត្ត)')}
                </label>
                <button
                  type="button"
                  onClick={() => setEffectiveDate(getLocalDateStr())}
                  className="text-[11px] text-[#3B82F6] hover:underline cursor-pointer"
                >
                  {tr('Today', 'ថ្ងៃនេះ')}
                </button>
              </div>
              <input
                type="date"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#07090D] border border-[#263247] rounded-lg text-[#F8FAFC] font-mono tabular-nums focus:outline-none focus:border-[#3B82F6]"
              />
            </div>
          </div>

          {category === 'ROOM_CHANGE' && (
            <div className="p-4 rounded-lg bg-[#07090D] border border-[#263247] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#94A3B8]">
                    {tr('Previous Room (Optional)', 'បន្ទប់ចាស់ (ស្រេចចិត្ត)')}
                  </label>
                  <input
                    type="text"
                    value={previousRoom}
                    onChange={(e) => setPreviousRoom(e.target.value)}
                    placeholder={tr('e.g., G-202', 'ឧ. G-202')}
                    className="w-full px-3 py-2 text-xs bg-[#0D1424] border border-[#263247] rounded-lg text-[#F8FAFC] font-mono focus:outline-none focus:border-[#3B82F6]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#94A3B8]">
                    {tr('New Room', 'បន្ទប់ថ្មី')} *
                  </label>
                  <input
                    type="text"
                    value={newRoom}
                    onChange={(e) => setNewRoom(e.target.value)}
                    required={category === 'ROOM_CHANGE'}
                    placeholder={tr('e.g., Lab 402 or W1-105', 'ឧ. Lab 402 ឬ W1-105')}
                    className="w-full px-3 py-2 text-xs bg-[#0D1424] border border-[#263247] rounded-lg text-[#F8FAFC] font-mono focus:outline-none focus:border-[#3B82F6]"
                  />
                </div>
              </div>

              {!editingItem && subjectId && (
                <label className="flex items-center gap-2 text-xs text-[#F8FAFC] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={applyRoomUpdate}
                    onChange={(e) => setApplyRoomUpdate(e.target.checked)}
                    className="rounded border-[#263247] bg-[#0D1424] text-[#3B82F6] focus:ring-0"
                  />
                  <span>
                    {tr(
                      'Automatically update the subject default room and any active or scheduled session on the effective date',
                      'ធ្វើបច្ចុប្បន្នភាពបន្ទប់លំនាំដើមនៃមុខវិជ្ជា និងវគ្គសិក្សាសកម្ម/ថ្ងៃនោះដោយស្វ័យប្រវត្តិ'
                    )}
                  </span>
                </label>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#94A3B8]">
              {tr('Headline / Title', 'ចំណងជើង')} *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value.slice(0, 140))}
              required
              placeholder={
                category === 'ROOM_CHANGE'
                  ? tr('e.g., Tonight lecture moved from G-202 to Lab 402', 'ឧ. ថ្នាក់ល្ងាចនេះប្តូរពីបន្ទប់ G-202 ទៅ Lab 402')
                  : tr('e.g., Midterm project presentation schedule', 'ឧ. កាលវិភាគធ្វើបទបង្ហាញពាក់កណ្តាលឆមាស')
              }
              className="w-full px-3 py-2 text-xs bg-[#07090D] border border-[#263247] rounded-lg text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-[#94A3B8]">
                {tr('Details & Instructions', 'ព័ត៌មានលម្អិត និងការណែនាំ')} *
              </label>
              <span className="text-[11px] font-mono text-[#94A3B8] tabular-nums">
                {message.trim().length}/1200
              </span>
            </div>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, 1200))}
              rows={3}
              required
              placeholder={tr(
                'Write clear instructions for students (time, building/floor, materials needed, or makeup schedule)...',
                'សរសេរការណែនាំឱ្យបានច្បាស់លាស់សម្រាប់និស្សិត (ម៉ោង អគារ/ជាន់ ឬកាលវិភាគបង្រៀនជំនួស)...'
              )}
              className="w-full px-3 py-2.5 text-xs bg-[#07090D] border border-[#263247] rounded-lg text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#3B82F6] resize-y"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#263247]">
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2 text-xs text-[#F8FAFC] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="rounded border-[#263247] bg-[#07090D] text-[#3B82F6] focus:ring-0"
                />
                <span>{tr('Pin this notice to the top of student dashboards', 'ខ្ទាស់សេចក្តីជូនដំណឹងនេះនៅខាងលើផ្ទាំងនិស្សិត')}</span>
              </label>
              {!editingItem && (
                <label className="flex items-center gap-2 text-xs text-[#93C5FD] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sendToTelegram}
                    onChange={(e) => setSendToTelegram(e.target.checked)}
                    className="rounded border-[#263247] bg-[#07090D] text-[#38BDF8] focus:ring-0"
                  />
                  <span>{tr('Also send alert to ES3 Telegram group', 'ផ្ញើការជូនដំណឹងទៅក្រុម Telegram ES3 ផងដែរ')}</span>
                </label>
              )}
            </div>

            <div className="flex items-center gap-2.5 self-end sm:self-auto">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  resetComposer();
                  setShowComposer(false);
                }}
              >
                {tr('Cancel', 'បោះបង់')}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSaving}
                leftIcon={<Megaphone className="w-4 h-4" />}
              >
                {editingItem
                  ? tr('Save Changes', 'រក្សាទុកការកែប្រែ')
                  : tr('Publish Notice', 'ផ្សាយសេចក្តីជូនដំណឹង')}
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-[#0D1424] rounded-xl border border-[#263247] p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 bg-[#07090D] p-1 rounded-lg border border-[#263247]">
          {(
            [
              { id: 'ALL', label: tr(`All (${summary.total})`, `ទាំងអស់ (${summary.total})`) },
              { id: 'PINNED', label: tr(`Pinned (${summary.pinned})`, `បានខ្ទាស់ (${summary.pinned})`) },
              { id: 'ROOM_CHANGE', label: tr('Room Changes', 'ប្តូរបន្ទប់') },
              { id: 'CANCELLATION', label: tr('Rescheduled', 'លើកម៉ោង') },
              { id: 'URGENT', label: tr('Urgent', 'បន្ទាន់') },
              { id: 'EXAM', label: tr('Exams', 'ការប្រឡង') },
              { id: 'GENERAL', label: tr('General', 'ទូទៅ') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                categoryFilter === tab.id
                  ? 'bg-[#1E293B] text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label={tr('Filter by subject', 'តម្រងតាមមុខវិជ្ជា')}
            className="px-2.5 py-1.5 text-xs bg-[#07090D] border border-[#263247] rounded-lg text-[#F8FAFC] max-w-[210px] focus:outline-none focus:border-[#3B82F6]"
          >
            <option value="">{tr('All Subjects & Class-wide', 'គ្រប់មុខវិជ្ជា និងទូទាំងថ្នាក់')}</option>
            <option value="CLASS_WIDE">{tr('Class-wide Notices Only', 'ទូទាំងថ្នាក់ ES3 ប៉ុណ្ណោះ')}</option>
            {subjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.code} — {sub.name}
              </option>
            ))}
          </select>

          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr('Search title, room, subject...', 'ស្វែងរកចំណងជើង បន្ទប់ មុខវិជ្ជា...')}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#07090D] border border-[#263247] rounded-lg text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
        </div>
      </div>

      {/* Announcements List */}
      {filteredAnnouncements.length === 0 ? (
        <div className="bg-[#0D1424] rounded-xl border border-[#263247] p-8">
          <EmptyState
            icon={<Megaphone className="w-8 h-8 text-[#3B82F6]" />}
            title={tr('No announcements posted yet', 'មិនទាន់មានសេចក្តីជូនដំណឹងនៅឡើយទេ')}
            message={
              isMonitor
                ? tr(
                    'Share classroom moves, schedule updates, or important reminders with all ES3 students.',
                    'ផ្សព្វផ្សាយការប្តូរបន្ទប់រៀន ការផ្លាស់ប្តូរកាលវិភាគ ឬការរំលឹកសំខាន់ៗដល់និស្សិត ES3។'
                  )
                : tr(
                    'No class announcements or room-change notices match your current filter.',
                    'មិនមានសេចក្តីជូនដំណឹង ឬការប្តូរបន្ទប់ដែលត្រូវនឹងតម្រងបច្ចុប្បន្នទេ។'
                  )
            }
            action={
              isMonitor && !showComposer ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => openCreateComposer('GENERAL')}
                  leftIcon={<Plus className="w-4 h-4" />}
                >
                  {tr('Post First Notice', 'ផ្សាយសេចក្តីជូនដំណឹងដំបូង')}
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredAnnouncements.map((item) => (
            <article
              key={item.id}
              className="bg-[#0D1424] rounded-xl border border-[#263247] p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  {/* Quiet 1-line unboxed metadata line */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#94A3B8]">
                    <span className={`font-semibold ${getCategoryToneClass(item.category)}`}>
                      {getCategoryLabel(item.category)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[#F8FAFC]">
                      {item.subjectCode
                        ? `${item.subjectCode} — ${item.subjectName}`
                        : tr('All ES3 Students', 'និស្សិត ES3 ទាំងអស់')}
                    </span>
                    {item.effectiveDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#F8FAFC]">
                          <Calendar className="w-3 h-3 text-[#3B82F6]" />
                          {tr('Effective', 'មានប្រសិទ្ធភាព')} {item.effectiveDate}
                        </span>
                      </>
                    )}
                    {item.isPinned && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-[#00C896] font-medium">
                          <Pin className="w-3 h-3" />
                          {tr('Pinned', 'បានខ្ទាស់')}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Primary Headline */}
                  <h3 className="text-sm sm:text-base font-bold text-[#F8FAFC] leading-snug">
                    {item.title}
                  </h3>
                </div>

                {isMonitor && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() => handleTogglePin(item)}
                      leftIcon={item.isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                    >
                      {item.isPinned ? tr('Unpin', 'ដកខ្ទាស់') : tr('Pin', 'ខ្ទាស់')}
                    </Button>
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() => openEditComposer(item)}
                      leftIcon={<Edit2 className="w-3.5 h-3.5" />}
                    >
                      {tr('Edit', 'កែប្រែ')}
                    </Button>
                    <Button
                      variant="danger"
                      size="xs"
                      onClick={() => setDeleteTarget(item)}
                      leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                    >
                      {tr('Delete', 'លុប')}
                    </Button>
                  </div>
                )}
              </div>

              {/* Room Transfer Spotlight */}
              {item.category === 'ROOM_CHANGE' && item.newRoom && (
                <div className="flex flex-wrap items-center gap-3 px-3.5 py-2.5 rounded-lg bg-[#07090D] border border-[#263247] text-xs">
                  <span className="text-[#94A3B8] font-medium inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#3B82F6]" />
                    {tr('Classroom Move:', 'ការផ្លាស់ប្តូរបន្ទប់៖')}
                  </span>
                  {item.previousRoom && (
                    <>
                      <span className="font-mono text-[#94A3B8] line-through tabular-nums">
                        {item.previousRoom}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#3B82F6]" />
                    </>
                  )}
                  <span className="font-mono font-bold text-[#00C896] tabular-nums">
                    {item.newRoom}
                  </span>
                </div>
              )}

              {/* Message Body */}
              <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed whitespace-pre-wrap break-words">
                {item.message}
              </p>

              {/* Footer Metadata */}
              <div className="pt-2.5 border-t border-[#263247]/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                <span>
                  {tr('Posted by', 'ផ្សាយដោយ')} <strong className="text-[#F8FAFC]">{item.authorName}</strong>
                </span>
                <span className="font-mono tabular-nums">
                  {new Date(item.createdAt).toLocaleString(language === 'km' ? 'km-KH' : 'en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!deleteTarget}
        title={tr('Delete Announcement', 'លុបសេចក្តីជូនដំណឹង')}
        message={
          deleteTarget
            ? tr(
                `Remove "${deleteTarget.title}" from the class notice board?`,
                `តើអ្នកចង់លុប "${deleteTarget.title}" ចេញពីក្តារជូនដំណឹងមែនទេ?`
              )
            : ''
        }
        confirmLabel={tr('Delete Notice', 'លុប')}
        variant="danger"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
