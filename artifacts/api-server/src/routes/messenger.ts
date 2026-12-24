import { Router, type IRouter, type Request, type Response, type RequestHandler } from 'express';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { RequestMessengerUploadUrlBody, RequestMessengerUploadUrlResponse } from '@workspace/api-zod';
import { isAdminPhone, requireDemoSession } from '../lib/demo-session';
import { supabaseAdmin } from '../lib/supabase-admin';
import { ObjectNotFoundError, ObjectStorageService } from '../lib/objectStorage';

type ProfileRow = {
  id: string;
  public_id: number | string;
  username: string | null;
  display_name: string;
  bio: string | null;
  avatar_url: string | null;
  last_seen: string | null;
};

type GiftRow = {
  id: string;
  title: string;
  price: number;
  kind: 'regular' | 'collectible';
  asset_url: string;
  asset_type: 'image' | 'animated' | 'lottie';
  created_at: string;
  updated_at: string;
};

type CollectibleUsername = {
  id: string;
  username: string;
  price: number;
  purchasedAt: string;
};

type CollectibleCard = CollectibleUsername & {
  ownerId: string;
  ownerName: string;
  ownerUsername: string | null;
  ownerAvatarUrl: string | null;
};

type PrivacyVisibility = 'everyone' | 'nobody';

type PrivacyPreferences = {
  phoneNumber: PrivacyVisibility;
  lastSeen: PrivacyVisibility;
  profilePhotos: PrivacyVisibility;
  messageForwarding: PrivacyVisibility;
  calls: PrivacyVisibility;
  voiceMessages: PrivacyVisibility;
  messages: PrivacyVisibility;
  birthday: PrivacyVisibility;
  gifts: PrivacyVisibility;
  about: PrivacyVisibility;
};

const router: IRouter = Router();
const profileFields = 'id, public_id, username, display_name, bio, avatar_url, last_seen';
const giftFields = 'id, title, price, kind, asset_url, asset_type, created_at, updated_at';
const privacyFields = 'phone_number, last_seen, profile_photos, message_forwarding, calls, voice_messages, messages, birthday, gifts, about';
const privacyDefaults: PrivacyPreferences = {
  phoneNumber: 'nobody',
  lastSeen: 'everyone',
  profilePhotos: 'everyone',
  messageForwarding: 'nobody',
  calls: 'nobody',
  voiceMessages: 'everyone',
  messages: 'everyone',
  birthday: 'everyone',
  gifts: 'everyone',
  about: 'everyone',
};
const privacyColumnByKey: Record<keyof PrivacyPreferences, string> = {
  phoneNumber: 'phone_number',
  lastSeen: 'last_seen',
  profilePhotos: 'profile_photos',
  messageForwarding: 'message_forwarding',
  calls: 'calls',
  voiceMessages: 'voice_messages',
  messages: 'messages',
  birthday: 'birthday',
  gifts: 'gifts',
  about: 'about',
};
const privacyVisibilityValues = new Set<PrivacyVisibility>(['everyone', 'nobody']);
const imageMessagePrefix = 'MONOGRAM_IMAGE_V1:';
const imageGalleryMessagePrefix = 'MONOGRAM_IMAGES_V2:';
const giftMessagePrefix = 'MONOGRAM_GIFT_V1:';
const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const messageReactionEmoji = new Set([
  '🙂', '😄', '🤔', '👏', '🥰', '🎉', '🙌', '😎', '😁', '😊', '😍', '😘', '🤗', '🤩',
  '😇', '🥳', '😌', '😋', '😜', '🤪', '🤓', '🧐', '😏', '😴', '😮', '😅', '😂', '🤣',
  '🥲', '😭', '😤', '😡', '🤯', '😱', '😨', '😰', '😥', '😓', '🤤', '😷', '🤒', '🤕',
  '🤢', '🤮', '🤧', '😵', '🥴', '🤠', '🥺', '🤫', '🤭', '🫢', '🫣', '🤥', '😶', '😐',
  '😑', '🙄', '😬', '🤐', '🫡', '🤨', '😈', '👻', '💀', '🤖', '💩', '👽', '🎃', '😺',
  '😸', '😹', '😻', '😼', '😽', '🙀', '😿', '😾', '❤️', '🧡', '💛', '💚', '💙', '💜',
  '🖤', '🤍', '🤎', '💔', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟', '💯', '🔥',
  '✨', '⭐', '🌟', '⚡', '☀️', '🌈', '☕', '🍕', '🍓', '🍰', '🎂', '🍉', '⚽', '🏆',
  '🎁', '🎈', '🎵', '🎶', '🚀', '🌍', '🌸', '🌹', '🌻', '🌺', '🍀', '🌿', '🐱', '🐶',
  '🐼', '🦊', '🐸', '🦄', '🐻', '🐵', '🙈', '🙉', '🙊', '👍', '👎', '👋', '🤝', '🙏',
  '💪', '✌️', '🤞', '🤟', '🤘', '👌', '🫶', '👐', '🙌', '🫰', '🫵', '👏', '🖐️', '✋',
]);
const maxImageBytes = 10 * 1024 * 1024;
const messageImagesBucket = 'monogram-message-images';
const supabaseImagePathPrefix = '/supabase/uploads/';
const objectStorageService = new ObjectStorageService();

function apiError(message: string, status = 400) {
  return Object.assign(new Error(message), { status });
}

function checkError(error: { message?: string; code?: string } | null) {
  if (error) throw apiError(error.message || 'Не удалось выполнить запрос.');
}

function escapeLikePattern(value: string) {
  return value.replace(/[\\%_]/g, '\\$&');
}

