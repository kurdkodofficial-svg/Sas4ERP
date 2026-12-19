import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabaseClient';
import type {
  KelegramAttachment,
  KelegramBotButton,
  KelegramChat,
  KelegramChatType,
  KelegramFolder,
  KelegramMessage,
  KelegramScheduledMessage,
  KelegramSticker,
  KelegramVoiceNote,
} from '../components/kelegram/types';

export type KelegramRealtimeStatus = 'local' | 'connecting' | 'live' | 'reconnecting' | 'error';

export interface KelegramPresenceUser {
  uid: string;
  name: string;
  role?: string;
  onlineAt: string;
}

export interface KelegramDirectiveBroadcast {
  channelKey: string;
  senderUid: string;
  senderName: string;
  text: string;
  priority: 'NORMAL' | 'URGENT' | 'HOLDING_DIRECTIVE';
  sentAt: string;
}

export interface KelegramChannelCreatedBroadcast {
  channelKey: string;
  name: string;
  type: KelegramChatType;
  createdByUid: string;
  createdByName: string;
}

export interface KelegramSnapshot {
  chats: KelegramChat[];
  messagesMap: Record<string, KelegramMessage[]>;
  scheduledMessages: KelegramScheduledMessage[];
}

function sanitizeKey(raw: string, prefix: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 100);
  return cleaned.length > 0 ? cleaned : `${prefix}_${Date.now()}`;
}

function scopeId(holdingId: string, clientKey: string, prefix: string): string {
  const cleanHolding = sanitizeKey(holdingId, 'hld');
  const cleanKey = sanitizeKey(clientKey, prefix);
  return `${cleanHolding}__${cleanKey}`.slice(0, 180);
}

function folderForType(type: KelegramChatType): KelegramFolder {
  switch (type) {
    case 'channel':
      return 'channels';
    case 'group':
      return 'groups';
    case 'direct':
      return 'direct';
    case 'bot':
      return 'bots';
    case 'saved':
      return 'saved';
    default:
      return 'all';
  }
}

function mapChannelRow(row: Record<string, unknown>): KelegramChat {
  const rawType = String(row.type || 'group');
  const type: KelegramChatType =
    rawType === 'direct' ||
    rawType === 'group' ||
    rawType === 'channel' ||
    rawType === 'bot' ||
    rawType === 'saved'
      ? rawType
      : 'group';

  return {
    id: String(row.channel_key || row.id || ''),
    type,
    name: String(row.name || 'Channel'),
    nameKu: row.name_ku ? String(row.name_ku) : undefined,
    nameAr: row.name_ar ? String(row.name_ar) : undefined,
    avatar: String(row.avatar || (type === 'channel' ? '📢' : '👥')),
    avatarBg: row.avatar_bg ? String(row.avatar_bg) : undefined,
    onlineStatus: row.online_status ? String(row.online_status) : undefined,
    isOnline: type === 'direct' || type === 'bot',
    isVerified: Boolean(row.is_verified),
    isPinned: Boolean(row.is_pinned),
    unreadCount: 0,
    lastMessageText: String(row.last_message_text || ''),
    lastMessageTime: String(row.last_message_time || ''),
    folder: folderForType(type),
    pinnedMessage: row.pinned_message ? String(row.pinned_message) : undefined,
    bio: row.bio ? String(row.bio) : undefined,
    phone: row.phone ? String(row.phone) : undefined,
    username: row.username ? String(row.username) : undefined,
    companyName: row.company_name ? String(row.company_name) : undefined,
    subscribersCount:
      typeof row.subscribers_count === 'number' ? row.subscribers_count : undefined,
    membersCount: typeof row.members_count === 'number' ? row.members_count : undefined,
  };
}

