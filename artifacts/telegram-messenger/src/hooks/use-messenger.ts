import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createChannel,
  createPost,
  getChannelPosts,
  getChannels,
  getConversations,
  getMessages,
  getGiftInventory,
  getGifts,
  getPrivacyPreferences,
  getProfile,
  getSavedMessagesConversation,
  getTypingStatus,
  getWallet,
  joinChannel,
  saveProfile,
  purchaseGift,
  sendGift,
  setGiftVisibility,
  savePrivacyPreference,
  searchUsers,
  sendMessage,
  sendStarReaction,
  setMessagePinned,
  startConversation,
  toggleMessageReaction,
  type ChannelPost,
  type DirectMessage,
  type PrivacyPreferenceKey,
  type PrivacyPreferences,
  type PrivacyVisibility,
  type Profile,
} from '@/lib/messenger';

export const messengerKeys = {
  profile: (userId: string) => ['profile', userId] as const,
  gifts: ['gifts'] as const,
  giftInventory: (userId: string) => ['gift-inventory', userId] as const,
  savedMessages: (userId: string) => ['saved-messages', userId] as const,
  privacyPreferences: (userId: string) => ['privacy-preferences', userId] as const,
  wallet: (userId: string) => ['wallet', userId] as const,
  chats: (userId: string) => ['chats', userId] as const,
  messages: (conversationId: string) => ['messages', conversationId] as const,
  channels: (userId: string) => ['channels', userId] as const,
  posts: (channelId: string) => ['channel-posts', channelId] as const,
  userSearch: (userId: string, term: string) => ['user-search', userId, term] as const,
};

export function useProfile(userId: string) {
  return useQuery({
    queryKey: messengerKeys.profile(userId),
    queryFn: () => getProfile(userId),
    enabled: Boolean(userId),
  });
}

export function useGifts() {
  return useQuery({
    queryKey: messengerKeys.gifts,
    queryFn: getGifts,
  });
}

export function useGiftInventory(userId: string) {
  return useQuery({
    queryKey: messengerKeys.giftInventory(userId),
    queryFn: getGiftInventory,
    enabled: Boolean(userId),
  });
}

export function useSavedMessagesConversation(userId: string) {
  return useQuery({
    queryKey: messengerKeys.savedMessages(userId),
    queryFn: getSavedMessagesConversation,
    enabled: Boolean(userId),
  });
}

export function usePurchaseGift(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: purchaseGift,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: messengerKeys.wallet(userId) });
      void queryClient.invalidateQueries({ queryKey: messengerKeys.giftInventory(userId) });
      void queryClient.invalidateQueries({ queryKey: messengerKeys.chats(userId) });
      void queryClient.invalidateQueries({ queryKey: messengerKeys.profile(userId) });
    },
  });
}

export function useSendGift(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ giftId, targetId }: { giftId: string; targetId: string }) =>
      sendGift(giftId, targetId),
    onSuccess: ({ conversationId }) => {
      void queryClient.invalidateQueries({ queryKey: messengerKeys.giftInventory(userId) });
      void queryClient.invalidateQueries({ queryKey: messengerKeys.chats(userId) });
      void queryClient.invalidateQueries({ queryKey: messengerKeys.messages(conversationId) });
    },
  });
}

export function useToggleGiftVisibility(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ inventoryId, visible }: { inventoryId: string; visible: boolean }) =>
      setGiftVisibility(inventoryId, visible),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: messengerKeys.giftInventory(userId) });
      void queryClient.invalidateQueries({ queryKey: messengerKeys.profile(userId) });
      void queryClient.invalidateQueries({ queryKey: messengerKeys.chats(userId) });
    },
  });
}

export function usePrivacyPreferences(userId: string) {
  return useQuery({
    queryKey: messengerKeys.privacyPreferences(userId),
    queryFn: () => getPrivacyPreferences(userId),
    enabled: Boolean(userId),
  });
}

export function useSavePrivacyPreference(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { key: PrivacyPreferenceKey; value: PrivacyVisibility }) =>
      savePrivacyPreference(input),
    onSuccess: (preferences) => {
      queryClient.setQueryData<PrivacyPreferences>(
        messengerKeys.privacyPreferences(userId),
        preferences,
      );
    },
  });
}

