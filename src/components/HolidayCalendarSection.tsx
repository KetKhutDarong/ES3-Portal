import React, { useState, useEffect } from 'react';
import { api, HolidayItem, HolidayType } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import { getLocalDateStr } from '../utils/schedule.js';
import {
  CalendarOff,
  GraduationCap,
  PlusCircle,
  Edit2,
  Trash2,
  X,
  Calendar,
  AlertCircle,
} from 'lucide-react';
import { Button, ConfirmDialog, EmptyState, Input, Select } from './common/index.js';

interface HolidayCalendarSectionProps {
  semesters: any[];
  onCountChange?: (count: number) => void;
  externalCreateTrigger?: number;
}

const PRESETS: Array<{ title: string; type: HolidayType; description: string }> = [
  {
    title: 'Water Festival (Bon Om Touk)',
    type: 'HOLIDAY',
    description: 'Cambodian public holiday — no regular classes scheduled.',
  },
  {
    title: 'Pchum Ben Festival',
    type: 'HOLIDAY',
    description: 'National holiday — regular attendance check-ins paused.',
  },
  {
    title: 'Khmer New Year (Choul Chnam Thmey)',
    type: 'HOLIDAY',
    description: 'Khmer New Year university holiday.',
  },
  {
    title: 'Midterm Exam Week',
    type: 'EXAM_WEEK',
    description: 'Midterm examination period — regular lecture prompts skipped.',
  },
  {
    title: 'Final Exam Week',
    type: 'EXAM_WEEK',
    description: 'Final examination period — regular lecture prompts skipped.',
  },
  {
    title: 'Semester Break',
    type: 'BREAK',
    description: 'Inter-semester academic break.',
  },
];