function mapMessageRow(row: Record<string, unknown>, currentUserUid: string): KelegramMessage {
  const senderUid = String(row.sender_uid || '');
  const rawStatus = String(row.status || 'sent');
  const status: 'sent' | 'delivered' | 'read' =
    rawStatus === 'delivered' || rawStatus === 'read' ? rawStatus : 'sent';
  const rawPriority = String(row.priority || 'NORMAL');
  const priority: 'NORMAL' | 'URGENT' | 'HOLDING_DIRECTIVE' =
    rawPriority === 'URGENT' || rawPriority === 'HOLDING_DIRECTIVE' ? rawPriority : 'NORMAL';

  const replyToRaw = row.reply_to_json as KelegramMessage['replyTo'] | null | undefined;
  const reactionsRaw =
    row.reactions_json && typeof row.reactions_json === 'object'
      ? (row.reactions_json as Record<string, number>)
      : undefined;

  return {
    id: String(row.client_msg_id || row.id || ''),
    chatId: String(row.channel_key || ''),
    senderId: senderUid || 'unknown',
    senderName: String(row.sender_name || 'Member'),
    senderAvatar: row.sender_avatar ? String(row.sender_avatar) : undefined,
    senderRole: row.sender_role ? String(row.sender_role) : undefined,
    text: row.text != null ? String(row.text) : undefined,
    timestamp: String(
      row.timestamp_label ||
        new Date(String(row.created_at || Date.now())).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })
    ),
    status,
    isOutgoing: Boolean(currentUserUid) && senderUid === currentUserUid,
    replyTo: replyToRaw || undefined,
    reactions: reactionsRaw && Object.keys(reactionsRaw).length > 0 ? reactionsRaw : undefined,
    voiceNote: (row.voice_note_json as KelegramVoiceNote | null) || undefined,
    attachment: (row.attachment_json as KelegramAttachment | null) || undefined,
    sticker: (row.sticker_json as KelegramSticker | null) || undefined,
    isDirective: Boolean(row.is_directive),
    priority,
    viewsCount: typeof row.views_count === 'number' ? row.views_count : undefined,
    isPinned: Boolean(row.is_pinned),
    botButtons: (row.bot_buttons_json as KelegramBotButton[][] | null) || undefined,
  };
}

function mapScheduledRow(row: Record<string, unknown>): KelegramScheduledMessage {
  const rawPriority = String(row.priority || 'NORMAL');
  const priority: 'NORMAL' | 'URGENT' | 'HOLDING_DIRECTIVE' =
    rawPriority === 'URGENT' || rawPriority === 'HOLDING_DIRECTIVE' ? rawPriority : 'NORMAL';

  return {
    id: String(row.client_sched_id || row.id || ''),
    chatId: String(row.channel_key || ''),
    senderId: String(row.sender_uid || 'unknown'),
    senderName: String(row.sender_name || 'Member'),
    senderAvatar: row.sender_avatar ? String(row.sender_avatar) : undefined,
    senderRole: row.sender_role ? String(row.sender_role) : undefined,
    text: String(row.text || ''),
    scheduledFor: Number(row.scheduled_for_ms) || Date.now(),
    createdAt: row.created_at ? new Date(String(row.created_at)).getTime() : Date.now(),
    isDirective: Boolean(row.is_directive),
    priority,
    replyTo: (row.reply_to_json as KelegramScheduledMessage['replyTo'] | null) || undefined,
  };
}

function toChannelRowPayload(
  holdingId: string,
  chat: KelegramChat,
  actorUid?: string | null
): Record<string, unknown> {
  const now = new Date().toISOString();
  return {
    id: scopeId(holdingId, chat.id, 'ch'),
    holding_id: holdingId,
    channel_key: chat.id,
    type: chat.type,
    name: chat.name,
    name_ku: chat.nameKu || null,
    name_ar: chat.nameAr || null,
    avatar: chat.avatar || '💬',
    avatar_bg: chat.avatarBg || null,
    online_status: chat.onlineStatus || null,
    bio: chat.bio || null,
    username: chat.username || null,
    phone: chat.phone || null,
    company_name: chat.companyName || null,
    pinned_message: chat.pinnedMessage || null,
    last_message_text: chat.lastMessageText || '',
    last_message_time: chat.lastMessageTime || '',
    is_verified: Boolean(chat.isVerified),
    is_pinned: Boolean(chat.isPinned),
    subscribers_count: Math.max(1, Number(chat.subscribersCount) || 1),
    members_count: Math.max(1, Number(chat.membersCount) || 1),
    created_by_uid: actorUid || null,
    updated_at: now,
  };
}