function toGift(row: GiftRow) {
  return {
    id: row.id,
    title: row.title,
    price: Number(row.price),
    kind: row.kind,
    assetUrl: row.asset_url,
    assetType: row.asset_type,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toProfile(
  row: ProfileRow,
  collectibleUsernames: CollectibleUsername[] = [],
  phone: string | null = null,
  privacy?: PrivacyPreferences,
  gifts: ReturnType<typeof toGift>[] = [],
) {
  return {
    id: row.id,
    publicId: String(row.public_id),
    username: row.username,
    displayName: row.display_name,
    bio: privacy?.about === 'nobody' ? '' : row.bio ?? '',
    avatarUrl: privacy?.profilePhotos === 'nobody' ? null : row.avatar_url,
    lastSeen: privacy?.lastSeen === 'nobody' ? null : row.last_seen,
    lastSeenVisibility: privacy?.lastSeen ?? 'everyone',
    phone: privacy?.phoneNumber === 'nobody' ? null : phone,
    collectibleUsernames,
    gifts,
  };
}

async function getProfileGifts(ownerId: string, visibleOnly = true) {
  let query = supabaseAdmin
    .from('gift_inventory')
    .select(`id, acquired_at, visible_in_profile, gift:gifts(${giftFields})`)
    .eq('owner_id', ownerId)
    .order('acquired_at', { ascending: false });
  if (visibleOnly) query = query.eq('visible_in_profile', true);
  const { data, error } = await query;
  checkError(error);
  return (data ?? []).flatMap(row => {
    const gift = row.gift as unknown as GiftRow | null;
    if (!gift) return [];
    return [{
      ...toGift(gift),
      inventoryId: row.id,
      acquiredAt: row.acquired_at,
      visibleInProfile: row.visible_in_profile,
    }];
  });
}

function toPrivacyPreferences(row?: Record<string, unknown> | null): PrivacyPreferences {
  const value = (key: keyof PrivacyPreferences, column: string) => {
    const candidate = row?.[column];
    if (candidate === 'contacts') return 'nobody';
    return typeof candidate === 'string' && privacyVisibilityValues.has(candidate as PrivacyVisibility)
      ? candidate as PrivacyVisibility
      : privacyDefaults[key];
  };
  return {
    phoneNumber: value('phoneNumber', 'phone_number'),
    lastSeen: value('lastSeen', 'last_seen'),
    profilePhotos: value('profilePhotos', 'profile_photos'),
    messageForwarding: value('messageForwarding', 'message_forwarding'),
    calls: value('calls', 'calls'),
    voiceMessages: value('voiceMessages', 'voice_messages'),
    messages: value('messages', 'messages'),
    birthday: value('birthday', 'birthday'),
    gifts: value('gifts', 'gifts'),
    about: value('about', 'about'),
  };
}

async function getPrivacyByUserIds(ids: string[]) {
  const uniqueIds = [...new Set(ids)];
  if (!uniqueIds.length) return new Map<string, PrivacyPreferences>();
  const { data, error } = await supabaseAdmin
    .from('user_privacy_preferences')
    .select(`user_id, ${privacyFields}`)
    .in('user_id', uniqueIds);
  checkError(error);
  return new Map((data ?? []).map(row => [
    row.user_id,
    toPrivacyPreferences(row as Record<string, unknown>),
  ]));
}

async function getPhoneByUserIds(ids: string[]) {
  const uniqueIds = [...new Set(ids)];
  if (!uniqueIds.length) return new Map<string, string>();
  const { data, error } = await supabaseAdmin
    .from('demo_users')
    .select('user_id, phone')
    .in('user_id', uniqueIds);
  checkError(error);
  return new Map((data ?? []).map(row => [row.user_id, row.phone]));
}

async function getCollectibleUsernames(ownerId: string): Promise<CollectibleUsername[]> {
  const { data, error } = await supabaseAdmin
    .from('collectible_usernames')
    .select('id, username, price, purchased_at')
    .eq('owner_id', ownerId)
    .order('purchased_at', { ascending: true });
  checkError(error);
  return (data ?? []).map(row => ({
    id: row.id,
    username: row.username,
    price: Number(row.price),
    purchasedAt: row.purchased_at,
  }));
}

function decodeMessageContent(value: string) {
  if (!value.startsWith(imageMessagePrefix) && !value.startsWith(imageGalleryMessagePrefix)) {
    return { content: value, imagePaths: [] as string[] };
  }

  try {
    const galleryPayload = value.startsWith(imageGalleryMessagePrefix);
    const payload = JSON.parse(value.slice((galleryPayload ? imageGalleryMessagePrefix : imageMessagePrefix).length)) as {
      path?: unknown;
      paths?: unknown;
      caption?: unknown;
    };
    if (typeof payload.caption === 'string') {
      if (galleryPayload && Array.isArray(payload.paths) && payload.paths.every(path => typeof path === 'string')) {
        return { content: payload.caption, imagePaths: payload.paths as string[] };
      }
      if (typeof payload.path === 'string') return { content: payload.caption, imagePaths: [payload.path] };
    }
  } catch {
    // Keep legacy or malformed content visible as ordinary text.
  }
  return { content: value, imagePaths: [] as string[] };
}

function decodeGiftContent(value: string) {
  if (!value.startsWith(giftMessagePrefix)) return null;
  try {
    const payload = JSON.parse(value.slice(giftMessagePrefix.length)) as {
      giftId?: unknown;
      inventoryId?: unknown;
    };
    if (typeof payload.giftId === 'string' && typeof payload.inventoryId === 'string') {
      return { giftId: payload.giftId, inventoryId: payload.inventoryId };
    }
  } catch {
    return null;
  }
  return null;
}

function decodeForwardedFrom(value: unknown) {
  if (typeof value !== 'string') return null;
  try {
    const parsed = JSON.parse(value) as { name?: unknown; authorId?: unknown };
    if (typeof parsed.name === 'string') {
      return {
        name: parsed.name,
        authorId: typeof parsed.authorId === 'string' ? parsed.authorId : null,
      };
    }
  } catch {
    // Legacy forwarded messages store only the display name.
  }
  return { name: value, authorId: null };
}

function imageUrlFor(messageId: string, imageIndex: number) {
  return `/api/messenger/messages/${encodeURIComponent(messageId)}/image?index=${imageIndex}`;
}

async function getSupabaseMessageImage(path: string) {
  const { data, error } = await supabaseAdmin.storage.from(messageImagesBucket).download(path);
  if (error) {
    const statusCode = 'statusCode' in error ? Number(error.statusCode) : 0;
    if (statusCode === 404) throw apiError('Фото не найдено.', 404);
    throw error;
  }

  if (!data) throw apiError('Фото не найдено.', 404);
  return data;
}

function validateSupabaseMessageImage(image: Blob, status: number) {
  if (!allowedImageTypes.has(image.type.toLowerCase()) || image.size > maxImageBytes) {
    throw apiError('Фото должно быть JPG, PNG или WebP размером до 10 МБ.', status);
  }
}

async function validateMessageImagePath(imagePath: string, ownerId: string, status: number) {
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const supabaseOwnerPrefix = `${supabaseImagePathPrefix}${ownerId}/`;
  const supabaseObjectId = imagePath.startsWith(supabaseOwnerPrefix)
    ? imagePath.slice(supabaseOwnerPrefix.length)
    : '';
  const legacyOwnerPrefix = `/objects/uploads/${ownerId}/`;
  const legacyObjectId = imagePath.startsWith(legacyOwnerPrefix)
    ? imagePath.slice(legacyOwnerPrefix.length)
    : '';

  if (uuidPattern.test(supabaseObjectId)) {
    const image = await getSupabaseMessageImage(`${ownerId}/${supabaseObjectId}`);
    validateSupabaseMessageImage(image, status);
    return;
  }
  if (uuidPattern.test(legacyObjectId)) {
    let imageFile;
    try {
      imageFile = await objectStorageService.getObjectEntityFile(imagePath);
    } catch (error) {
      if (error instanceof ObjectNotFoundError) throw apiError('Фото не найдено.', status);
      throw error;
    }
    const [metadata] = await imageFile.getMetadata();
    const imageType = typeof metadata.contentType === 'string' ? metadata.contentType : '';
    if (!allowedImageTypes.has(imageType) || Number(metadata.size) > maxImageBytes) {
      throw apiError('Фото должно быть JPG, PNG или WebP размером до 10 МБ.', status);
    }
    return;
  }
  throw apiError('Фото не найдено.', status);
}

function handleRoute(fn: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    void fn(req, res).catch(next);
  };
}

function userId(req: Request) {
  if (!req.demoIdentity) throw apiError('Сессия завершена. Войдите снова.', 401);
  return req.demoIdentity.id;
}

async function isMember(conversationId: string, id: string) {
  const { data, error } = await supabaseAdmin
    .from('dm_members')
    .select('user_id')
    .eq('conversation_id', conversationId)
    .eq('user_id', id)
    .maybeSingle();
  checkError(error);
  return Boolean(data);
}

async function isChannelMember(channelId: string, id: string) {
  const { data, error } = await supabaseAdmin
    .from('channel_members')
    .select('user_id')
    .eq('channel_id', channelId)
    .eq('user_id', id)
    .maybeSingle();
  checkError(error);
  return Boolean(data);
}

router.use(requireDemoSession);

router.post('/uploads/request-url', handleRoute(async (req, res) => {
  const parsed = RequestMessengerUploadUrlBody.safeParse(req.body);
  if (!parsed.success) throw apiError('Выберите фото JPG, PNG или WebP размером до 10 МБ.');
  const ownerId = userId(req);
  const storagePath = `${ownerId}/${randomUUID()}`;
  const { data, error } = await supabaseAdmin.storage
    .from(messageImagesBucket)
    .createSignedUploadUrl(storagePath);
  checkError(error);
  if (!data?.signedUrl) throw new Error('Не удалось создать ссылку для загрузки фото.');
  const uploadURL = data.signedUrl;
  const objectPath = `${supabaseImagePathPrefix}${storagePath}`;
  res.json(RequestMessengerUploadUrlResponse.parse({ uploadURL, objectPath }));
}));

router.get('/profile', handleRoute(async (req, res) => {
  const id = userId(req);
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select(profileFields)
    .eq('id', id)
    .single();
  checkError(error);
  const collectibles = await getCollectibleUsernames(id);
  const gifts = await getProfileGifts(id, true);
  res.json(toProfile(data as ProfileRow, collectibles, req.demoIdentity?.phone ?? null, undefined, gifts));
}));

router.get('/profiles/:id', handleRoute(async (req, res) => {
  const targetId = String(req.params.id || '');
  const currentId = userId(req);
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select(profileFields)
    .eq('id', targetId)
    .maybeSingle();
  checkError(error);
  if (!data) throw apiError('Профиль не найден.', 404);
  const collectibles = await getCollectibleUsernames(targetId);
  const privacyByUser = await getPrivacyByUserIds([targetId]);
  const privacy = privacyByUser.get(targetId);
  if (targetId === currentId) {
    const gifts = await getProfileGifts(targetId, true);
    res.json(toProfile(data as ProfileRow, collectibles, req.demoIdentity?.phone ?? null, undefined, gifts));
    return;
  }
  const phoneByUser = await getPhoneByUserIds([targetId]);
  const gifts = privacy?.gifts === 'nobody'
    ? []
    : await getProfileGifts(targetId, true);
  res.json(toProfile(
    data as ProfileRow,
    collectibles,
    phoneByUser.get(targetId) ?? null,
    privacy,
    gifts,
  ));
}));

router.get('/privacy', handleRoute(async (req, res) => {
  const id = userId(req);
  const { data, error } = await supabaseAdmin
    .from('user_privacy_preferences')
    .select(privacyFields)
    .eq('user_id', id)
    .maybeSingle();
  checkError(error);
  res.json(toPrivacyPreferences(data as Record<string, unknown> | null));
}));

router.patch('/privacy/:key', handleRoute(async (req, res) => {
  const id = userId(req);
  const key = req.params.key as keyof PrivacyPreferences;
  const column = privacyColumnByKey[key];
  const value = req.body?.value;
  if (!column || typeof value !== 'string' || !privacyVisibilityValues.has(value as PrivacyVisibility)) {
    throw apiError('Выберите корректный уровень конфиденциальности.');
  }
  const { data, error } = await supabaseAdmin
    .from('user_privacy_preferences')
    .upsert({
      user_id: id,
      [column]: value,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' })
    .select(privacyFields)
    .single();
  checkError(error);
  res.json(toPrivacyPreferences(data as Record<string, unknown>));
}));

router.post('/profile/avatar', handleRoute(async (req, res) => {
  const id = userId(req);
  const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
  const match = /^data:(image\/jpeg|image\/png|image\/webp);base64,(.+)$/s.exec(dataUrl);
  if (!match) throw apiError('Выберите изображение JPG, PNG или WebP.');
  const encoded = match[2];
  if (encoded.length > 4 * 1024 * 1024) throw apiError('Изображение слишком большое.');
  const bytes = Buffer.from(encoded, 'base64');
  if (!bytes.length) throw apiError('Не удалось прочитать изображение.');

  const storagePath = `${id}/${randomUUID()}.jpg`;
  const { error: uploadError } = await supabaseAdmin.storage.from('avatars').upload(storagePath, bytes, {
    contentType: 'image/jpeg',
    cacheControl: '3600',
    upsert: false,
  });
  checkError(uploadError);

  const { data: publicUrl } = supabaseAdmin.storage.from('avatars').getPublicUrl(storagePath);
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .update({ avatar_url: publicUrl.publicUrl, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select(profileFields)
    .single();
  checkError(error);
  res.json(toProfile(
    data as ProfileRow,
    await getCollectibleUsernames(id),
    req.demoIdentity?.phone ?? null,
    undefined,
    await getProfileGifts(id, true),
  ));
}));

router.patch('/profile', handleRoute(async (req, res) => {
  const id = userId(req);
  const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
  const usernameInput = typeof req.body?.username === 'string'
    ? req.body.username.trim().toLowerCase().replace(/^@/, '')
    : '';
  const username = usernameInput || null;
  const bio = typeof req.body?.bio === 'string' ? req.body.bio.trim().slice(0, 280) : '';
  const avatarUrl = typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl.trim() || null : null;
  if (displayName.length < 2 || displayName.length > 80) throw apiError('Имя должно содержать от 2 до 80 символов.');
  if (username && !/^[a-z][a-z0-9_]{4,31}$/.test(username)) throw apiError('Имя пользователя: латинская буква в начале и от 5 до 32 символов.');
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .update({ display_name: displayName, username, bio, avatar_url: avatarUrl, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select(profileFields)
    .single();
  if (error?.code === '23505') throw apiError('Это имя пользователя уже занято.', 409);
  checkError(error);
  res.json(toProfile(
    data as ProfileRow,
    await getCollectibleUsernames(id),
    req.demoIdentity?.phone ?? null,
    undefined,
    await getProfileGifts(id, true),
  ));
}));

router.get('/search', handleRoute(async (req, res) => {
  const id = userId(req);
  const query = String(req.query.term || '')
    .normalize('NFKC')
    .trim()
    .replace(/^@+/, '')
    .replace(/\s+/g, ' ')
    .slice(0, 80)
    .toLocaleLowerCase('ru');
  if (query.length < 2 && !/^\d+$/.test(query)) {
    res.json([]);
    return;
  }
  const usernameQuery = query.replace(/[^a-z0-9_]/g, '');
  const searches = [];
  if (/^\d+$/.test(query)) {
    searches.push(
      supabaseAdmin.from('profiles')
        .select(profileFields)
        .neq('id', id)
        .eq('public_id', query)
        .limit(100),
    );
  }
  if (usernameQuery.length >= 2) {
    searches.push(
      supabaseAdmin.from('profiles')
        .select(profileFields)
        .neq('id', id)
        .ilike('username', `%${escapeLikePattern(usernameQuery)}%`)
        .limit(100),
    );
  }
  searches.push(
    supabaseAdmin.from('profiles')
      .select(profileFields)
      .neq('id', id)
      .ilike('display_name', `%${escapeLikePattern(query)}%`)
      .limit(100),
  );

  const responses = await Promise.all(searches);
  const matches = new Map<string, ProfileRow>();
  for (const response of responses) {
    checkError(response.error);
    for (const row of response.data ?? []) matches.set(row.id, row as ProfileRow);
  }
  const score = (row: ProfileRow) => {
    const username = row.username?.toLocaleLowerCase('ru') || '';
    const displayName = row.display_name.toLocaleLowerCase('ru');
    if (String(row.public_id) === query) return 0;
    if (username === query) return 0;
    if (displayName === query) return 1;
    if (username.startsWith(query)) return 2;
    if (displayName.startsWith(query)) return 3;
    if (username.includes(query)) return 4;
    return 5;
  };
  const orderedMatches = [...matches.values()].sort((left, right) => (
    score(left) - score(right)
    || left.display_name.localeCompare(right.display_name, 'ru')
    || (left.username || '').localeCompare(right.username || '', 'ru')
  ));
  const visibleMatches = orderedMatches.slice(0, 100);
  const visibleIds = visibleMatches.map(row => row.id);
  const [privacyByUser, phoneByUser] = await Promise.all([
    getPrivacyByUserIds(visibleIds),
    getPhoneByUserIds(visibleIds),
  ]);
  res.json(visibleMatches.map(row => toProfile(
    row,
    [],
    phoneByUser.get(row.id) ?? null,
    privacyByUser.get(row.id),
  )));
}));

router.get('/collectible-usernames/:username', handleRoute(async (req, res) => {
  const username = String(req.params.username || '').toLowerCase().replace(/^@/, '').trim();
  if (!/^[a-z][a-z0-9_]{2,31}$/.test(username)) throw apiError('Некорректное имя коллекционного юзернейма.');

  const { data, error } = await supabaseAdmin
    .from('collectible_usernames')
    .select('id, username, price, purchased_at, owner_id, owner:profiles!collectible_usernames_owner_id_fkey(id, public_id, username, display_name, avatar_url)')
    .eq('username', username)
    .maybeSingle();
  checkError(error);
  if (!data) throw apiError('Коллекционный юзернейм не найден.', 404);

  const owner = data.owner as unknown as {
    id: string;
    public_id: number | string;
    username: string | null;
    display_name: string;
    avatar_url: string | null;
  } | null;
  if (!owner) throw apiError('Владелец юзернейма не найден.', 404);

  res.json({
    id: data.id,
    username: data.username,
    price: Number(data.price),
    purchasedAt: data.purchased_at,
    ownerId: owner.id,
    ownerName: owner.display_name,
    ownerUsername: owner.username,
    ownerAvatarUrl: owner.avatar_url,
  } satisfies CollectibleCard);
}));

router.get('/admin/collectible-usernames', handleRoute(async (req, res) => {
  const phone = req.demoIdentity?.phone;
  if (!phone || !isAdminPhone(phone)) throw apiError('Доступно только администратору.', 403);

  const { data, error } = await supabaseAdmin
    .from('collectible_usernames')
    .select('id, username, price, purchased_at, owner_id, owner:profiles!collectible_usernames_owner_id_fkey(id, public_id, username, display_name, avatar_url)')
    .order('purchased_at', { ascending: false });
  checkError(error);

  res.json((data ?? []).map(row => {
    const owner = row.owner as unknown as {
      public_id: number | string;
      username: string | null;
      display_name: string;
    } | null;
    return {
      id: row.id,
      username: row.username,
      price: Number(row.price),
      purchasedAt: row.purchased_at,
      ownerId: row.owner_id,
      ownerPublicId: owner ? String(owner.public_id) : '',
      ownerName: owner?.display_name || 'Пользователь',
      ownerUsername: owner?.username || null,
    };
  }));
}));

router.post('/admin/collectible-usernames', handleRoute(async (req, res) => {
  const phone = req.demoIdentity?.phone;
  if (!phone || !isAdminPhone(phone)) throw apiError('Доступно только администратору.', 403);

  const username = typeof req.body?.username === 'string'
    ? req.body.username.trim().toLowerCase().replace(/^@/, '')
    : '';
  const user = typeof req.body?.user === 'string' ? req.body.user.trim().replace(/^@/, '').toLowerCase() : '';
  const price = Number(req.body?.price);
  const purchasedAt = typeof req.body?.purchasedAt === 'string' ? req.body.purchasedAt : '';

  if (!/^[a-z][a-z0-9_]{2,31}$/.test(username)) throw apiError('Введите корректный коллекционный юзернейм.');
  if (!user) throw apiError('Введите пользователя.');
  if (!Number.isFinite(price) || price < 0) throw apiError('Введите корректную цену.');
  if (!purchasedAt || Number.isNaN(Date.parse(purchasedAt))) throw apiError('Введите корректную дату приобретения.');

  let ownerQuery = supabaseAdmin.from('profiles').select('id').limit(1);
  if (/^\d+$/.test(user)) ownerQuery = ownerQuery.eq('public_id', Number(user));
  else ownerQuery = ownerQuery.eq('username', user);
  const ownerResult = await ownerQuery.maybeSingle();
  checkError(ownerResult.error);
  if (!ownerResult.data) throw apiError('Пользователь не найден.', 404);

  const { data, error } = await supabaseAdmin
    .from('collectible_usernames')
    .insert({
      owner_id: ownerResult.data.id,
      username,
      price,
      purchased_at: new Date(purchasedAt).toISOString(),
    })
    .select('id')
    .single();
  if (error?.code === '23505') throw apiError('Этот коллекционный юзернейм уже выдан.', 409);
  checkError(error);
  if (!data) throw apiError('Не удалось создать коллекционный юзернейм.');
  res.status(201).json({ id: data.id });
}));

router.delete('/admin/collectible-usernames/:id', handleRoute(async (req, res) => {
  const phone = req.demoIdentity?.phone;
  if (!phone || !isAdminPhone(phone)) throw apiError('Доступно только администратору.', 403);

  const { error } = await supabaseAdmin
    .from('collectible_usernames')
    .delete()
    .eq('id', req.params.id);
  checkError(error);
  res.status(204).send();
}));

router.post('/admin/stars', handleRoute(async (req, res) => {
  const phone = req.demoIdentity?.phone;
  if (!phone || !isAdminPhone(phone)) throw apiError('Доступно только администратору.', 403);

  const publicId = typeof req.body?.publicId === 'string' || typeof req.body?.publicId === 'number'
    ? String(req.body.publicId).trim()
    : '';
  const amount = Number(req.body?.amount);
  if (!/^[1-9]\d{0,17}$/.test(publicId)) throw apiError('Введите корректный ID пользователя.');
  if (!Number.isInteger(amount) || amount < 1 || amount > 1000000) {
    throw apiError('Количество звёзд должно быть от 1 до 1000000.');
  }

  const { data, error } = await supabaseAdmin.rpc('grant_admin_stars', {
    p_public_id: publicId,
    p_amount: amount,
  });
  checkError(error);
  res.json({ balance: data });
}));

router.get('/wallet', handleRoute(async (req, res) => {
  const id = userId(req);
  const [walletResult, transactionsResult] = await Promise.all([
    supabaseAdmin.from('star_wallets').select('balance').eq('user_id', id).single(),
    supabaseAdmin.from('star_transactions')
      .select('id, amount, reason, created_at')
      .eq('user_id', id)
      .order('created_at', { ascending: false })
      .limit(30),
  ]);
  checkError(walletResult.error);
  checkError(transactionsResult.error);
  if (!walletResult.data) throw apiError('Кошелёк не найден.', 404);
  res.json({
    balance: walletResult.data.balance,
    transactions: (transactionsResult.data ?? []).map(row => ({
      id: row.id,
      amount: row.amount,
      reason: row.reason,
      createdAt: row.created_at,
    })),
  });
}));

router.get('/chats', handleRoute(async (req, res) => {
  const id = userId(req);
  const { data: ownMemberships, error: ownError } = await supabaseAdmin
    .from('dm_members')
    .select('conversation_id')
    .eq('user_id', id);
  checkError(ownError);
  const conversationIds = [...new Set((ownMemberships ?? []).map(row => row.conversation_id))];
  if (!conversationIds.length) {
    res.json([]);
    return;
  }

  const [membersResult, messagesResult, conversationsResult] = await Promise.all([
    supabaseAdmin.from('dm_members').select('conversation_id, user_id, last_read_at').in('conversation_id', conversationIds),
    supabaseAdmin.from('dm_messages')
      .select('id, conversation_id, author_id, content, created_at')
      .in('conversation_id', conversationIds)
      .order('created_at', { ascending: false })
      .limit(500),
    supabaseAdmin.from('dm_conversations')
      .select('id, is_saved_messages')
      .in('id', conversationIds),
  ]);
  checkError(membersResult.error);
  checkError(messagesResult.error);
  checkError(conversationsResult.error);
  const members = membersResult.data ?? [];
  const savedConversationIds = new Set(
    (conversationsResult.data ?? [])
      .filter(row => row.is_saved_messages === true)
      .map(row => row.id),
  );
  const activeConversationIds = new Set(
    (messagesResult.data ?? []).map(row => row.conversation_id),
  );
  savedConversationIds.forEach(conversationId => activeConversationIds.add(conversationId));
  const activeMembers = members.filter(row => activeConversationIds.has(row.conversation_id));
  const personIds = [...new Set(activeMembers.filter(row => row.user_id !== id).map(row => row.user_id))];
  const peerLastReadByConversation = new Map(
    activeMembers.filter(row => row.user_id !== id).map(row => [row.conversation_id, row.last_read_at]),
  );
  if (!personIds.length && !savedConversationIds.size) {
    res.json([]);
    return;
  }
  const profileIds = [...new Set([...personIds, ...(savedConversationIds.size ? [id] : [])])];
  const { data: profileRows, error: profilesError } = await supabaseAdmin
    .from('profiles')
    .select(profileFields)
    .in('id', profileIds);
  checkError(profilesError);
  const [privacyByUser, phoneByUser] = await Promise.all([
    getPrivacyByUserIds(personIds),
    getPhoneByUserIds(personIds),
  ]);
  const profiles = new Map((profileRows ?? []).map(row => [
    row.id,
    toProfile(
      row as ProfileRow,
      [],
      phoneByUser.get(row.id) ?? null,
      privacyByUser.get(row.id),
    ),
  ]));
  const personByConversation = new Map<string, ReturnType<typeof toProfile>>();
  for (const member of activeMembers) {
    if (member.user_id === id) continue;
    const profile = profiles.get(member.user_id);
    if (profile) personByConversation.set(member.conversation_id, profile);
  }
  const ownProfile = profiles.get(id);
  savedConversationIds.forEach(conversationId => {
    if (ownProfile) personByConversation.set(conversationId, ownProfile);
  });
  const latestByConversation = new Map<string, Record<string, unknown>>();
  for (const row of messagesResult.data ?? []) {
    if (latestByConversation.has(row.conversation_id)) continue;
    const author = row.author_id === id ? null : profiles.get(row.author_id);
    const decoded = decodeMessageContent(row.content);
    const giftPayload = decodeGiftContent(row.content);
    const peerLastReadAt = peerLastReadByConversation.get(row.conversation_id);
    const isRead = row.author_id === id
      && typeof peerLastReadAt === 'string'
      && Date.parse(peerLastReadAt) >= Date.parse(row.created_at);
    latestByConversation.set(row.conversation_id, {
      id: row.id,
      conversationId: row.conversation_id,
      authorId: row.author_id,
      authorName: author?.displayName ?? (row.author_id === id ? 'Вы' : 'Пользователь'),
      authorUsername: author?.username ?? '',
      content: giftPayload ? 'Подарок' : decoded.content,
      imageUrl: decoded.imagePaths[0] ? imageUrlFor(row.id, 0) : null,
      imageUrls: decoded.imagePaths.map((_path, index) => imageUrlFor(row.id, index)),
      createdAt: row.created_at,
      isRead,
      readAt: isRead ? peerLastReadAt : null,
    });
  }
  res.json(conversationIds
    .filter(conversationId => activeConversationIds.has(conversationId))
    .map(conversationId => ({
      id: conversationId,
      person: personByConversation.get(conversationId),
      lastMessage: latestByConversation.get(conversationId) ?? null,
      isSavedMessages: savedConversationIds.has(conversationId),
    }))
    .filter(item => Boolean(item.person))
    .sort((a, b) => new Date(String(b.lastMessage?.createdAt ?? 0)).getTime() - new Date(String(a.lastMessage?.createdAt ?? 0)).getTime()));
}));

router.get('/messages', handleRoute(async (req, res) => {
  const id = userId(req);
  const conversationId = String(req.query.conversationId || '');
  if (!conversationId || !(await isMember(conversationId, id))) throw apiError('Переписка не найдена.', 404);
  const [messagesResult, peerResult] = await Promise.all([
    supabaseAdmin.from('dm_messages')
      .select('id, conversation_id, author_id, content, created_at, reply_to_message_id, forwarded_from, is_pinned')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
      .limit(500),
    supabaseAdmin.from('dm_members')
      .select('last_read_at')
      .eq('conversation_id', conversationId)
      .neq('user_id', id)
      .maybeSingle(),
  ]);
  checkError(messagesResult.error);
  checkError(peerResult.error);
  const rows = messagesResult.data;
  const messages = rows ?? [];
  const messageIds = messages.map(row => row.id);
  const replyIds = [...new Set(messages.map(row => row.reply_to_message_id).filter((value): value is string => Boolean(value)))];
  const [reactionsResult, repliesResult] = await Promise.all([
    messageIds.length
      ? supabaseAdmin.from('dm_message_reactions').select('message_id, user_id, emoji').in('message_id', messageIds)
      : Promise.resolve({ data: [], error: null }),
    replyIds.length
      ? supabaseAdmin.from('dm_messages').select('id, author_id, content').in('id', replyIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  checkError(reactionsResult.error);
  checkError(repliesResult.error);
  const replyRows = repliesResult.data ?? [];
  const authorIds = [...new Set([
    ...messages.map(row => row.author_id),
    ...replyRows.map(row => row.author_id),
  ])];
  const { data: profiles, error: profilesError } = authorIds.length
    ? await supabaseAdmin.from('profiles').select(profileFields).in('id', authorIds)
    : { data: [], error: null };
  checkError(profilesError);
  const giftPayloads = messages.map(row => decodeGiftContent(row.content));
  const giftIds = [...new Set(giftPayloads.map(payload => payload?.giftId).filter((value): value is string => Boolean(value)))];
  const inventoryIds = [...new Set(giftPayloads.map(payload => payload?.inventoryId).filter((value): value is string => Boolean(value)))];
  const [giftsResult, inventoryResult] = await Promise.all([
    giftIds.length
      ? supabaseAdmin.from('gifts').select(giftFields).in('id', giftIds)
      : Promise.resolve({ data: [], error: null }),
    inventoryIds.length
      ? supabaseAdmin.from('gift_inventory').select('id, acquired_at, visible_in_profile').in('id', inventoryIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  checkError(giftsResult.error);
  checkError(inventoryResult.error);
  const giftById = new Map((giftsResult.data ?? []).map(row => [row.id, toGift(row as GiftRow)]));
  const inventoryById = new Map((inventoryResult.data ?? []).map(row => [row.id, row]));
  const privacyByUser = await getPrivacyByUserIds(authorIds);
  const profileById = new Map((profiles ?? []).map(row => [
    row.id,
    toProfile(row as ProfileRow, [], null, privacyByUser.get(row.id)),
  ]));
  const forwardedSources = messages.map(row => decodeForwardedFrom(row.forwarded_from));
  const forwardedAuthorIds = forwardedSources
    .map(value => value?.authorId)
    .filter((value): value is string => Boolean(value));
  const forwardedPrivacyByUser = await getPrivacyByUserIds(forwardedAuthorIds);
  const replyById = new Map(replyRows.map(row => [row.id, row]));
  const reactionsByMessage = new Map<string, Map<string, { count: number; reactedByMe: boolean }>>();
  for (const reaction of reactionsResult.data ?? []) {
    const emojiReactions = reactionsByMessage.get(reaction.message_id) ?? new Map();
    const current = emojiReactions.get(reaction.emoji) ?? { count: 0, reactedByMe: false };
    current.count += 1;
    current.reactedByMe ||= reaction.user_id === id;
    emojiReactions.set(reaction.emoji, current);
    reactionsByMessage.set(reaction.message_id, emojiReactions);
  }
  const peerLastReadAt = peerResult.data?.last_read_at;
  res.json(messages.map(row => {
    const author = profileById.get(row.author_id);
    const decoded = decodeMessageContent(row.content);
    const reply = row.reply_to_message_id ? replyById.get(row.reply_to_message_id) : null;
    const replyAuthor = reply ? profileById.get(reply.author_id) : null;
    const decodedReply = reply ? decodeMessageContent(reply.content) : null;
    const giftPayload = decodeGiftContent(row.content);
    const gift = giftPayload ? giftById.get(giftPayload.giftId) : undefined;
    const inventory = giftPayload ? inventoryById.get(giftPayload.inventoryId) : undefined;
    const forwardedFrom = decodeForwardedFrom(row.forwarded_from);
    const forwardedPrivacy = forwardedFrom?.authorId
      ? forwardedPrivacyByUser.get(forwardedFrom.authorId)
      : undefined;
    return {
      id: row.id,
      conversationId: row.conversation_id,
      authorId: row.author_id,
      authorName: author?.displayName ?? 'Пользователь',
      authorUsername: author?.username ?? '',
      content: giftPayload ? '' : decoded.content,
      imageUrl: decoded.imagePaths[0] ? imageUrlFor(row.id, 0) : null,
      imageUrls: decoded.imagePaths.map((_path, index) => imageUrlFor(row.id, index)),
      createdAt: row.created_at,
      replyTo: reply ? {
        id: reply.id,
        authorName: replyAuthor?.displayName ?? 'Пользователь',
        content: decodedReply?.content || (decodedReply?.imagePaths.length ? 'Фото' : ''),
      } : null,
      forwardedFrom: forwardedPrivacy?.messageForwarding === 'nobody'
        ? null
        : forwardedFrom?.name ?? null,
      gift: gift ? {
        ...gift,
        inventoryId: giftPayload?.inventoryId,
        acquiredAt: inventory?.acquired_at,
        visibleInProfile: inventory?.visible_in_profile,
      } : undefined,
      isPinned: row.is_pinned,
      reactions: [...(reactionsByMessage.get(row.id) ?? new Map()).entries()]
        .map(([emoji, reaction]) => ({ emoji, ...reaction })),
      isRead: row.author_id === id
        && typeof peerLastReadAt === 'string'
        && Date.parse(peerLastReadAt) >= Date.parse(row.created_at),
      readAt: row.author_id === id
        && typeof peerLastReadAt === 'string'
        && Date.parse(peerLastReadAt) >= Date.parse(row.created_at)
        ? peerLastReadAt
        : null,
    };
  }));
}));

router.delete('/conversations/:conversationId', handleRoute(async (req, res) => {
  const id = userId(req);
  const conversationId = String(req.params.conversationId || '');
  if (!conversationId || !(await isMember(conversationId, id))) throw apiError('Переписка не найдена.', 404);
  const { error } = await supabaseAdmin.from('dm_conversations').delete().eq('id', conversationId);
  checkError(error);
  res.json({ ok: true });
}));

router.delete('/messages/:messageId', handleRoute(async (req, res) => {
  const id = userId(req);
  const { data, error } = await supabaseAdmin.from('dm_messages')
    .select('id, conversation_id, author_id')
    .eq('id', req.params.messageId)
    .maybeSingle();
  checkError(error);
  if (!data || !(await isMember(data.conversation_id, id))) throw apiError('Сообщение не найдено.', 404);
  if (data.author_id !== id) throw apiError('Можно удалить только своё сообщение.', 403);
  const { error: deleteError } = await supabaseAdmin.from('dm_messages').delete().eq('id', data.id);
  checkError(deleteError);
  res.json({ ok: true, conversationId: data.conversation_id });
}));

router.patch('/messages/:messageId/pin', handleRoute(async (req, res) => {
  const id = userId(req);
  const isPinned = req.body?.isPinned;
  if (typeof isPinned !== 'boolean') throw apiError('Некорректный статус закрепления.');
  const { data, error } = await supabaseAdmin.from('dm_messages')
    .select('id, conversation_id')
    .eq('id', req.params.messageId)
    .maybeSingle();
  checkError(error);
  if (!data || !(await isMember(data.conversation_id, id))) throw apiError('Сообщение не найдено.', 404);
  if (isPinned) {
    const { error: clearError } = await supabaseAdmin.from('dm_messages')
      .update({ is_pinned: false })
      .eq('conversation_id', data.conversation_id)
      .eq('is_pinned', true);
    checkError(clearError);
  }
  const { error: updateError } = await supabaseAdmin.from('dm_messages')
    .update({ is_pinned: isPinned })
    .eq('id', data.id);
  checkError(updateError);
  res.json({ ok: true, isPinned });
}));

router.post('/messages/:messageId/reactions', handleRoute(async (req, res) => {
  const id = userId(req);
  const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji : '';
  if (!messageReactionEmoji.has(emoji)) throw apiError('Выберите стандартную эмодзи-реакцию.');
  const { data: message, error: messageError } = await supabaseAdmin.from('dm_messages')
    .select('id, conversation_id')
    .eq('id', req.params.messageId)
    .maybeSingle();
  checkError(messageError);
  if (!message || !(await isMember(message.conversation_id, id))) throw apiError('Сообщение не найдено.', 404);
  const { data: existing, error: existingError } = await supabaseAdmin.from('dm_message_reactions')
    .select('message_id')
    .eq('message_id', message.id)
    .eq('user_id', id)
    .eq('emoji', emoji)
    .maybeSingle();
  checkError(existingError);
  const result = existing
    ? await supabaseAdmin.from('dm_message_reactions').delete()
      .eq('message_id', message.id).eq('user_id', id).eq('emoji', emoji)
    : await supabaseAdmin.from('dm_message_reactions').insert({
      message_id: message.id,
      user_id: id,
      emoji,
    });
  checkError(result.error);
  res.json({ ok: true, reacted: !existing });
}));

router.post('/messages/:messageId/forward', handleRoute(async (req, res) => {
  const id = userId(req);
  const targetConversationId = typeof req.body?.conversationId === 'string' ? req.body.conversationId : '';
  const { data: source, error: sourceError } = await supabaseAdmin.from('dm_messages')
    .select('id, conversation_id, content, author_id')
    .eq('id', req.params.messageId)
    .maybeSingle();
  checkError(sourceError);
  if (!source || !(await isMember(source.conversation_id, id))) throw apiError('Сообщение не найдено.', 404);
  if (!(await isMember(targetConversationId, id))) throw apiError('Чат для пересылки не найден.', 404);
  const { data: sourceAuthor, error: authorError } = await supabaseAdmin.from('profiles')
    .select('display_name')
    .eq('id', source.author_id)
    .maybeSingle();
  checkError(authorError);
  const { data, error } = await supabaseAdmin.from('dm_messages')
    .insert({
      conversation_id: targetConversationId,
      author_id: id,
      content: source.content,
      forwarded_from: JSON.stringify({
        name: sourceAuthor?.display_name ?? 'Пользователь',
        authorId: source.author_id,
      }),
    })
    .select('id')
    .single();
  checkError(error);
  if (!data) throw apiError('Не удалось переслать сообщение.');
  res.json({ ok: true, messageId: data.id, conversationId: targetConversationId });
}));

router.post('/conversations/:conversationId/typing', handleRoute(async (req, res) => {
  const id = userId(req);
  const conversationId = String(req.params.conversationId || '');
  const isTyping = req.body?.isTyping;
  if (typeof isTyping !== 'boolean') throw apiError('Некорректный статус набора текста.');
  if (!conversationId || !(await isMember(conversationId, id))) throw apiError('Переписка не найдена.', 404);

  const result = isTyping
    ? await supabaseAdmin.from('dm_typing_indicators').upsert({
      conversation_id: conversationId,
      user_id: id,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'conversation_id,user_id' })
    : await supabaseAdmin.from('dm_typing_indicators')
      .delete()
      .eq('conversation_id', conversationId)
      .eq('user_id', id);
  checkError(result.error);
  res.json({ ok: true });
}));

router.get('/conversations/:conversationId/typing', handleRoute(async (req, res) => {
  const id = userId(req);
  const conversationId = String(req.params.conversationId || '');
  if (!conversationId || !(await isMember(conversationId, id))) throw apiError('Переписка не найдена.', 404);
  const threshold = new Date(Date.now() - 4_000).toISOString();
  const { data, error } = await supabaseAdmin.from('dm_typing_indicators')
    .select('user_id')
    .eq('conversation_id', conversationId)
    .neq('user_id', id)
    .gt('updated_at', threshold)
    .limit(1)
    .maybeSingle();
  checkError(error);
  res.json({ isTyping: Boolean(data) });
}));

router.post('/conversations/:conversationId/read', handleRoute(async (req, res) => {
  const id = userId(req);
  const conversationId = String(req.params.conversationId || '');
  if (!conversationId || !(await isMember(conversationId, id))) throw apiError('Переписка не найдена.', 404);
  const { error } = await supabaseAdmin.from('dm_members')
    .update({ last_read_at: new Date().toISOString() })
    .eq('conversation_id', conversationId)
    .eq('user_id', id);
  checkError(error);
  res.json({ ok: true });
}));

router.get('/messages/:messageId/image', handleRoute(async (req, res) => {
  const id = userId(req);
  const { data, error } = await supabaseAdmin.from('dm_messages')
    .select('id, conversation_id, content')
    .eq('id', req.params.messageId)
    .maybeSingle();
  checkError(error);
  if (!data || !(await isMember(data.conversation_id, id))) throw apiError('Фото не найдено.', 404);

  const imageIndex = Number.parseInt(String(req.query.index ?? '0'), 10);
  const { imagePaths } = decodeMessageContent(data.content);
  const imagePath = Number.isInteger(imageIndex) && imageIndex >= 0 ? imagePaths[imageIndex] : undefined;
  if (imagePath?.startsWith(supabaseImagePathPrefix)) {
    const storagePath = imagePath.slice(supabaseImagePathPrefix.length);
    const image = await getSupabaseMessageImage(storagePath);
    validateSupabaseMessageImage(image, 404);
    res.status(200);
    res.setHeader('Content-Type', image.type);
    res.setHeader('Content-Length', String(image.size));
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(Buffer.from(await image.arrayBuffer()));
    return;
  }
  if (!imagePath || !imagePath.startsWith('/objects/uploads/')) throw apiError('Фото не найдено.', 404);
  let objectFile;
  try {
    objectFile = await objectStorageService.getObjectEntityFile(imagePath);
  } catch (error) {
    if (error instanceof ObjectNotFoundError) throw apiError('Фото не найдено.', 404);
    throw error;
  }
  const [metadata] = await objectFile.getMetadata();
  const contentType = typeof metadata.contentType === 'string' ? metadata.contentType : '';
  if (!allowedImageTypes.has(contentType) || Number(metadata.size) > maxImageBytes) {
    throw apiError('Фото не найдено.', 404);
  }

  const response = await objectStorageService.downloadObject(objectFile, 3600);
  res.status(response.status);
  response.headers.forEach((value, key) => res.setHeader(key, value));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (response.body) {
    Readable.fromWeb(response.body as ReadableStream<Uint8Array>).pipe(res);
  } else {
    res.end();
  }
}));

router.post('/messages', handleRoute(async (req, res) => {
  const id = userId(req);
  const conversationId = typeof req.body?.conversationId === 'string' ? req.body.conversationId : '';
  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  const imagePath = typeof req.body?.imagePath === 'string' ? req.body.imagePath : '';
  const requestedImagePaths: string[] = Array.isArray(req.body?.imagePaths)
    ? req.body.imagePaths.filter((path: unknown): path is string => typeof path === 'string')
    : [];
  const imagePaths = requestedImagePaths.length ? requestedImagePaths : imagePath ? [imagePath] : [];
  const replyToMessageId = typeof req.body?.replyToMessageId === 'string' ? req.body.replyToMessageId : null;
  if (!content && !imagePaths.length) throw apiError('Добавьте текст или фото к сообщению.');
  if (imagePaths.length > 10) throw apiError('Можно прикрепить до 10 фото за раз.');
  if (content.length > 4000) throw apiError('Сообщение не должно превышать 4000 символов.');
  if (!(await isMember(conversationId, id))) throw apiError('Переписка не найдена.', 404);
  if (replyToMessageId) {
    const { data: replyTo, error: replyError } = await supabaseAdmin.from('dm_messages')
      .select('id')
      .eq('id', replyToMessageId)
      .eq('conversation_id', conversationId)
      .maybeSingle();
    checkError(replyError);
    if (!replyTo) throw apiError('Сообщение для ответа не найдено.', 404);
  }
  let storedContent = content;
  if (imagePaths.length) {
    await Promise.all(imagePaths.map(path => validateMessageImagePath(path, id, 400)));
    storedContent = `${imageGalleryMessagePrefix}${JSON.stringify({
      paths: imagePaths,
      caption: content,
    })}`;
    if (storedContent.length > 4000) throw apiError('Подпись к фото слишком длинная.', 400);
  }
  const { error: typingError } = await supabaseAdmin.from('dm_typing_indicators')
    .delete()
    .eq('conversation_id', conversationId)
    .eq('user_id', id);
  checkError(typingError);
  const { data, error } = await supabaseAdmin.from('dm_messages')
    .insert({
      conversation_id: conversationId,
      author_id: id,
      content: storedContent,
      reply_to_message_id: replyToMessageId,
    })
    .select('id, conversation_id, author_id, content, created_at')
    .single();
  checkError(error);
  if (!data) throw apiError('Сообщение не сохранено.');
  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles').select(profileFields).eq('id', id).single();
  checkError(profileError);
  if (!profile) throw apiError('Профиль не найден.', 404);
  res.json({
    id: data.id,
    conversationId: data.conversation_id,
    authorId: data.author_id,
    authorName: profile.display_name,
    authorUsername: profile.username ?? '',
    content,
    imageUrl: imagePaths[0] ? imageUrlFor(data.id, 0) : null,
    imageUrls: imagePaths.map((_path, index) => imageUrlFor(data.id, index)),
    createdAt: data.created_at,
  });
}));

router.post('/conversations', handleRoute(async (req, res) => {
  const id = userId(req);
  const username = typeof req.body?.username === 'string' ? req.body.username.trim().replace(/^@/, '').toLowerCase() : '';
  const { data, error } = await supabaseAdmin.rpc('demo_start_conversation', {
    p_user_id: id,
    p_username: username,
  });
  checkError(error);
  res.json(data);
}));

router.get('/channels', handleRoute(async (req, res) => {
  const id = userId(req);
  const [channelsResult, membershipsResult] = await Promise.all([
    supabaseAdmin.from('channels')
      .select('id, owner_id, title, username, description, created_at')
      .order('created_at', { ascending: false })
      .limit(100),
    supabaseAdmin.from('channel_members').select('channel_id, role').eq('user_id', id),
  ]);
  checkError(channelsResult.error);
  checkError(membershipsResult.error);
  const roles = new Map((membershipsResult.data ?? []).map(row => [row.channel_id, row.role]));
  res.json((channelsResult.data ?? []).map(row => ({
    id: row.id,
    ownerId: row.owner_id,
    title: row.title,
    username: row.username,
    description: row.description ?? '',
    createdAt: row.created_at,
    isMember: roles.has(row.id),
    role: roles.get(row.id) ?? null,
  })));
}));

router.post('/channels', handleRoute(async (req, res) => {
  const { data, error } = await supabaseAdmin.rpc('demo_create_channel', {
    p_user_id: userId(req),
    p_title: typeof req.body?.title === 'string' ? req.body.title.trim() : '',
    p_username: typeof req.body?.username === 'string' ? req.body.username.trim().replace(/^@/, '').toLowerCase() : '',
    p_description: typeof req.body?.description === 'string' ? req.body.description.trim() : '',
  });
  checkError(error);
  res.json(data);
}));

router.post('/channels/:channelId/join', handleRoute(async (req, res) => {
  const { error } = await supabaseAdmin.rpc('demo_join_channel', {
    p_user_id: userId(req),
    p_channel_id: String(req.params.channelId),
  });
  checkError(error);
  res.json({ ok: true });
}));

router.get('/channels/:channelId/posts', handleRoute(async (req, res) => {
  const id = userId(req);
  const channelId = String(req.params.channelId);
  if (!(await isChannelMember(channelId, id))) throw apiError('Сначала вступите в канал.', 403);
  const { data: rows, error } = await supabaseAdmin.from('channel_posts')
    .select('id, channel_id, author_id, body, created_at')
    .eq('channel_id', channelId)
    .order('created_at', { ascending: true })
    .limit(300);
  checkError(error);
  if (!rows?.length) {
    res.json([]);
    return;
  }
  const postIds = rows.map(row => row.id);
  const authorIds = [...new Set(rows.map(row => row.author_id))];
  const [profilesResult, reactionsResult] = await Promise.all([
    supabaseAdmin.from('profiles').select(profileFields).in('id', authorIds),
    supabaseAdmin.from('star_reactions').select('post_id, user_id, stars').in('post_id', postIds),
  ]);
  checkError(profilesResult.error);
  checkError(reactionsResult.error);
  const profiles = new Map((profilesResult.data ?? []).map(row => [row.id, toProfile(row as ProfileRow)]));
  const totals = new Map<string, { total: number; mine: number }>();
  for (const reaction of reactionsResult.data ?? []) {
    const value = totals.get(reaction.post_id) ?? { total: 0, mine: 0 };
    value.total += reaction.stars;
    if (reaction.user_id === id) value.mine = reaction.stars;
    totals.set(reaction.post_id, value);
  }
  res.json(rows.map(row => {
    const author = profiles.get(row.author_id);
    const reaction = totals.get(row.id);
    return {
      id: row.id,
      channelId: row.channel_id,
      authorId: row.author_id,
      authorName: author?.displayName ?? 'Пользователь',
      authorUsername: author?.username ?? '',
      body: row.body,
      createdAt: row.created_at,
      starsTotal: reaction?.total ?? 0,
      myStars: reaction?.mine ?? 0,
    };
  }));
}));

router.post('/channels/:channelId/posts', handleRoute(async (req, res) => {
  const id = userId(req);
  const channelId = String(req.params.channelId);
  const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  if (!body || body.length > 4000) throw apiError('Публикация должна содержать от 1 до 4000 символов.');
  const { data: channel, error: channelError } = await supabaseAdmin
    .from('channels').select('owner_id').eq('id', channelId).single();
  checkError(channelError);
  if (!channel) throw apiError('Канал не найден.', 404);
  if (channel.owner_id !== id) throw apiError('Публиковать может только владелец канала.', 403);
  const { error } = await supabaseAdmin.from('channel_posts').insert({
    channel_id: channelId,
    author_id: id,
    body,
  });
  checkError(error);
  res.json({ ok: true });
}));

router.post('/stars', handleRoute(async (req, res) => {
  const stars = Number(req.body?.stars);
  const { data, error } = await supabaseAdmin.rpc('demo_send_star_reaction', {
    p_user_id: userId(req),
    p_post_id: req.body?.postId,
    p_stars: stars,
  });
  checkError(error);
  res.json(data);
}));

export default router;