function calcDayCount(startDate: string, endDate: string): number {
  const start = new Date(`${startDate}T00:00:00Z`).getTime();
  const end = new Date(`${endDate}T00:00:00Z`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 1;
  return Math.round((end - start) / 86400000) + 1;
}

export const HolidayCalendarSection: React.FC<HolidayCalendarSectionProps> = ({
  semesters,
  onCountChange,
  externalCreateTrigger = 0,
}) => {
  const { showToast, tr } = useAuth();
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [todayDate, setTodayDate] = useState<string>(getLocalDateStr());
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [typeFilter, setTypeFilter] = useState<'ALL' | HolidayType>('ALL');

  const [showModal, setShowModal] = useState<boolean>(false);
  const [editingHoliday, setEditingHoliday] = useState<HolidayItem | null>(null);
  const [title, setTitle] = useState<string>('');
  const [type, setType] = useState<HolidayType>('HOLIDAY');
  const [startDate, setStartDate] = useState<string>(getLocalDateStr());
  const [endDate, setEndDate] = useState<string>(getLocalDateStr());
  const [description, setDescription] = useState<string>('');
  const [semesterId, setSemesterId] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const [holidayToDelete, setHolidayToDelete] = useState<HolidayItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const loadHolidays = async () => {
    try {
      setIsLoading(true);
      const res = await api.getHolidays();
      if (res.success) {
        setHolidays(res.holidays || []);
        if (res.todayDate) setTodayDate(res.todayDate);
        if (onCountChange) onCountChange((res.holidays || []).length);
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to load holiday calendar.', 'បរាជ័យក្នុងការផ្ទុកប្រតិទិនថ្ងៃឈប់សម្រាក។'), 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadHolidays();
  }, []);

  useEffect(() => {
    if (externalCreateTrigger > 0) {
      openCreateModal();
    }
  }, [externalCreateTrigger]);

  const openCreateModal = () => {
    const activeSem = semesters.find((s) => s.status === 'ACTIVE' || s.isActive) || semesters[0];
    const today = todayDate || getLocalDateStr();
    setEditingHoliday(null);
    setTitle('');
    setType('HOLIDAY');
    setStartDate(today);
    setEndDate(today);
    setDescription('');
    setSemesterId(activeSem?.id || '');
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (h: HolidayItem) => {
    setEditingHoliday(h);
    setTitle(h.title);
    setType(h.type);
    setStartDate(h.startDate);
    setEndDate(h.endDate);
    setDescription(h.description || '');
    setSemesterId(h.semesterId || '');
    setFormError(null);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!title.trim() || !startDate) {
      setFormError(tr('Title and start date are required.', 'តម្រូវឱ្យបំពេញចំណងជើង និងថ្ងៃចាប់ផ្តើម។'));
      return;
    }
    const effectiveEnd = endDate.trim() || startDate;
    if (effectiveEnd < startDate) {
      setFormError(tr('End date cannot be before start date.', 'ថ្ងៃបញ្ចប់មិនអាចមុនថ្ងៃចាប់ផ្តើមបានទេ។'));
      return;
    }

    try {
      setIsSaving(true);
      if (editingHoliday) {
        const res = await api.updateHoliday(editingHoliday.id, {
          title: title.trim(),
          type,
          startDate,
          endDate: effectiveEnd,
          description: description.trim(),
          semesterId: semesterId || null,
        });
        if (res.success) {
          showToast(res.message || tr('Calendar entry updated.', 'បានកែប្រែប្រតិទិន។'), 'success');
          setShowModal(false);
          await loadHolidays();
        }
      } else {
        const res = await api.createHoliday({
          title: title.trim(),
          type,
          startDate,
          endDate: effectiveEnd,
          description: description.trim(),
          semesterId: semesterId || null,
        });
        if (res.success) {
          showToast(res.message || tr('Added to holiday calendar.', 'បានបន្ថែមទៅក្នុងប្រតិទិន។'), 'success');
          setShowModal(false);
          await loadHolidays();
        }
      }
    } catch (err: any) {
      setFormError(err.message || tr('Failed to save calendar entry.', 'មិនអាចរក្សាទុកបានទេ។'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!holidayToDelete) return;
    try {
      setIsDeleting(true);
      const res = await api.deleteHoliday(holidayToDelete.id);
      if (res.success) {
        showToast(res.message || tr('Calendar entry removed.', 'បានលុបចេញពីប្រតិទិន។'), 'success');
        setHolidayToDelete(null);
        await loadHolidays();
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to remove calendar entry.', 'បរាជ័យក្នុងការលុប។'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const filtered = holidays.filter((h) => typeFilter === 'ALL' || h.type === typeFilter);

  const renderTypeBadge = (entryType: HolidayType) => {
    if (entryType === 'EXAM_WEEK') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#3B82F6]/15 text-[#93C5FD] border border-[#3B82F6]/30">
          <GraduationCap className="w-3 h-3" />
          {tr('EXAM WEEK', 'សប្តាហ៍ប្រឡង')}
        </span>
      );
    }
    if (entryType === 'BREAK') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#8B5CF6]/15 text-[#C4B5FD] border border-[#8B5CF6]/30">
          <Calendar className="w-3 h-3" />
          {tr('BREAK', 'វិស្សមកាល')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/30">
        <CalendarOff className="w-3 h-3" />
        {tr('HOLIDAY', 'ថ្ងៃឈប់សម្រាក')}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Info & Filter Bar */}
      <div className="bg-[#0D1424] border border-[#263247] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="text-xs font-bold text-[#F8FAFC]">
            {tr('University Holiday & Exam Week Calendar', 'ប្រតិទិនថ្ងៃឈប់សម្រាក និងសប្តាហ៍ប្រឡង')}
          </h3>
          <p className="text-[11px] text-[#94A3B8]">
            {tr(
              'Dates listed here are skipped automatically on the dashboard so you do not need to click Lecturer Leave or Start QR.',
              'ថ្ងៃដែលបានកំណត់នៅទីនេះនឹងត្រូវរំលងដោយស្វ័យប្រវត្តិលើផ្ទាំងគ្រប់គ្រង ដោយមិនចាំបាច់ចុច សាស្ត្រាចារ្យសុំច្បាប់ ឬ បើក QR ឡើយ។'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-[#07090D] p-1 rounded-lg border border-[#263247]">
            {(
              [
                { key: 'ALL', label: tr('All', 'ទាំងអស់') },
                { key: 'HOLIDAY', label: tr('Holidays', 'ឈប់សម្រាក') },
                { key: 'EXAM_WEEK', label: tr('Exams', 'ប្រឡង') },
                { key: 'BREAK', label: tr('Breaks', 'វិស្សមកាល') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setTypeFilter(opt.key)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                  typeFilter === opt.key
                    ? 'bg-[#3B82F6] text-white'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={openCreateModal}
            leftIcon={<PlusCircle className="w-3.5 h-3.5" />}
          >
            {tr('Add Date / Week', 'បន្ថែមថ្ងៃឈប់សម្រាក')}
          </Button>
        </div>
      </div>

      {/* Calendar Table */}
      <div className="bg-[#0D1424] border border-[#263247] rounded-xl overflow-hidden shadow-lg">
        {isLoading ? (
          <div className="p-8 text-center text-xs text-[#94A3B8]">
            {tr('Loading holiday calendar...', 'កំពុងផ្ទុកប្រតិទិន...')}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title={tr('No holidays or exam weeks added', 'មិនទាន់មានថ្ងៃឈប់សម្រាក ឬសប្តាហ៍ប្រឡងទេ')}
            message={tr(
              'Add Water Festival, Pchum Ben, Khmer New Year, or exam weeks once so the dashboard skips them automatically.',
              'បន្ថែមបុណ្យអុំទូក ភ្ជុំបិណ្ឌ ចូលឆ្នាំខ្មែរ ឬសប្តាហ៍ប្រឡងម្តង ដើម្បីឱ្យផ្ទាំងគ្រប់គ្រងរំលងដោយស្វ័យប្រវត្តិ។'
            )}
            action={
              <Button variant="primary" size="sm" onClick={openCreateModal} leftIcon={<PlusCircle className="w-3.5 h-3.5" />}>
                {tr('Add First Holiday / Exam Week', 'បន្ថែមថ្ងៃដំបូង')}
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#07090D] border-b border-[#263247] text-[#94A3B8] text-[11px] font-medium">
                  <th className="py-2.5 px-4">{tr('Type', 'ប្រភេទ')}</th>
                  <th className="py-2.5 px-4">{tr('Event / Title', 'ឈ្មោះកម្មវិធី')}</th>
                  <th className="py-2.5 px-4">{tr('Dates', 'កាលបរិច្ឆេទ')}</th>
                  <th className="py-2.5 px-4 text-center">{tr('Duration', 'រយៈពេល')}</th>
                  <th className="py-2.5 px-4 text-center">{tr('Status', 'ស្ថានភាព')}</th>
                  <th className="py-2.5 px-4 text-right">{tr('Actions', 'សកម្មភាព')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#263247]/60">
                {filtered.map((h) => {
                  const days = calcDayCount(h.startDate, h.endDate);
                  const isToday = todayDate >= h.startDate && todayDate <= h.endDate;
                  const isUpcoming = h.startDate > todayDate;
                  return (
                    <tr key={h.id} className="hover:bg-[#1E293B]/40 transition-colors">
                      <td className="py-3.5 px-4 whitespace-nowrap">{renderTypeBadge(h.type)}</td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#F8FAFC]">{h.title}</div>
                        {h.description && (
                          <div className="text-[11px] text-[#94A3B8] mt-0.5 line-clamp-1">
                            {h.description}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[#F8FAFC] whitespace-nowrap">
                        {h.startDate === h.endDate ? h.startDate : `${h.startDate} → ${h.endDate}`}
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono text-[#94A3B8] whitespace-nowrap">
                        {days} {days === 1 ? tr('day', 'ថ្ងៃ') : tr('days', 'ថ្ងៃ')}
                      </td>
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        {isToday ? (
                          <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30">
                            {tr('TODAY', 'ថ្ងៃនេះ')}
                          </span>
                        ) : isUpcoming ? (
                          <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#3B82F6]/15 text-[#93C5FD] border border-[#3B82F6]/30">
                            {tr('UPCOMING', 'ជិតមកដល់')}
                          </span>
                        ) : (
                          <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#1E293B] text-[#94A3B8] border border-[#263247]">
                            {tr('PAST', 'កន្លងផុត')}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="xs"
                            onClick={() => openEditModal(h)}
                            leftIcon={<Edit2 className="w-3 h-3" />}
                          >
                            {tr('Edit', 'កែប្រែ')}
                          </Button>
                          <Button
                            variant="danger"
                            size="xs"
                            onClick={() => setHolidayToDelete(h)}
                            leftIcon={<Trash2 className="w-3 h-3" />}
                          >
                            {tr('Delete', 'លុប')}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Holiday Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#07090D]/90 backdrop-blur-md">
          <div className="bg-[#0D1424] rounded-2xl shadow-2xl border border-[#263247] max-w-lg w-full max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-[#263247] bg-[#07090D]">
              <div>
                <h2 className="text-base font-bold text-[#F8FAFC]">
                  {editingHoliday
                    ? tr('Edit Calendar Entry', 'កែសម្រួលថ្ងៃឈប់សម្រាក')
                    : tr('Add Holiday / Exam Week', 'បន្ថែមថ្ងៃឈប់សម្រាក ឬសប្តាហ៍ប្រឡង')}
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  {tr(
                    'Scheduled classes on these dates are skipped automatically on the dashboard.',
                    'ម៉ោងរៀនតាមកាលវិភាគក្នុងថ្ងៃទាំងនេះនឹងត្រូវរំលងដោយស្វ័យប្រវត្តិលើផ្ទាំងគ្រប់គ្រង។'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mx-5 mt-4 p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-start gap-2.5 text-xs text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="p-5 space-y-4">
              {!editingHoliday && (
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-[#94A3B8]">
                    {tr('Quick Presets', 'ជម្រើសរហ័ស')}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESETS.map((p) => (
                      <button
                        key={p.title}
                        type="button"
                        onClick={() => {
                          setTitle(p.title);
                          setType(p.type);
                          setDescription(p.description);
                        }}
                        className="px-2 py-1 text-[11px] rounded-md bg-[#1E293B] hover:bg-[#263247] text-[#F8FAFC] border border-[#263247] transition-colors cursor-pointer"
                      >
                        {p.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <Input
                label={tr('Title *', 'ចំណងជើង *')}
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={tr('e.g. Water Festival (Bon Om Touk)', 'ឧ. បុណ្យអុំទូក')}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label={tr('Type *', 'ប្រភេទ *')}
                  value={type}
                  onChange={(e) => setType(e.target.value as HolidayType)}
                  options={[
                    { value: 'HOLIDAY', label: tr('University Holiday', 'ថ្ងៃឈប់សម្រាក') },
                    { value: 'EXAM_WEEK', label: tr('Exam Week', 'សប្តាហ៍ប្រឡង') },
                    { value: 'BREAK', label: tr('Semester Break', 'វិស្សមកាល') },
                  ]}
                />
                <Select
                  label={tr('Semester (Optional)', 'ឆមាស (ជាជម្រើស)')}
                  value={semesterId}
                  onChange={(e) => setSemesterId(e.target.value)}
                  options={[
                    { value: '', label: tr('All Semesters', 'គ្រប់ឆមាស') },
                    ...semesters.map((s) => ({
                      value: s.id,
                      label: s.name,
                    })),
                  ]}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label={tr('Start Date *', 'ថ្ងៃចាប់ផ្តើម *')}
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setStartDate(nextStart);
                    if (!endDate || endDate < nextStart) {
                      setEndDate(nextStart);
                    }
                  }}
                />
                <Input
                  label={tr('End Date *', 'ថ្ងៃបញ្ចប់ *')}
                  type="date"
                  required
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#94A3B8]">
                  {tr('Description / Note (Optional)', 'កំណត់ចំណាំ (ជាជម្រើស)')}
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={tr('Shown on the monitor and student dashboards.', 'បង្ហាញលើផ្ទាំងគ្រប់គ្រង និងផ្ទាំងនិស្សិត។')}
                  className="w-full px-3 py-2 text-xs bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] placeholder-slate-500 focus:border-[#3B82F6] focus:outline-none"
                />
              </div>

              <div className="pt-3 border-t border-[#263247] flex items-center justify-end gap-2.5">
                <Button variant="secondary" size="sm" onClick={() => setShowModal(false)}>
                  {tr('Cancel', 'បោះបង់')}
                </Button>
                <Button type="submit" variant="primary" size="sm" isLoading={isSaving}>
                  {editingHoliday ? tr('Save Changes', 'រក្សាទុក') : tr('Add to Calendar', 'បន្ថែម')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!holidayToDelete}
        title={tr('Remove Calendar Entry?', 'លុបចេញពីប្រតិទិន?')}
        message={tr(
          `Remove "${holidayToDelete?.title}" (${holidayToDelete?.startDate}${
            holidayToDelete && holidayToDelete.endDate !== holidayToDelete.startDate
              ? ` → ${holidayToDelete.endDate}`
              : ''
          })? Regular timetable prompts will resume on those dates.`,
          `លុប "${holidayToDelete?.title}"? កាលវិភាគបង្រៀនធម្មតានឹងបង្ហាញឡើងវិញក្នុងថ្ងៃទាំងនោះ។`
        )}
        confirmLabel={tr('Remove', 'លុប')}
        cancelLabel={tr('Cancel', 'បោះបង់')}
        variant="danger"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setHolidayToDelete(null)}
      />
    </div>
  );
};