function toMessageRowPayload(
  holdingId: string,
  msg: KelegramMessage,
  senderUid?: string | null
): Record<string, unknown> {
  const now = new Date().toISOString();
  return {
    id: scopeId(holdingId, msg.id, 'msg'),
    holding_id: holdingId,
    channel_key: msg.chatId,
    client_msg_id: msg.id,
    sender_uid: senderUid ?? msg.senderId ?? null,
    sender_name: msg.senderName || 'Member',
    sender_avatar: msg.senderAvatar || null,
    sender_role: msg.senderRole || null,
    text: msg.text ?? null,
    timestamp_label: msg.timestamp || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    status: msg.status || 'sent',
    is_directive: Boolean(msg.isDirective),
    priority: msg.priority || 'NORMAL',
    is_pinned: Boolean(msg.isPinned),
    views_count: Math.max(1, Number(msg.viewsCount) || 1),
    reply_to_json: msg.replyTo ?? null,
    reactions_json: msg.reactions ?? {},
    attachment_json: msg.attachment ?? null,
    voice_note_json: msg.voiceNote ?? null,
    sticker_json: msg.sticker ?? null,
    bot_buttons_json: msg.botButtons ?? null,
    updated_at: now,
  };
}

export async function loadKelegramSnapshot(
  holdingId: string,
  currentUserUid: string
): Promise<KelegramSnapshot> {
  if (!supabase) throw new Error('Supabase client is not configured');

  const [channelsRes, messagesRes, scheduledRes] = await Promise.all([
    supabase
      .from('kelegram_channels')
      .select('*')
      .eq('holding_id', holdingId)
      .order('is_pinned', { ascending: false })
      .order('updated_at', { ascending: false }),
    supabase
      .from('kelegram_messages')
      .select('*')
      .eq('holding_id', holdingId)
      .order('created_at', { ascending: true })
      .limit(1500),
    supabase
      .from('kelegram_scheduled_messages')
      .select('*')
      .eq('holding_id', holdingId)
      .order('scheduled_for_ms', { ascending: true }),
  ]);

  if (channelsRes.error) throw new Error(channelsRes.error.message);
  if (messagesRes.error) throw new Error(messagesRes.error.message);
  if (scheduledRes.error) throw new Error(scheduledRes.error.message);

  const chats = (channelsRes.data || []).map((row) => mapChannelRow(row as Record<string, unknown>));

  const messagesMap: Record<string, KelegramMessage[]> = {};
  for (const row of messagesRes.data || []) {
    const mapped = mapMessageRow(row as Record<string, unknown>, currentUserUid);
    if (!mapped.chatId) continue;
    if (!messagesMap[mapped.chatId]) messagesMap[mapped.chatId] = [];
    if (!messagesMap[mapped.chatId].some((m) => m.id === mapped.id)) {
      messagesMap[mapped.chatId].push(mapped);
    }
  }

  const scheduledMessages = (scheduledRes.data || []).map((row) =>
    mapScheduledRow(row as Record<string, unknown>)
  );

  return { chats, messagesMap, scheduledMessages };
}

export async function seedDefaultKelegramChannelsIfEmpty(
  holdingId: string,
  actorUid: string,
  defaultChats: KelegramChat[],
  defaultMessagesMap: Record<string, KelegramMessage[]>
): Promise<boolean> {
  if (!supabase) return false;

  const { count, error } = await supabase
    .from('kelegram_channels')
    .select('id', { count: 'exact', head: true })
    .eq('holding_id', holdingId);

  if (error) throw new Error(error.message);
  if ((count || 0) > 0) return false;

  const channelRows = defaultChats.map((chat) => toChannelRowPayload(holdingId, chat, actorUid));
  if (channelRows.length > 0) {
    const { error: chErr } = await supabase
      .from('kelegram_channels')
      .upsert(channelRows, { onConflict: 'id' });
    if (chErr) throw new Error(chErr.message);
  }

  const messageRows: Record<string, unknown>[] = [];
  let seqMs = Date.now() - 1000 * 60 * 60;
  for (const chat of defaultChats) {
    const msgs = defaultMessagesMap[chat.id] || [];
    for (const msg of msgs) {
      seqMs += 1000;
      messageRows.push({
        ...toMessageRowPayload(holdingId, msg, msg.isOutgoing ? actorUid : msg.senderId),
        created_at: new Date(seqMs).toISOString(),
      });
    }
  }

  if (messageRows.length > 0) {
    const { error: msgErr } = await supabase
      .from('kelegram_messages')
      .upsert(messageRows, { onConflict: 'id' });
    if (msgErr) throw new Error(msgErr.message);
  }

  return true;
}

