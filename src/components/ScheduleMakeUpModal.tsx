import React, { useState, useEffect } from 'react';
import { api, SessionItem } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import { getLocalDateStr } from '../utils/schedule.js';
import { CalendarPlus, X, Clock, MapPin, Megaphone, Link2 } from 'lucide-react';
import { Button } from './common/index.js';

interface ScheduleMakeUpModalProps {
  session: SessionItem | null;
  allSessions?: SessionItem[];
  linkedSessions?: Array<{
    id: string;
    lectureNumber?: string;
    startTime: string;
    endTime: string;
    status: string;
  }>;
  onClose: () => void;
  onScheduled: (createdSession: SessionItem, message?: string) => void;
}

function getNextDayStr(baseDateStr?: string): string {
  const base = baseDateStr && /^\d{4}-\d{2}-\d{2}$/.test(baseDateStr)
    ? new Date(`${baseDateStr}T12:00:00`)
    : new Date();
  base.setDate(base.getDate() + 1);
  return getLocalDateStr(base);
}

export const ScheduleMakeUpModal: React.FC<ScheduleMakeUpModalProps> = ({
  session,
  allSessions = [],
  linkedSessions = [],
  onClose,
  onScheduled,
}) => {
  const { showToast, tr } = useAuth();
  const [sessionDate, setSessionDate] = useState<string>('');
  const [startTime, setStartTime] = useState<string>('17:30');
  const [endTime, setEndTime] = useState<string>('19:00');
  const [room, setRoom] = useState<string>('');
  const [topic, setTopic] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [createBothPeriods, setCreateBothPeriods] = useState<boolean>(true);
  const [autoSyncLinkedSessions, setAutoSyncLinkedSessions] = useState<boolean>(true);
  const [postAnnouncement, setPostAnnouncement] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Detect linked cancelled partner (e.g., P1 & P2 cancelled together)
  const linkedCancelledPartners = session
    ? (session.linkedSessionIds || [])
        .map((id) => {
          const fromAll = allSessions.find((s) => s.id === id);
          if (fromAll) return fromAll;
          const fromEmbedded =
            session.linkedSessions?.find((ls) => ls.id === id) ||
            linkedSessions.find((ls) => ls.id === id);
          return fromEmbedded
            ? ({
                ...session,
                id: fromEmbedded.id,
                lectureNumber: fromEmbedded.lectureNumber,
                startTime: fromEmbedded.startTime,
                endTime: fromEmbedded.endTime,
                status: fromEmbedded.status as SessionItem['status'],
              } as SessionItem)
            : null;
        })
        .filter((p): p is SessionItem => Boolean(p && p.status === 'CANCELLED'))
    : [];

  const hasLinkedCancelledPartner = linkedCancelledPartners.length > 0;

  useEffect(() => {
    if (!session) return;

    const todayStr = getLocalDateStr();
    const defaultBase = session.sessionDate >= todayStr ? session.sessionDate : todayStr;
    setSessionDate(getNextDayStr(defaultBase));

    const allPair = [session, ...linkedCancelledPartners].sort((a, b) =>
      String(a.startTime || '').localeCompare(String(b.startTime || ''))
    );
    setStartTime(allPair[0]?.startTime || session.startTime || '17:30');
    setEndTime(allPair[allPair.length - 1]?.endTime || session.endTime || '19:00');
    setRoom(session.room || '');

    const cleanTopic = String(session.topic || '')
      .replace(/\s*\((P1|P2)\)\s*/gi, ' ')
      .replace(/\s*\(Make-Up\)\s*/gi, ' ')
      .replace(/\s*[—-]\s*Cancelled$/i, '')
      .replace(/\s*[—-]\s*No Class$/i, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    setTopic(cleanTopic ? `${cleanTopic} (Make-Up)` : `${session.subjectName || session.subjectCode} (Make-Up)`);
    setNote('');
    setCreateBothPeriods(hasLinkedCancelledPartner);
    setAutoSyncLinkedSessions(true);
    setPostAnnouncement(true);
  }, [session?.id]);

  if (!session) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!sessionDate) {
      showToast(tr('Please pick a replacement date.', 'សូមជ្រើសរើសកាលបរិច្ឆេទបង្រៀនសង។'), 'error');
      return;
    }
    if (!startTime || !endTime || startTime >= endTime) {
      showToast(
        tr('Start time must be before end time.', 'ម៉ោងចាប់ផ្តើមត្រូវតែមុនម៉ោងបញ្ចប់។'),
        'error'
      );
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await api.scheduleMakeUpSession(session.id, {
        sessionDate,
        startTime,
        endTime,
        room: room.trim() || session.room || 'TBA',
        topic: topic.trim() || undefined,
        createBothPeriods: hasLinkedCancelledPartner ? createBothPeriods : false,
        autoSyncLinkedSessions: hasLinkedCancelledPartner && createBothPeriods ? autoSyncLinkedSessions : false,
        postAnnouncement,
        note: note.trim() || undefined,
      });

      if (res.success && res.session) {
        showToast(
          res.message ||
            tr(
              `Make-up class scheduled for ${sessionDate}.`,
              `បានកំណត់ម៉ោងបង្រៀនសងសម្រាប់ថ្ងៃទី ${sessionDate} រួចរាល់។`
            ),
          'success'
        );
        onScheduled(res.session, res.message);
        onClose();
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr('Failed to schedule make-up class.', 'បរាជ័យក្នុងការកំណត់ម៉ោងបង្រៀនសង។'),
        'error'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#07090D]/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-[#0D1424] rounded-2xl shadow-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto border border-[#263247]">
        <div className="px-5 py-4 bg-[#07090D] text-[#F8FAFC] flex items-center justify-between border-b border-[#263247]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#3B82F6]/15 border border-[#3B82F6]/30 flex items-center justify-center shrink-0">
              <CalendarPlus className="w-4 h-4 text-[#3B82F6]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#F8FAFC] truncate">
                {tr('Schedule Make-Up Class', 'កំណត់ម៉ោងបង្រៀនសង')}
              </h3>
              <p className="text-[11px] text-[#94A3B8] truncate font-mono">
                {session.subjectCode} · {tr('Missed', 'ខកខាន')}: {session.sessionDate}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#94A3B8] hover:text-[#F8FAFC] p-1 rounded-lg hover:bg-[#1E293B] cursor-pointer"
            aria-label={tr('Close modal', 'បិទ')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="p-3 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/25 text-[11px] text-[#FDE68A] flex items-start gap-2">
            <Link2 className="w-3.5 h-3.5 text-[#F59E0B] shrink-0 mt-0.5" />
            <span>
              {tr(
                `This replacement session will link directly to the cancelled ${session.subjectCode} lecture on ${session.sessionDate}. The cancelled session stays excluded from attendance stats.`,
                `វគ្គបង្រៀនសងនេះនឹងភ្ជាប់ផ្ទាល់ទៅម៉ោង ${session.subjectCode} ដែលបានផ្អាកនៅថ្ងៃទី ${session.sessionDate}។ វគ្គដែលផ្អាកនៅតែមិនរាប់បញ្ចូលក្នុងអត្រាវត្តមានទេ។`
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                {tr('Replacement Date', 'កាលបរិច្ឆេទបង្រៀនសង')}
              </label>
              <input
                type="date"
                required
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] font-mono focus:border-[#3B82F6] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#94A3B8] mb-1 flex items-center gap-1">
                <MapPin className="w-3 h-3" />
                {tr('Room', 'បន្ទប់')}
              </label>
              <input
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="TBA"
                className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] focus:border-[#3B82F6] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#94A3B8] mb-1 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {tr('Start Time', 'ម៉ោងចាប់ផ្តើម')}
              </label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] font-mono focus:border-[#3B82F6] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#94A3B8] mb-1 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {tr('End Time', 'ម៉ោងបញ្ចប់')}
              </label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] font-mono focus:border-[#3B82F6] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
              {tr('Session Topic', 'ប្រធានបទមេរៀន')}
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] focus:border-[#3B82F6] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
              {tr('Note for Students (Optional)', 'កំណត់ចំណាំសម្រាប់និស្សិត (ស្រេចចិត្ត)')}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={tr('e.g. Bring laptops for lab work', 'ឧ. សូមយកកុំព្យូទ័រមកអនុវត្ត')}
              className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] focus:border-[#3B82F6] focus:outline-none"
            />
          </div>

          {hasLinkedCancelledPartner && (
            <div className="space-y-2">
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#1E293B]/60 border border-[#263247] cursor-pointer">
                <input
                  type="checkbox"
                  checked={createBothPeriods}
                  onChange={(e) => setCreateBothPeriods(e.target.checked)}
                  className="mt-0.5 rounded border-[#263247] bg-[#07090D] text-[#3B82F6] focus:ring-0"
                />
                <div className="text-xs">
                  <span className="font-semibold text-[#F8FAFC] block">
                    {tr('Schedule both linked P1 & P2 periods', 'បង្កើតម៉ោងសងទាំង P1 និង P2')}
                  </span>
                  <span className="text-[11px] text-[#94A3B8]">
                    {tr(
                      'Links both cancelled periods to matching make-up sessions.',
                      'ភ្ជាប់វគ្គដែលផ្អាកទាំងពីរទៅនឹងម៉ោងបង្រៀនសង។'
                    )}
                  </span>
                </div>
              </label>

              {createBothPeriods && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#1E293B]/60 border border-[#263247] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSyncLinkedSessions}
                    onChange={(e) => setAutoSyncLinkedSessions(e.target.checked)}
                    className="mt-0.5 rounded border-[#263247] bg-[#07090D] text-[#00C896] focus:ring-0"
                  />
                  <div className="text-xs">
                    <span className="font-semibold text-[#F8FAFC] block">
                      {tr('1 QR scan marks both P1 & P2 Present', 'ស្កេន QR ១ ដងកត់ទាំង P1 និង P2')}
                    </span>
                    <span className="text-[11px] text-[#94A3B8]">
                      {tr(
                        'You can still override P2 individually during class.',
                        'អ្នកនៅតែអាចកែស្ថានភាព P2 ដាច់ដោយឡែកបាន។'
                      )}
                    </span>
                  </div>
                </label>
              )}
            </div>
          )}

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#1E293B]/60 border border-[#263247] cursor-pointer">
            <input
              type="checkbox"
              checked={postAnnouncement}
              onChange={(e) => setPostAnnouncement(e.target.checked)}
              className="mt-0.5 rounded border-[#263247] bg-[#07090D] text-[#3B82F6] focus:ring-0"
            />
            <div className="text-xs">
              <span className="font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                <Megaphone className="w-3.5 h-3.5 text-[#3B82F6]" />
                {tr('Notify students automatically', 'ជូនដំណឹងដល់និស្សិតដោយស្វ័យប្រវត្តិ')}
              </span>
              <span className="text-[11px] text-[#94A3B8] block mt-0.5">
                {tr(
                  'Posts the replacement date, time, and room to the class notice board.',
                  'បង្ហោះកាលបរិច្ឆេទ ម៉ោង និងបន្ទប់ថ្មីទៅលើផ្ទាំងសេចក្តីជូនដំណឹង។'
                )}
              </span>
            </div>
          </label>

          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[#263247]">
            <Button variant="secondary" size="sm" onClick={onClose}>
              {tr('Cancel', 'បោះបង់')}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
              leftIcon={<CalendarPlus className="w-4 h-4" />}
            >
              {tr('Schedule Make-Up', 'កំណត់ម៉ោងសង')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
