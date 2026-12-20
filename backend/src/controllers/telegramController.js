import { db } from '../config/db.js';
import {
  getTelegramStatus,
  updateTelegramSettings,
  discoverTelegramChats,
  sendTestAlert,
  sendManualBroadcast,
} from '../services/telegramService.js';

export async function getStatus(req, res) {
  try {
    const status = await getTelegramStatus();
    res.json({ success: true, ...status });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function saveSettings(req, res) {
  try {
    const body = req.body || {};
    const validBooleanFields = [
      'enabled',
      'notifyClassStarted',
      'notifyRoomChange',
      'notifyLecturerLeave',
      'notifyMakeUp',
      'notifyAnnouncements',
      'includeQrImage',
    ];
    const updates = {};
    for (const key of validBooleanFields) {
      if (body[key] !== undefined) {
        if (typeof body[key] !== 'boolean') {
          return res.status(400).json({
            success: false,
            message: `${key} must be a boolean.`,
          });
        }
        updates[key] = body[key];
      }
    }

    const actorName = req.user.nameEnglish || req.user.name || 'Class Monitor';
    const settings = await updateTelegramSettings(updates, actorName);

    db.addAuditLog({
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      action: 'TELEGRAM_SETTINGS_UPDATED',
      actorId: req.user.id,
      reason: `Updated Telegram Group Alert preferences (enabled: ${settings.enabled}).`,
      timestamp: new Date().toISOString(),
    });

    const status = await getTelegramStatus();
    res.json({
      success: true,
      message: 'Telegram alert preferences saved.',
      ...status,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function sendTest(req, res) {
  try {
    const status = await getTelegramStatus();
    if (!status.configured) {
      return res.status(400).json({
        success: false,
        code: status.configurationIssue || 'NOT_CONFIGURED',
        message:
          status.configurationHint ||
          'Telegram Bot is not configured yet. Please add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID to your server environment (.env or Secrets) and restart.',
      });
    }

    const actorName = req.user.nameEnglish || req.user.name || 'Class Monitor';
    const result = await sendTestAlert({ triggeredBy: actorName });

    if (!result.sent) {
      return res.status(502).json({
        success: false,
        message: result.error || result.reason || 'Failed to deliver test alert to Telegram.',
      });
    }

    res.json({
      success: true,
      message: result.migratedToChatId
        ? `Test alert sent! Your group was upgraded to a supergroup — please update TELEGRAM_CHAT_ID to ${result.migratedToChatId}.`
        : 'Test alert sent to your ES3 Telegram group!',
      messageId: result.messageId || null,
      migratedToChatId: result.migratedToChatId || null,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function broadcast(req, res) {
  try {
    const cleanTitle = String(req.body?.title || '').trim();
    const cleanMessage = String(req.body?.message || '').trim();

    if (cleanTitle.length < 3 || cleanTitle.length > 120) {
      return res.status(400).json({
        success: false,
        message: 'Title must be between 3 and 120 characters.',
      });
    }
    if (cleanMessage.length < 5 || cleanMessage.length > 800) {
      return res.status(400).json({
        success: false,
        message: 'Message must be between 5 and 800 characters.',
      });
    }

    const status = await getTelegramStatus();
    if (!status.configured) {
      return res.status(400).json({
        success: false,
        code: status.configurationIssue || 'NOT_CONFIGURED',
        message:
          status.configurationHint ||
          'Telegram Bot is not configured yet. Please set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID on the server.',
      });
    }

    const actorName = req.user.nameEnglish || req.user.name || 'Class Monitor';
    const result = await sendManualBroadcast({
      title: cleanTitle,
      message: cleanMessage,
      authorName: actorName,
    });

    if (!result.sent) {
      return res.status(502).json({
        success: false,
        message: result.error || result.reason || 'Failed to send Telegram alert.',
      });
    }

    db.addAuditLog({
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      action: 'TELEGRAM_BROADCAST_SENT',
      actorId: req.user.id,
      reason: `Sent Telegram group alert: ${cleanTitle}`,
      timestamp: new Date().toISOString(),
    });

    res.json({
      success: true,
      message: 'Alert sent to your ES3 Telegram group!',
      messageId: result.messageId || null,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function discoverChats(req, res) {
  try {
    const result = await discoverTelegramChats();
    if (!result.ok) {
      return res.status(400).json({
        success: false,
        message: result.error || 'Unable to fetch Telegram chats.',
        botUsername: result.botUsername || null,
        chats: [],
      });
    }
    res.json({
      success: true,
      botUsername: result.botUsername || null,
      chats: result.chats,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}