export function useWallet(userId: string) {
  return useQuery({
    queryKey: messengerKeys.wallet(userId),
    queryFn: () => getWallet(userId),
    enabled: Boolean(userId),
  });
}

export function useChats(userId: string) {
  return useQuery({
    queryKey: messengerKeys.chats(userId),
    queryFn: () => getConversations(userId),
    enabled: Boolean(userId),
    refetchInterval: 2_500,
  });
}

export function useMessages(conversationId: string, userId: string) {
  return useQuery({
    queryKey: messengerKeys.messages(conversationId),
    queryFn: () => getMessages(conversationId),
    enabled: Boolean(conversationId && userId),
    refetchInterval: 3_000,
  });
}

export function useTypingStatus(conversationId: string, userId: string) {
  return useQuery({
    queryKey: ['typing-status', conversationId, userId],
    queryFn: () => getTypingStatus(conversationId),
    enabled: Boolean(conversationId && userId),
    refetchInterval: 1_000,
    refetchIntervalInBackground: false,
    staleTime: 0,
  });
}

export function useChannels(userId: string) {
  return useQuery({
    queryKey: messengerKeys.channels(userId),
    queryFn: () => getChannels(userId),
    enabled: Boolean(userId),
  });
}

export function usePosts(channelId: string, userId: string) {
  return useQuery({
    queryKey: messengerKeys.posts(channelId),
    queryFn: () => getChannelPosts(channelId, userId),
    enabled: Boolean(channelId && userId),
    refetchInterval: 10_000,
  });
}

export function useUserSearch(term: string, userId: string) {
  return useQuery({
    queryKey: messengerKeys.userSearch(userId, term.trim()),
    queryFn: () => searchUsers(term, userId),
    enabled: Boolean(userId && (term.trim().length >= 2 || /^\d+$/.test(term.trim()))),
    staleTime: 15_000,
  });
}

export function useSaveProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveProfile,
    onSuccess: (profile) => {
      queryClient.setQueryData(messengerKeys.profile(profile.id), profile);
      void queryClient.invalidateQueries({ queryKey: messengerKeys.chats(profile.id) });
    },
  });
}

export function useStartConversation(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: startConversation,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: messengerKeys.chats(userId) }),
  });
}

export function useSendMessage(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ optimisticImageUrls: _optimisticImageUrls, ...input }: Parameters<typeof sendMessage>[0] & {
      optimisticImageUrls?: string[];
    }) => sendMessage(input),
    onMutate: async (input) => {
      const queryKey = messengerKeys.messages(input.conversationId);
      await queryClient.cancelQueries({ queryKey, exact: true });
      const temporaryId = `temp-${crypto.randomUUID()}`;
      const optimisticMessage: DirectMessage = {
        id: temporaryId,
        conversationId: input.conversationId,
        authorId: input.authorId,
        authorName: 'Вы',
        authorUsername: '',
        content: input.content,
        imageUrl: input.optimisticImageUrls?.[0] ?? null,
        imageUrls: input.optimisticImageUrls,
        createdAt: new Date().toISOString(),
        isRead: false,
        replyTo: input.replyToMessageId
          ? {
            id: input.replyToMessageId,
            authorName: 'Ответ',
            content: '',
          }
          : null,
      };
      queryClient.setQueryData<DirectMessage[]>(queryKey, old =>
        old ? [...old, optimisticMessage] : [optimisticMessage],
      );
      return { queryKey, temporaryId };
    },
    onError: (_error, _input, context) => {
      if (!context) return;
      queryClient.setQueryData<DirectMessage[]>(context.queryKey, old =>
        old?.filter(message => message.id !== context.temporaryId),
      );
    },
    onSuccess: (message, _input, context) => {
      queryClient.setQueryData<DirectMessage[]>(messengerKeys.messages(message.conversationId), old => {
        const messages = old ?? [];
        return [
          ...messages.filter(item => item.id !== context?.temporaryId && item.id !== message.id),
          message,
        ];
      });
    },
    onSettled: (_message, _error, input) => {
      void queryClient.invalidateQueries({ queryKey: messengerKeys.messages(input.conversationId) });
      void queryClient.invalidateQueries({ queryKey: messengerKeys.chats(userId) });
    },
  });
}