export async function upsertKelegramChannel(
  holdingId: string,
  chat: KelegramChat,
  actorUid?: string | null
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('kelegram_channels')
    .upsert(toChannelRowPayload(holdingId, chat, actorUid), { onConflict: 'id' });
  if (error) throw new Error(error.message);
}

export async function updateKelegramChannelMeta(
  holdingId: string,
  channelKey: string,
  patch: {
    lastMessageText?: string;
    lastMessageTime?: string;
    pinnedMessage?: string | null;
  }
): Promise<void> {
  if (!supabase) return;
  const updateData: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.lastMessageText !== undefined) updateData.last_message_text = patch.lastMessageText;
  if (patch.lastMessageTime !== undefined) updateData.last_message_time = patch.lastMessageTime;
  if (patch.pinnedMessage !== undefined) updateData.pinned_message = patch.pinnedMessage;

  const { error } = await supabase
    .from('kelegram_channels')
    .update(updateData)
    .eq('holding_id', holdingId)
    .eq('channel_key', channelKey);
  if (error) throw new Error(error.message);
}

export async function upsertKelegramMessage(
  holdingId: string,
  message: KelegramMessage,
  senderUid?: string | null
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('kelegram_messages')
    .upsert(toMessageRowPayload(holdingId, message, senderUid), { onConflict: 'id' });
  if (error) throw new Error(error.message);
}

export async function updateKelegramMessageReactions(
  holdingId: string,
  clientMsgId: string,
  reactions: Record<string, number>
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('kelegram_messages')
    .update({
      reactions_json: reactions,
      updated_at: new Date().toISOString(),
    })
    .eq('holding_id', holdingId)
    .eq('client_msg_id', clientMsgId);
  if (error) throw new Error(error.message);
}

export async function deleteKelegramMessage(holdingId: string, clientMsgId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('kelegram_messages')
    .delete()
    .eq('holding_id', holdingId)
    .eq('client_msg_id', clientMsgId);
  if (error) throw new Error(error.message);
}

export async function upsertKelegramScheduledMessage(
  holdingId: string,
  item: KelegramScheduledMessage,
  senderUid?: string | null
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('kelegram_scheduled_messages').upsert(
    {
      id: scopeId(holdingId, item.id, 'sched'),
      holding_id: holdingId,
      channel_key: item.chatId,
      client_sched_id: item.id,
      sender_uid: senderUid || item.senderId || null,
      sender_name: item.senderName,
      sender_avatar: item.senderAvatar || null,
      sender_role: item.senderRole || null,
      text: item.text,
      scheduled_for_ms: item.scheduledFor,
      is_directive: Boolean(item.isDirective),
      priority: item.priority || 'NORMAL',
      reply_to_json: item.replyTo ?? null,
    },
    { onConflict: 'id' }
  );
  if (error) throw new Error(error.message);
}

export async function deleteKelegramScheduledMessage(
  holdingId: string,
  clientSchedId: string
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('kelegram_scheduled_messages')
    .delete()
    .eq('holding_id', holdingId)
    .eq('client_sched_id', clientSchedId);
  if (error) throw new Error(error.message);
}

export interface KelegramRealtimeHandlers {
  holdingId: string;
  currentUser: {
    uid: string;
    name: string;
    role?: string;
  };
  onChannelUpsert: (chat: KelegramChat) => void;
  onChannelDelete: (channelKey: string) => void;
  onMessageUpsert: (msg: KelegramMessage, eventType: 'INSERT' | 'UPDATE') => void;
  onMessageDelete: (channelKey: string | null, clientMsgId: string) => void;
  onScheduledUpsert: (item: KelegramScheduledMessage) => void;
  onScheduledDelete: (clientSchedId: string) => void;
  onDirectiveBroadcast: (payload: KelegramDirectiveBroadcast) => void;
  onChannelCreatedBroadcast: (payload: KelegramChannelCreatedBroadcast) => void;
  onPresenceSync: (users: KelegramPresenceUser[]) => void;
  onStatusChange: (status: KelegramRealtimeStatus) => void;
}

export interface KelegramRealtimeHandle {
  broadcastDirective: (payload: KelegramDirectiveBroadcast) => Promise<void>;
  broadcastChannelCreated: (payload: KelegramChannelCreatedBroadcast) => Promise<void>;
  unsubscribe: () => void;
}

