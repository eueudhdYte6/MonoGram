import { apiRequest } from '@/lib/api';

export type Profile = {
  id: string;
  publicId: string;
  username: string | null;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  lastSeen: string | null;
  lastSeenVisibility: PrivacyVisibility;
  phone: string | null;
  collectibleUsernames: CollectibleUsername[];
  gifts: ProfileGift[];
};

export type Gift = {
  id: string;
  title: string;
  price: number;
  kind: 'regular' | 'collectible';
  assetUrl: string;
  assetType: 'image' | 'animated' | 'lottie';
  createdAt: string;
  updatedAt: string;
};

export type ProfileGift = Gift & {
  inventoryId: string;
  acquiredAt: string;
  visibleInProfile: boolean;
};

export type GiftInventory = {
  id: string;
  ownerId: string;
  giftId: string;
  kind: 'regular' | 'collectible';
  acquiredAt: string;
  visibleInProfile: boolean;
  source: 'purchase' | 'received';
  receivedFrom: string | null;
  gift: Gift;
};

export type CollectibleUsername = {
  id: string;
  username: string;
  price: number;
  purchasedAt: string;
};

export type CollectibleUsernameCard = CollectibleUsername & {
  ownerId: string;
  ownerName: string;
  ownerUsername: string | null;
  ownerAvatarUrl: string | null;
};

export type DirectMessage = {
  id: string;
  conversationId: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  content: string;
  imageUrl?: string | null;
  imageUrls?: string[];
  createdAt: string;
  replyTo?: { id: string; authorName: string; content: string } | null;
  forwardedFrom?: string | null;
  gift?: ProfileGift;
  isPinned?: boolean;
  reactions?: { emoji: string; count: number; reactedByMe: boolean }[];
  isRead?: boolean;
  readAt?: string | null;
};

export type Conversation = {
  id: string;
  person: Profile;
  lastMessage: DirectMessage | null;
  unreadCount?: number;
  isSavedMessages?: boolean;
};

export type Channel = {
  id: string;
  ownerId: string;
  title: string;
  username: string;
  description: string;
  createdAt: string;
  isMember: boolean;
  role: string | null;
};

export type ChannelPost = {
  id: string;
  channelId: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  body: string;
  createdAt: string;
  starsTotal: number;
  myStars: number;
};

export type StarTransaction = {
  id: string;
  amount: number;
  reason: string;
  createdAt: string;
};

export type Wallet = {
  balance: number;
  transactions: StarTransaction[];
};

export type PrivacyVisibility = 'everyone' | 'nobody';

export type PrivacyPreferences = {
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

export type PrivacyPreferenceKey = keyof PrivacyPreferences;

export const defaultPrivacyPreferences: PrivacyPreferences = {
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

const json = (body: unknown) => JSON.stringify(body);

export function getProfile(userId: string): Promise<Profile> {
  return apiRequest(`/api/messenger/profiles/${encodeURIComponent(userId)}`);
}

export function saveProfile(input: {
  id: string;
  displayName: string;
  username: string;
  bio: string;
  avatarUrl?: string | null;
}): Promise<Profile> {
  return apiRequest('/api/messenger/profile', {
    method: 'PATCH',
    body: json(input),
  });
}

export function getGifts(): Promise<Gift[]> {
  return apiRequest('/api/messenger/gifts');
}

export async function uploadGiftAsset(file: File): Promise<{ assetUrl: string; assetType: Gift['assetType'] }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Не удалось прочитать файл.'));
    reader.readAsDataURL(file);
  });
  return apiRequest('/api/messenger/admin/gifts/upload', {
    method: 'POST',
    body: json({ dataUrl, filename: file.name }),
  });
}

export function getGiftInventory(): Promise<GiftInventory[]> {
  return apiRequest('/api/messenger/gifts/inventory');
}

export function purchaseGift(giftId: string): Promise<{ balance: number }> {
  return apiRequest(`/api/messenger/gifts/${encodeURIComponent(giftId)}/purchase`, {
    method: 'POST',
  });
}

export function sendGift(giftId: string, targetId: string): Promise<{ conversationId: string }> {
  return apiRequest(`/api/messenger/gifts/${encodeURIComponent(giftId)}/send`, {
    method: 'POST',
    body: json({ targetId }),
  });
}

export function getSavedMessagesConversation(): Promise<{ conversationId: string }> {
  return apiRequest('/api/messenger/gifts/saved-conversation');
}

export function setGiftVisibility(inventoryId: string, visible: boolean): Promise<{ ok: boolean }> {
  return apiRequest(`/api/messenger/gifts/inventory/${encodeURIComponent(inventoryId)}/visibility`, {
    method: 'PATCH',
    body: json({ visible }),
  });
}

export function getPrivacyPreferences(_userId: string): Promise<PrivacyPreferences> {
  return apiRequest('/api/messenger/privacy');
}