export function useSetMessagePinned() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, isPinned }: { messageId: string; conversationId: string; isPinned: boolean }) =>
      setMessagePinned(messageId, isPinned),
    onMutate: async ({ messageId, conversationId, isPinned }) => {
      const queryKey = messengerKeys.messages(conversationId);
      await queryClient.cancelQueries({ queryKey, exact: true });
      const previousMessages = queryClient.getQueryData<DirectMessage[]>(queryKey);
      const previousPinnedStates = previousMessages?.map(({ id, isPinned }) => ({ id, isPinned }));
      queryClient.setQueryData<DirectMessage[]>(queryKey, old => old?.map(message => ({
        ...message,
        isPinned: message.id === messageId ? isPinned : isPinned ? false : message.isPinned,
      })));
      return { queryKey, previousPinnedStates };
    },
    onError: (_error, _variables, context) => {
      if (context?.previousPinnedStates) {
        const previousPinnedStates = new Map(context.previousPinnedStates.map(({ id, isPinned }) => [id, isPinned]));
        queryClient.setQueryData<DirectMessage[]>(context.queryKey, old => old?.map(message =>
          previousPinnedStates.has(message.id)
            ? { ...message, isPinned: previousPinnedStates.get(message.id) }
            : message,
        ));
      }
    },
    onSettled: (_data, _error, variables) =>
      queryClient.invalidateQueries({ queryKey: messengerKeys.messages(variables.conversationId) }),
  });
}

export function useToggleMessageReaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, conversationId, emoji }: {
      messageId: string;
      conversationId: string;
      emoji: string;
    }) => toggleMessageReaction(messageId, emoji),
    onMutate: async ({ messageId, conversationId, emoji }) => {
      const queryKey = messengerKeys.messages(conversationId);
      await queryClient.cancelQueries({ queryKey, exact: true });
      const previousMessages = queryClient.getQueryData<DirectMessage[]>(queryKey);
      queryClient.setQueryData<DirectMessage[]>(queryKey, old => old?.map(message => {
        if (message.id !== messageId) return message;
        const reactions = message.reactions ?? [];
        const existing = reactions.find(reaction => reaction.emoji === emoji);
        if (existing?.reactedByMe) {
          return {
            ...message,
            reactions: reactions
              .map(reaction => reaction.emoji === emoji
                ? { ...reaction, count: reaction.count - 1, reactedByMe: false }
                : reaction)
              .filter(reaction => reaction.count > 0),
          };
        }
        return {
          ...message,
          reactions: existing
            ? reactions.map(reaction => reaction.emoji === emoji
              ? { ...reaction, count: reaction.count + 1, reactedByMe: true }
              : reaction)
            : [...reactions, { emoji, count: 1, reactedByMe: true }],
        };
      }));
      return { queryKey, previousMessages };
    },
    onError: (_error, _variables, context) => {
      if (context?.previousMessages) {
        queryClient.setQueryData(context.queryKey, context.previousMessages);
      }
    },
    onSettled: (_data, _error, variables) =>
      queryClient.invalidateQueries({ queryKey: messengerKeys.messages(variables.conversationId) }),
  });
}

export function useCreateChannel(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createChannel,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: messengerKeys.channels(userId) }),
  });
}

export function useJoinChannel(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: joinChannel,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: messengerKeys.channels(userId) }),
  });
}

export function useCreatePost(userId: string, channelId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createPost,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: messengerKeys.posts(channelId) });
      void queryClient.invalidateQueries({ queryKey: messengerKeys.channels(userId) });
    },
  });
}

export function useSendStars(userId: string, channelId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sendStarReaction,
    onSuccess: (balance, variables) => {
      queryClient.setQueryData(messengerKeys.wallet(userId), (old: unknown) => {
        if (!old || typeof old !== 'object') return old;
        return { ...(old as Record<string, unknown>), balance };
      });
      queryClient.setQueryData<ChannelPost[]>(messengerKeys.posts(channelId), (old) => old?.map((post) => (
        post.id === variables.postId
          ? { ...post, myStars: post.myStars + variables.stars, starsTotal: post.starsTotal + variables.stars }
          : post
      )));
      void queryClient.invalidateQueries({ queryKey: messengerKeys.wallet(userId) });
    },
  });
}