export function subscribeKelegramRealtime(
  handlers: KelegramRealtimeHandlers
): KelegramRealtimeHandle {
  if (!supabase) {
    handlers.onStatusChange('local');
    return {
      broadcastDirective: async () => {},
      broadcastChannelCreated: async () => {},
      unsubscribe: () => {},
    };
  }

  const client = supabase;
  const { holdingId, currentUser } = handlers;
  const filter = `holding_id=eq.${holdingId}`;
  const roomName = `kelegram:${holdingId}`;

  handlers.onStatusChange('connecting');

  let channel: RealtimeChannel = client.channel(roomName, {
    config: {
      presence: { key: currentUser.uid },
      broadcast: { self: false, ack: false },
    },
  });

  channel = channel
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'kelegram_channels', filter },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          const oldRow = (payload.old || {}) as Record<string, unknown>;
          const key = String(oldRow.channel_key || '');
          if (key) handlers.onChannelDelete(key);
          return;
        }
        const row = (payload.new || {}) as Record<string, unknown>;
        if (!row.channel_key) return;
        handlers.onChannelUpsert(mapChannelRow(row));
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'kelegram_messages', filter },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          const oldRow = (payload.old || {}) as Record<string, unknown>;
          const clientMsgId = String(oldRow.client_msg_id || '');
          const channelKey = oldRow.channel_key ? String(oldRow.channel_key) : null;
          if (clientMsgId) handlers.onMessageDelete(channelKey, clientMsgId);
          return;
        }
        const row = (payload.new || {}) as Record<string, unknown>;
        if (!row.client_msg_id || !row.channel_key) return;
        const msg = mapMessageRow(row, currentUser.uid);
        handlers.onMessageUpsert(msg, payload.eventType === 'UPDATE' ? 'UPDATE' : 'INSERT');
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'kelegram_scheduled_messages', filter },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          const oldRow = (payload.old || {}) as Record<string, unknown>;
          const id = String(oldRow.client_sched_id || '');
          if (id) handlers.onScheduledDelete(id);
          return;
        }
        const row = (payload.new || {}) as Record<string, unknown>;
        if (!row.client_sched_id) return;
        handlers.onScheduledUpsert(mapScheduledRow(row));
      }
    )
    .on('broadcast', { event: 'directive_alert' }, ({ payload }) => {
      if (payload && typeof payload === 'object') {
        handlers.onDirectiveBroadcast(payload as KelegramDirectiveBroadcast);
      }
    })
    .on('broadcast', { event: 'channel_created' }, ({ payload }) => {
      if (payload && typeof payload === 'object') {
        handlers.onChannelCreatedBroadcast(payload as KelegramChannelCreatedBroadcast);
      }
    })
    .on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState() as Record<string, KelegramPresenceUser[]>;
      const uniqueMap = new Map<string, KelegramPresenceUser>();
      for (const entries of Object.values(state)) {
        for (const entry of entries || []) {
          if (entry && entry.uid) uniqueMap.set(entry.uid, entry);
        }
      }
      handlers.onPresenceSync(Array.from(uniqueMap.values()));
    });

  channel.subscribe(async (status) => {
    if (status === 'SUBSCRIBED') {
      handlers.onStatusChange('live');
      try {
        await channel.track({
          uid: currentUser.uid,
          name: currentUser.name,
          role: currentUser.role,
          onlineAt: new Date().toISOString(),
        });
      } catch {
        // Presence tracking failure shouldn't break message sync
      }
    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      handlers.onStatusChange('error');
    } else if (status === 'CLOSED') {
      handlers.onStatusChange('reconnecting');
    }
  });

  return {
    broadcastDirective: async (payload) => {
      try {
        await channel.send({
          type: 'broadcast',
          event: 'directive_alert',
          payload,
        });
      } catch {
        // Best-effort fast ping; DB postgres_changes already guarantees delivery
      }
    },
    broadcastChannelCreated: async (payload) => {
      try {
        await channel.send({
          type: 'broadcast',
          event: 'channel_created',
          payload,
        });
      } catch {
        // Best-effort fast ping; DB postgres_changes already guarantees delivery
      }
    },
    unsubscribe: () => {
      try {
        client.removeChannel(channel);
      } catch {
        // Safe cleanup
      }
    },
  };
}
