import React, { useState } from 'react';
import { Send } from 'lucide-react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import { Button, PageHeader } from '../components/common/index.js';
import { TelegramAlertsCard } from '../components/announcements/TelegramAlertsCard.js';

export const MonitorTelegramView: React.FC = () => {
  const { showToast, tr } = useAuth();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanMessage = message.trim();

    if (cleanTitle.length < 3) {
      showToast(
        tr('Title must be at least 3 characters.', 'ចំណងជើងត្រូវមានយ៉ាងតិច ៣ តួអក្សរ។'),
        'error'
      );
      return;
    }
    if (cleanMessage.length < 5) {
      showToast(
        tr('Message must be at least 5 characters.', 'ខ្លឹមសារត្រូវមានយ៉ាងតិច ៥ តួអក្សរ។'),
        'error'
      );
      return;
    }

    try {
      setSending(true);
      const res = await api.sendTelegramBroadcast({
        title: cleanTitle,
        message: cleanMessage,
      });
      if (res.success) {
        showToast(
          tr(
            'Alert sent to your ES3 Telegram group!',
            'បានផ្ញើសារជូនដំណឹងទៅក្រុម Telegram ES3 រួចរាល់!'
          ),
          'success'
        );
        setTitle('');
        setMessage('');
      }
    } catch (err: any) {
      showToast(
        err?.message ||
          tr(
            'Failed to send Telegram alert.',
            'បរាជ័យក្នុងការផ្ញើសារទៅ Telegram។'
          ),
        'error'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={tr('Telegram Group Alerts', 'ការជូនដំណឹងក្រុម Telegram')}
        subtitle={tr(
          'Manage automatic ES3 Telegram notifications, discover group chat IDs, and send quick class alerts.',
          'គ្រប់គ្រងការជូនដំណឹង Telegram ស្វ័យប្រវត្តិ ស្វែងរក Group Chat ID និងផ្ញើសារជូនដំណឹងរហ័ស។'
        )}
      />

      {/* Full expanded Telegram connection, Find Group ID, and event toggle panel */}
      <TelegramAlertsCard alwaysExpanded />

      {/* Quick Manual Broadcast */}
      <form
        onSubmit={handleBroadcast}
        className="bg-[#0D1424] border border-[#263247] rounded-xl p-4 sm:p-5 space-y-4"
      >
        <div className="border-b border-[#263247] pb-3">
          <h3 className="text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
            <Send className="w-4 h-4 text-[#38BDF8]" />
            <span>{tr('Quick Group Message', 'ផ្ញើសាររហ័សទៅក្រុម')}</span>
          </h3>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            {tr(
              'Send a one-time reminder (e.g., "Class starts in 10 minutes") directly to your ES3 Telegram group without posting an announcement.',
              'ផ្ញើសាររំលឹករហ័ស (ឧ. "ថ្នាក់រៀនចាប់ផ្តើមក្នុង ១០ នាទីទៀត") ទៅក្រុម Telegram ES3 ផ្ទាល់។'
            )}
          </p>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[#94A3B8]">
            {tr('Title', 'ចំណងជើង')} *
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, 120))}
            required
            placeholder={tr('e.g., Class Starting Soon', 'ឧ. ថ្នាក់រៀនជិតចាប់ផ្តើម')}
            className="w-full px-3 py-2 text-xs bg-[#07090D] border border-[#263247] rounded-lg text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#3B82F6]"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-medium text-[#94A3B8]">
              {tr('Message', 'ខ្លឹមសារ')} *
            </label>
            <span className="text-[11px] font-mono text-[#94A3B8] tabular-nums">
              {message.trim().length}/800
            </span>
          </div>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value.slice(0, 800))}
            rows={3}
            required
            placeholder={tr(
              'Write a quick alert for your ES3 Telegram group...',
              'សរសេរសារជូនដំណឹងខ្លីសម្រាប់ក្រុម Telegram ES3...'
            )}
            className="w-full px-3 py-2.5 text-xs bg-[#07090D] border border-[#263247] rounded-lg text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#3B82F6] resize-y"
          />
        </div>

        <div className="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            size="sm"
            isLoading={sending}
            leftIcon={<Send className="w-3.5 h-3.5" />}
          >
            {tr('Send to Telegram Group', 'ផ្ញើទៅក្រុម Telegram')}
          </Button>
        </div>
      </form>
    </div>
  );
};