export function savePrivacyPreference(input: {
  key: PrivacyPreferenceKey;
  value: PrivacyVisibility;
}): Promise<PrivacyPreferences> {
  return apiRequest(`/api/messenger/privacy/${encodeURIComponent(input.key)}`, {
    method: 'PATCH',
    body: json({ value: input.value }),
  });
}

export function searchUsers(term: string, _currentUserId: string): Promise<Profile[]> {
  return apiRequest(`/api/messenger/search?term=${encodeURIComponent(term)}`);
}

export function getWallet(_userId: string): Promise<Wallet> {
  return apiRequest('/api/messenger/wallet');
}

export function getConversations(_userId: string): Promise<Conversation[]> {
  return apiRequest('/api/messenger/chats');
}

export function getMessages(conversationId: string): Promise<DirectMessage[]> {
  return apiRequest(`/api/messenger/messages?conversationId=${encodeURIComponent(conversationId)}`);
}

export async function setTypingStatus(conversationId: string, isTyping: boolean): Promise<void> {
  await apiRequest(`/api/messenger/conversations/${encodeURIComponent(conversationId)}/typing`, {
    method: 'POST',
    body: json({ isTyping }),
  });
}

export function getTypingStatus(conversationId: string): Promise<{ isTyping: boolean }> {
  return apiRequest(`/api/messenger/conversations/${encodeURIComponent(conversationId)}/typing`);
}

export function startConversation(username: string): Promise<string> {
  return apiRequest('/api/messenger/conversations', {
    method: 'POST',
    body: json({ username }),
  });
}

export function sendMessage(input: {
  conversationId: string;
  authorId: string;
  content: string;
  imagePath?: string;
  imagePaths?: string[];
  replyToMessageId?: string;
}): Promise<DirectMessage> {
  return apiRequest('/api/messenger/messages', {
    method: 'POST',
    body: json({
      conversationId: input.conversationId,
      content: input.content,
      imagePath: input.imagePath,
      imagePaths: input.imagePaths,
      replyToMessageId: input.replyToMessageId,
    }),
  });
}

export function deleteConversation(conversationId: string): Promise<{ ok: boolean }> {
  return apiRequest(`/api/messenger/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'DELETE',
  });
}

export function deleteMessage(messageId: string): Promise<{ ok: boolean; conversationId: string }> {
  return apiRequest(`/api/messenger/messages/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
  });
}

export function setMessagePinned(messageId: string, isPinned: boolean): Promise<{ ok: boolean }> {
  return apiRequest(`/api/messenger/messages/${encodeURIComponent(messageId)}/pin`, {
    method: 'PATCH',
    body: json({ isPinned }),
  });
}

export function toggleMessageReaction(messageId: string, emoji: string): Promise<{ ok: boolean; reacted: boolean }> {
  return apiRequest(`/api/messenger/messages/${encodeURIComponent(messageId)}/reactions`, {
    method: 'POST',
    body: json({ emoji }),
  });
}

export function forwardMessage(messageId: string, conversationId: string): Promise<{ ok: boolean; conversationId: string }> {
  return apiRequest(`/api/messenger/messages/${encodeURIComponent(messageId)}/forward`, {
    method: 'POST',
    body: json({ conversationId }),
  });
}

export async function uploadMessagePhoto(file: File): Promise<string> {
  const upload = await apiRequest<{ uploadURL: string; objectPath: string }>(
    '/api/messenger/uploads/request-url',
    {
      method: 'POST',
      body: json({ name: file.name, size: file.size, contentType: file.type }),
    },
  );
  const response = await fetch(upload.uploadURL, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  });
  if (!response.ok) {
    throw new Error('Не удалось загрузить фото. Попробуйте ещё раз.');
  }
  return upload.objectPath;
}

export function getChannels(_userId: string): Promise<Channel[]> {
  return apiRequest('/api/messenger/channels');
}

export function createChannel(input: {
  title: string;
  username: string;
  description: string;
}): Promise<string> {
  return apiRequest('/api/messenger/channels', {
    method: 'POST',
    body: json(input),
  });
}

export async function joinChannel(channelId: string): Promise<void> {
  await apiRequest(`/api/messenger/channels/${encodeURIComponent(channelId)}/join`, {
    method: 'POST',
    body: json({}),
  });
}

export function getChannelPosts(channelId: string, _userId: string): Promise<ChannelPost[]> {
  return apiRequest(`/api/messenger/channels/${encodeURIComponent(channelId)}/posts`);
}

export async function createPost(input: {
  channelId: string;
  authorId: string;
  body: string;
}): Promise<void> {
  await apiRequest(`/api/messenger/channels/${encodeURIComponent(input.channelId)}/posts`, {
    method: 'POST',
    body: json({ body: input.body }),
  });
}

export function sendStarReaction(input: {
  postId: string;
  stars: number;
}): Promise<number> {
  return apiRequest('/api/messenger/stars', {
    method: 'POST',
    body: json(input),
  });
}
