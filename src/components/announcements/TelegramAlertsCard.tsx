import React, { useEffect, useState } from 'react';
import {
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Bell,
  Search,
  Copy,
  Check,
} from 'lucide-react';
import { api } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.js';
import { Button } from '../common/index.js';

interface TelegramSettings {
  enabled: boolean;
  notifyClassStarted: boolean;
  notifyRoomChange: boolean;
  notifyLecturerLeave: boolean;
  notifyMakeUp: boolean;
  notifyAnnouncements: boolean;
  includeQrImage: boolean;
  updatedAt: string | null;
  updatedByName: string | null;
}

interface DiscoveredChat {
  id: string;
  type: string;
  title: string;
  username: string | null;
}

const DEFAULT_SETTINGS: TelegramSettings = {
  enabled: true,
  notifyClassStarted: true,
  notifyRoomChange: true,
  notifyLecturerLeave: true,
  notifyMakeUp: true,
  notifyAnnouncements: true,
  includeQrImage: true,
  updatedAt: null,
  updatedByName: null,
};

export interface TelegramAlertsCardProps {
  alwaysExpanded?: boolean;
}

export const TelegramAlertsCard: React.FC<TelegramAlertsCardProps> = ({ alwaysExpanded = false }) => {
  const { showToast, tr } = useAuth();
  const [expanded, setExpanded] = useState(alwaysExpanded);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [botTokenConfigured, setBotTokenConfigured] = useState(false);
  const [configurationIssue, setConfigurationIssue] = useState<string | null>(null);
  const [configurationHint, setConfigurationHint] = useState<string | null>(null);
  const [maskedChatId, setMaskedChatId] = useState<string | null>(null);
  const [settings, setSettings] = useState<TelegramSettings>(DEFAULT_SETTINGS);

  const [discovering, setDiscovering] = useState(false);
  const [discoveredChats, setDiscoveredChats] = useState<DiscoveredChat[] | null>(null);
  const [botUsername, setBotUsername] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadStatus = async () => {
    try {
      setLoading(true);
      const res = await api.getTelegramStatus();
      if (res.success) {
        setConfigured(Boolean(res.configured));
        setBotTokenConfigured(Boolean(res.botTokenConfigured));
        setConfigurationIssue(res.configurationIssue || null);
        setConfigurationHint(res.configurationHint || null);
        setMaskedChatId(res.maskedChatId || null);
        if (res.settings) setSettings(res.settings);
      }
    } catch {
      // Quietly handle if user session changed
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleToggle = async (
    key: keyof Pick<
      TelegramSettings,
      | 'enabled'
      | 'notifyClassStarted'
      | 'notifyRoomChange'
      | 'notifyLecturerLeave'
      | 'notifyMakeUp'
      | 'notifyAnnouncements'
      | 'includeQrImage'
    >
  ) => {
    if (savingKey) return;
    const nextValue = !settings[key];
    setSettings((prev) => ({ ...prev, [key]: nextValue }));
    try {
      setSavingKey(key);
      const res = await api.updateTelegramSettings({ [key]: nextValue });
      if (res.success && res.settings) {
        setSettings(res.settings);
        showToast(
          tr('Telegram alert preference updated.', 'បានរក្សាទុកការកំណត់ Telegram។'),
          'success'
        );
      }
    } catch (err: any) {
      setSettings((prev) => ({ ...prev, [key]: !nextValue }));
      showToast(
        err?.message || tr('Failed to update Telegram setting.', 'បរាជ័យក្នុងការរក្សាទុក។'),
        'error'
      );
    } finally {
      setSavingKey(null);
    }
  };

  const handleTest = async () => {
    if (testing) return;
    try {
      setTesting(true);
      const res = await api.sendTelegramTest();
      if (res.success) {
        showToast(
          tr(
            'Test alert sent to your ES3 Telegram group!',
            'បានផ្ញើសារសាកល្បងទៅក្រុម Telegram ES3 រួចរាល់!'
          ),
          'success'
        );
      }
    } catch (err: any) {
      showToast(
        err?.message ||
          tr(
            'Could not send test alert. Check TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID in .env.',
            'មិនអាចផ្ញើសារសាកល្បងបានទេ។ សូមពិនិត្យ TELEGRAM_BOT_TOKEN និង TELEGRAM_CHAT_ID ក្នុង .env។'
          ),
        'error'
      );
    } finally {
      setTesting(false);
    }
  };

  const handleDiscoverChats = async () => {
    if (discovering) return;
    try {
      setDiscovering(true);
      const res = await api.discoverTelegramChats();
      if (res.success) {
        if (res.botUsername) setBotUsername(res.botUsername);
        setDiscoveredChats(res.chats || []);
        setExpanded(true);
        if (!res.chats || res.chats.length === 0) {
          const botTag = res.botUsername || '@your_bot';
          showToast(
            tr(
              `No recent chats found yet. Add ${botTag} to your ES3 group, send /start${botTag} there, then click Find Group ID again.`,
              `រកមិនឃើញក្រុមថ្មីៗទេ។ សូមបន្ថែម ${botTag} ទៅក្នុងក្រុម ES3 រួចផ្ញើ /start${botTag} ហើយចុច រក Group ID ម្តងទៀត។`
            ),
            'info'
          );
        }
      }
    } catch (err: any) {
      showToast(
        err?.message || tr('Could not look up Telegram groups.', 'មិនអាចស្វែងរកក្រុម Telegram បានទេ។'),
        'error'
      );
    } finally {
      setDiscovering(false);
    }
  };

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      showToast(tr('Group Chat ID copied!', 'បានចម្លង Group Chat ID!'), 'success');
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      showToast(tr('Copy failed. Please select and copy the ID manually.', 'បរាជ័យក្នុងការចម្លង។'), 'error');
    }
  };

  const toggleItems: Array<{
    key: keyof Pick<
      TelegramSettings,
      | 'notifyClassStarted'
      | 'notifyRoomChange'
      | 'notifyLecturerLeave'
      | 'notifyMakeUp'
      | 'notifyAnnouncements'
      | 'includeQrImage'
    >;
    label: string;
  }> = [
    { key: 'notifyClassStarted', label: tr('Class Started / Restored', 'ថ្នាក់ចាប់ផ្តើម / បើកឡើងវិញ') },
    { key: 'includeQrImage', label: tr('Include QR Code Image', 'ភ្ជាប់រូប QR Code') },
    { key: 'notifyRoomChange', label: tr('Room Change', 'ប្តូរបន្ទប់រៀន') },
    { key: 'notifyLecturerLeave', label: tr('Lecturer Leave (No Class)', 'សាស្ត្រាចារ្យសុំច្បាប់') },
    { key: 'notifyMakeUp', label: tr('Make-Up Class Scheduled', 'ថ្នាក់រៀនជំនួស') },
    { key: 'notifyAnnouncements', label: tr('New Announcements', 'សេចក្តីជូនដំណឹងថ្មី') },
  ];

  const isChatIdMisconfigured =
    configurationIssue === 'CHAT_ID_IS_BOT_ID' || configurationIssue === 'INVALID_CHAT_ID';

  return (
    <div className="bg-[#0D1424] border border-[#263247] rounded-xl overflow-hidden">
      <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#229ED9]/15 border border-[#229ED9]/30 flex items-center justify-center shrink-0">
            <Send className="w-4 h-4 text-[#38BDF8]" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-[#F8FAFC]">
                {tr('Telegram Group Alerts', 'ការជូនដំណឹងក្រុម Telegram')}
              </h3>
              {!loading &&
                (configured ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30">
                    <CheckCircle2 className="w-3 h-3" />
                    {tr('CONNECTED', 'បានភ្ជាប់')}
                    {maskedChatId ? ` (${maskedChatId})` : ''}
                  </span>
                ) : isChatIdMisconfigured ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                    <AlertCircle className="w-3 h-3" />
                    {tr('CHECK CHAT ID', 'ពិនិត្យ CHAT ID')}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
                    <AlertCircle className="w-3 h-3" />
                    {tr('SETUP NEEDED', 'ត្រូវការដំឡើង')}
                  </span>
                ))}
            </div>
            <p
              className={`text-xs mt-0.5 ${
                isChatIdMisconfigured ? 'text-rose-300' : 'text-[#94A3B8]'
              }`}
            >
              {configured
                ? tr(
                    'Auto-posts Class Started (with QR image & caption), Room Change, Lecturer Leave, Make-Up, and Notice alerts to your ES3 Telegram group.',
                    'ផ្ញើដំណឹងថ្នាក់ចាប់ផ្តើម (ភ្ជាប់រូប QR Code និងអក្សរខាងក្រោម) ប្តូរបន្ទប់ សាស្ត្រាចារ្យសុំច្បាប់ ថ្នាក់ជំនួស និងសេចក្តីជូនដំណឹងទៅក្រុម Telegram ES3 ដោយស្វ័យប្រវត្តិ។'
                  )
                : configurationHint ||
                  tr(
                    'Add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID to your server .env / Secrets and restart to enable automatic ES3 group alerts.',
                    'បន្ថែម TELEGRAM_BOT_TOKEN និង TELEGRAM_CHAT_ID ទៅក្នុងឯកសារ .env / Secrets របស់ម៉ាស៊ីនបម្រើ រួចចាប់ផ្តើមឡើងវិញដើម្បីបើកការជូនដំណឹង។'
                  )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-center">
          {botTokenConfigured && !configured && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleDiscoverChats}
              isLoading={discovering}
              leftIcon={<Search className="w-3.5 h-3.5" />}
            >
              {tr('Find Group ID', 'រក Group ID')}
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleTest}
            isLoading={testing}
            disabled={!configured || loading}
            leftIcon={<Bell className="w-3.5 h-3.5" />}
          >
            {tr('Send Test', 'ផ្ញើសាកល្បង')}
          </Button>
          {!alwaysExpanded && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setExpanded((v) => !v)}
              rightIcon={expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            >
              {tr('Settings', 'ការកំណត់')}
            </Button>
          )}
        </div>
      </div>

      {(alwaysExpanded || expanded) && (
        <div className="px-4 pb-4 pt-3 border-t border-[#263247] bg-[#07090D]/50 space-y-3">
          {botTokenConfigured && (
            <div className="p-3 rounded-lg bg-[#0D1424] border border-[#263247] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#F8FAFC]">
                    {tr('Discover ES3 Group Chat ID', 'ស្វែងរក Group Chat ID របស់ក្រុម ES3')}
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">
                    {botUsername
                      ? tr(
                          `Add ${botUsername} to your ES3 group, send /start${botUsername} there (works even with Privacy Mode ON), then click Find Group ID.`,
                          `បន្ថែម ${botUsername} ទៅក្រុម ES3 រួចផ្ញើ /start${botUsername} ក្នុងក្រុម ហើយចុច រក Group ID។`
                        )
                      : tr(
                          'Add your bot to the ES3 group, send /start@YourBot there, then click Find Group ID.',
                          'បន្ថែម Bot ទៅក្រុម ES3 ផ្ញើ /start@YourBot ក្នុងក្រុម រួចចុច រក Group ID។'
                        )}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDiscoverChats}
                  isLoading={discovering}
                  leftIcon={<Search className="w-3.5 h-3.5" />}
                >
                  {tr('Find Group ID', 'រក Group ID')}
                </Button>
              </div>
              {discoveredChats !== null && (
                <div className="space-y-1.5 pt-1">
                  {discoveredChats.length === 0 ? (
                    <p className="text-[11px] text-[#F59E0B]">
                      {tr(
                        'No recent group updates found yet. Send a message in the ES3 group and try again.',
                        'មិនទាន់មានសារថ្មីៗពីក្រុមទេ។ សូមផ្ញើសារក្នុងក្រុម ES3 រួចសាកល្បងម្តងទៀត។'
                      )}
                    </p>
                  ) : (
                    discoveredChats.map((chat) => (
                      <div
                        key={chat.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#07090D] border border-[#263247] text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[#F8FAFC] truncate block">{chat.title}</span>
                          <span className="text-[10px] font-mono text-[#94A3B8]">
                            {chat.type} · {chat.id}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyId(chat.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-[#1E293B] hover:bg-[#263247] text-[#F8FAFC] cursor-pointer shrink-0"
                        >
                          {copiedId === chat.id ? (
                            <>
                              <Check className="w-3 h-3 text-[#00C896]" />
                              {tr('Copied', 'បានចម្លង')}
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              {tr('Copy ID', 'ចម្លង ID')}
                            </>
                          )}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#F8FAFC]">
                {tr('Enable Automatic Telegram Alerts', 'បើកការជូនដំណឹង Telegram ដោយស្វ័យប្រវត្តិ')}
              </p>
              <p className="text-[11px] text-[#94A3B8]">
                {tr(
                  'Master switch for all automatic class notifications.',
                  'កុងតាក់មេសម្រាប់គ្រប់ការជូនដំណឹងស្វ័យប្រវត្តិ។'
                )}
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer select-none">
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={() => handleToggle('enabled')}
                disabled={savingKey === 'enabled'}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-[#1E293B] border border-[#334155] rounded-full peer peer-checked:bg-[#00C896] peer-checked:border-[#00C896] after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2 border-t border-[#263247]/70">
            {toggleItems.map((item) => (
              <label
                key={item.key}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer select-none transition-colors ${
                  settings.enabled
                    ? 'bg-[#0D1424] border-[#263247] text-[#F8FAFC] hover:border-[#3B82F6]/40'
                    : 'bg-[#0D1424]/40 border-[#263247]/50 text-[#64748B] opacity-60 cursor-not-allowed'
                }`}
              >
                <span className="truncate">{item.label}</span>
                {savingKey === item.key ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#38BDF8] shrink-0" />
                ) : (
                  <input
                    type="checkbox"
                    checked={settings[item.key]}
                    onChange={() => handleToggle(item.key)}
                    disabled={!settings.enabled || savingKey !== null}
                    className="rounded border-[#263247] bg-[#07090D] text-[#3B82F6] focus:ring-0 shrink-0"
                  />
                )}
              </label>
            ))}
          </div>
          <p className="text-[11px] text-[#64748B]">
            {tr(
              'Tip: When "Include QR Code Image" is on, Class Started and Class Restored alerts send the live QR code image with the class details underneath. Turn it off for text-only alerts.',
              'ចំណាំ៖ ពេលបើក "ភ្ជាប់រូប QR Code" សារថ្នាក់ចាប់ផ្តើម និងបើកឡើងវិញនឹងផ្ញើរូប QR Code ជាមួយព័ត៌មានថ្នាក់នៅខាងក្រោម។ បិទវាប្រសិនបើចង់ផ្ញើតែអក្សរ។'
            )}
          </p>
        </div>
      )}
    </div>
  );
};
