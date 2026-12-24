import { createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type FormEvent, type TouchEvent, type TransitionEvent } from 'react';
import { createPortal } from 'react-dom';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Route, Switch, Router as WouterRouter, Link, useLocation, useParams } from 'wouter';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import { messengerKeys, useChats, useChannels, useCreateChannel, useCreatePost, useGiftInventory, useGifts, useJoinChannel, useMessages, usePosts, usePrivacyPreferences, useProfile, usePurchaseGift, useSaveProfile, useSavePrivacyPreference, useSendGift, useSendMessage, useSendStars, useSetMessagePinned, useStartConversation, useToggleGiftVisibility, useToggleMessageReaction, useTypingStatus, useUserSearch, useWallet } from '@/hooks/use-messenger';
import { usePresence } from '@/hooks/use-presence';
import { useChatReadState } from '@/hooks/use-chat-read-state';
import { useUserPreferences, type ChatAccent, type ChatNameColor, type ChatWallpaper } from '@/hooks/use-user-preferences';
import { defaultPrivacyPreferences, deleteConversation, deleteMessage, forwardMessage, setTypingStatus, uploadGiftAsset, uploadMessagePhoto, type Channel, type ChannelPost, type CollectibleUsernameCard, type Conversation, type DirectMessage, type Gift as GiftData, type GiftInventory, type PrivacyPreferenceKey, type PrivacyVisibility, type Profile } from '@/lib/messenger';
import { apiBlobRequest, apiRequest } from '@/lib/api';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { useForm } from 'react-hook-form';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { ArrowLeft, ArrowRight, AtSign, Bell, BriefcaseBusiness, Camera, Check, CheckCheck, ChevronDown, ChevronRight, CircleUserRound, Compass, Copy, Crown, Database, Forward, Gift, Hash, ImagePlus, Languages, Laptop, LoaderCircle, LockKeyhole, LogOut, MessageCircle, Mic, Moon, MoreVertical, PenLine, Pin, Phone, Plus, Reply, Search, Send, Settings2, Shield, Sparkles, Star, Sun, Trash2, UserRound, Wallet, X } from 'lucide-react';
import { formatDistanceToNow, format, isToday, isYesterday } from 'date-fns';
import { ru } from 'date-fns/locale';
import lottie from 'lottie-web';
import './auth-screen.css';
import './gift-shop.css';

const client = new QueryClient({ defaultOptions: { queries: { staleTime: 12_000, retry: 1, refetchOnWindowFocus: true } } });
const QUICK_REACTIONS = ['🙂', '😄', '🤔', '👏', '🥰', '🎉', '🙌'] as const;
const ALL_REACTIONS = [
  ...QUICK_REACTIONS, '😎', '😁', '😊', '😍', '😘', '🤗', '🤩', '😇', '🥳', '😌', '😋', '😜', '🤪',
  '🤓', '🧐', '😏', '😴', '😮', '😅', '😂', '🤣', '🥲', '😭', '😤', '😡', '🤯', '😱', '😨', '😰',
  '😥', '😓', '🤤', '😷', '🤒', '🤕', '🤢', '🤮', '🤧', '😵', '🥴', '🤠', '🥺', '🤫', '🤭', '🫢',
  '🫣', '🤥', '😶', '😐', '😑', '🙄', '😬', '🤐', '🫡', '🤨', '😈', '👻', '💀', '🤖', '💩', '👽',
  '🎃', '😺', '😸', '😹', '😻', '😼', '😽', '🙀', '😿', '😾', '❤️', '🧡', '💛', '💚', '💙', '💜',
  '🖤', '🤍', '🤎', '💔', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟', '💯', '🔥', '✨', '⭐',
  '🌟', '⚡', '☀️', '🌈', '☕', '🍕', '🍓', '🍰', '🎂', '🍉', '⚽', '🏆', '🎁', '🎈', '🎵', '🎶',
  '🚀', '🌍', '🌸', '🌹', '🌻', '🌺', '🍀', '🌿', '🐱', '🐶', '🐼', '🦊', '🐸', '🦄', '🐻', '🐵',
  '🙈', '🙉', '🙊', '👍', '👎', '👋', '🤝', '🙏', '💪', '✌️', '🤞', '🤟', '🤘', '👌', '🫶', '👐',
  '🫰', '🫵', '🖐️', '✋',
] as const;

function useDismissOnOutside<T extends HTMLElement>(open: boolean, onDismiss: () => void) {
  const elementRef = useRef<T>(null);
  const dismissRef = useRef(onDismiss);

  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !elementRef.current?.contains(event.target)) {
        dismissRef.current();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismissRef.current();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return elementRef;
}

const wallpaperArtwork: Record<ChatWallpaper, string> = {
  default: new URL('./assets/chat-wallpapers/winter.svg', import.meta.url).href,
  blue: new URL('./assets/chat-wallpapers/flowers.svg', import.meta.url).href,
  green: new URL('./assets/chat-wallpapers/night.svg', import.meta.url).href,
  warm: new URL('./assets/chat-wallpapers/doodles.svg', import.meta.url).href,
};
const welcomeArtwork = new URL('./assets/chick.png', import.meta.url).href;
const chatWallpaperOptions: { value: ChatWallpaper; label: string; background: string; previewBackground: string }[] = [
  { value: 'default', label: 'Лес', background: `linear-gradient(145deg, rgba(220,234,248,.68), rgba(225,238,233,.68)), url("${wallpaperArtwork.default}")`, previewBackground: `linear-gradient(145deg, rgba(220,234,248,.14), rgba(225,238,233,.14)), url("${wallpaperArtwork.default}")` },
  { value: 'blue', label: 'Цветы', background: `linear-gradient(145deg, rgba(191,220,244,.68), rgba(200,216,242,.68)), url("${wallpaperArtwork.blue}")`, previewBackground: `linear-gradient(145deg, rgba(191,220,244,.14), rgba(200,216,242,.14)), url("${wallpaperArtwork.blue}")` },
  { value: 'green', label: 'Ночь', background: `linear-gradient(145deg, rgba(197,232,216,.68), rgba(196,227,231,.68)), url("${wallpaperArtwork.green}")`, previewBackground: `linear-gradient(145deg, rgba(197,232,216,.14), rgba(196,227,231,.14)), url("${wallpaperArtwork.green}")` },
  { value: 'warm', label: 'Узоры', background: `linear-gradient(145deg, rgba(241,216,198,.68), rgba(232,212,232,.68)), url("${wallpaperArtwork.warm}")`, previewBackground: `linear-gradient(145deg, rgba(241,216,198,.14), rgba(232,212,232,.14)), url("${wallpaperArtwork.warm}")` },
];
const chatAccentOptions: { value: ChatAccent; label: string; background: string }[] = [
  { value: 'blue', label: 'Синий', background: 'linear-gradient(145deg, #55adf8, #2580d8)' },
  { value: 'violet', label: 'Лиловый', background: 'linear-gradient(145deg, #ae8bfa, #7955d9)' },
  { value: 'green', label: 'Зелёный', background: 'linear-gradient(145deg, #5bc995, #279d75)' },
  { value: 'amber', label: 'Золотой', background: 'linear-gradient(145deg, #f3b65e, #dc8641)' },
];
const chatNameColorOptions: { value: ChatNameColor; label: string; color: string }[] = [
  { value: 'default', label: 'Стандартный', color: '#718097' },
  { value: 'blue', label: 'Голубой', color: '#3390ec' },
  { value: 'violet', label: 'Фиолетовый', color: '#8b65d8' },
  { value: 'green', label: 'Зелёный', color: '#2d9c72' },
  { value: 'rose', label: 'Розовый', color: '#d66082' },
];
const chatWallpaperBackgrounds: Record<ChatWallpaper, string> = {
  default: chatWallpaperOptions[0].background,
  blue: chatWallpaperOptions[1].background,
  green: chatWallpaperOptions[2].background,
  warm: chatWallpaperOptions[3].background,
};
const chatAccentBackgrounds: Record<ChatAccent, string> = {
  blue: 'linear-gradient(145deg, #55adf8, #2580d8)',
  violet: 'linear-gradient(145deg, #ae8bfa, #7955d9)',
  green: 'linear-gradient(145deg, #5bc995, #279d75)',
  amber: 'linear-gradient(145deg, #f3b65e, #dc8641)',
};
const chatNameColors: Record<ChatNameColor, string> = {
  default: 'var(--text)',
  blue: '#3390ec',
  violet: '#8b65d8',
  green: '#2d9c72',
  rose: '#d66082',
};
const dateLabel = (value?: string) => value ? formatDistanceToNow(new Date(value), { addSuffix: true, locale: ru }) : '';
const clock = (value?: string) => value ? format(new Date(value), 'HH:mm') : '';
async function loadAvatarSource(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close?.() };
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Не удалось прочитать изображение.'));
      element.src = url;
    });
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}
async function uploadAvatarImage(file: File): Promise<Profile> {
  if (!file.type.startsWith('image/')) throw new Error('Выберите изображение.');
  const image = await loadAvatarSource(file);
  try {
    const size = 200;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas недоступен.');

    const sourceSize = Math.min(image.width, image.height);
    const sourceX = (image.width - sourceSize) / 2;
    const sourceY = (image.height - sourceSize) / 2;
    context.drawImage(image.source, sourceX, sourceY, sourceSize, sourceSize, 0, 0, size, size);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(value => value ? resolve(value) : reject(new Error('Не удалось обработать изображение.')), 'image/jpeg', 0.7);
    });
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Не удалось прочитать изображение.'));
      reader.readAsDataURL(blob);
    });

    return apiRequest<Profile>('/api/messenger/profile/avatar', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    });
  } finally {
    image.close();
  }
}
const isUserOnline = (lastSeen: Profile['lastSeen']) => {
  if (!lastSeen) return false;
  const difference = Date.now() - new Date(lastSeen).getTime();
  return Number.isFinite(difference) && difference >= 0 && difference < 20_000;
};
const userPresenceLabel = (
  lastSeen: Profile['lastSeen'],
  visibility: Profile['lastSeenVisibility'] = 'everyone',
) => {
  if (visibility === 'nobody') return 'был(а) недавно';
  if (!lastSeen) return 'был(а) недавно';
  const date = new Date(lastSeen);
  if (!Number.isFinite(date.getTime())) return 'был(а) недавно';
  if (isUserOnline(lastSeen)) return 'в сети';
  if (isYesterday(date)) return `был(а) вчера в ${clock(lastSeen)}`;
  if (isToday(date)) return `был(а) в ${clock(lastSeen)}`;
  return `был(а) ${format(date, 'd MMM', { locale: ru }).replace(/\.$/, '')} в ${clock(lastSeen)}`;
};
const initials = (name?: string) => Array.from((name || '?').trim())[0]?.toUpperCase() || '?';
const canSearchUsers = (value: string) => value.length >= 2 || /^\d+$/.test(value);
const messageImageUrls = (message?: Pick<DirectMessage, 'imageUrl' | 'imageUrls'> | null) =>
  message?.imageUrls?.length ? message.imageUrls : message?.imageUrl ? [message.imageUrl] : [];
const profileIdentifier = (profile: Pick<Profile, 'username' | 'publicId'>) => (
  profile.username ? `@${profile.username}` : `ID ${profile.publicId}`
);
function formatPhone(phone?: string) {
  const digits = (phone || '').replace(/\D/g, '');
  const normalized = digits.length === 10 ? `7${digits}` : digits;
  if (/^7\d{10}$/.test(normalized)) {
    return `+7 (${normalized.slice(1, 4)}) ${normalized.slice(4, 7)}-${normalized.slice(7, 9)}-${normalized.slice(9, 11)}`;
  }
  return phone?.trim() || 'Номер не указан';
}
function splitDisplayName(displayName?: string) {
  const normalized = (displayName || '').trim();
  if (!normalized || normalized.toLocaleLowerCase('ru') === 'новый пользователь') {
    return { firstName: '', lastName: '' };
  }
  const parts = normalized.split(/\s+/).filter(Boolean);
  return { firstName: parts.shift() || '', lastName: parts.join(' ') };
}
const avatarPalette = [
  ['#34b8ff', '#635bff'],
  ['#8d68ff', '#d84fb5'],
  ['#32d2ad', '#3389ed'],
  ['#477dff', '#a34ff0'],
  ['#18bdd4', '#5369f4'],
  ['#75d65d', '#27a893'],
  ['#6d8cff', '#37c6df'],
] as const;
function avatarColorIndex(profile?: Pick<Profile, 'id' | 'displayName'>) {
  const seed = profile?.id || profile?.displayName || '?';
  let hash = 2166136261;
  for (const character of seed.toLocaleLowerCase()) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % avatarPalette.length;
}
const channelCountLabel = (count: number) => {
  const lastTwo = count % 100;
  const last = count % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return 'каналов';
  if (last === 1) return 'канал';
  if (last >= 2 && last <= 4) return 'канала';
  return 'каналов';
};
const transactionLabel = (reason: string) => ({
  welcome_bonus: 'Приветственный бонус',
  channel_reaction: 'Отправка звёзд за публикацию',
  admin_grant: 'Начисление от администратора',
}[reason] || 'Операция со звёздами');
const UnreadChatsCountContext = createContext<(count: number) => void>(() => {});
const ConversationsContext = createContext<{
  items: Conversation[];
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}>({ items: [], isLoading: true, isError: false, refetch: () => {} });

function userError(error: unknown, fallback: string, authMode?: 'request-code') {
  const details = typeof error === 'object' && error !== null
    ? error as { message?: unknown; code?: unknown; status?: unknown }
    : {};
  const message = error instanceof Error
    ? error.message
    : typeof details.message === 'string' ? details.message : '';
  const status = typeof details.status === 'number' ? details.status : 0;
  const normalized = message.toLowerCase();
  if (/недостаточно monostars/.test(normalized)) return 'Недостаточно звёзд MonoGram.';
  if (/rate limit|too many attempts/.test(normalized) || status === 429) return 'Слишком много попыток. Подождите немного и попробуйте снова.';
  if (/failed to fetch|network|fetch error|load failed/.test(normalized) || status === 0 || (status >= 502 && status <= 504)) return 'Не удалось подключиться. Проверьте интернет и попробуйте снова.';
  if (status === 404 && authMode === 'request-code') return 'Сервис выдачи демо-кода не найден. Обновите страницу и попробуйте снова.';
  if (status === 401) return 'Сессия завершена. Войдите снова.';
  if (status === 404) return fallback;
  if (/[А-Яа-яЁё]/.test(message)) return message;
  if (status === 409) return fallback;
  return fallback;
}

function Avatar({ profile, size = 'md' }: { profile?: Pick<Profile, 'id' | 'displayName' | 'avatarUrl'>; size?: 'sm' | 'md' | 'lg' }) {
  const [start, end] = avatarPalette[avatarColorIndex(profile)];
  const [imageState, setImageState] = useState<{ src: string; status: 'loaded' | 'error' } | null>(null);
  const avatarUrl = profile?.avatarUrl;
  const currentImageState = imageState && imageState.src === avatarUrl ? imageState.status : null;
  const imageFailed = Boolean(avatarUrl && currentImageState === 'error');
  const imageLoading = Boolean(avatarUrl && !currentImageState);
  return <div
    className={`avatar avatar-${size}${!profile ? ' avatar--loading' : ''}${imageLoading ? ' avatar--image-loading' : ''}`}
    style={{ background: `linear-gradient(145deg, ${start}, ${end})`, color: '#fff' }}
    aria-label={profile?.displayName || 'Профиль'}
    aria-busy={!profile || imageLoading}
  >
    {profile?.displayName && (!avatarUrl || imageFailed || imageLoading) ? initials(profile.displayName) : null}
    {!profile && <span className="avatar__placeholder" aria-hidden="true"/>}
    {avatarUrl && !imageFailed && <img
      key={avatarUrl}
      src={avatarUrl}
      alt=""
      loading="lazy"
      decoding="async"
      onLoad={() => setImageState({ src: avatarUrl, status: 'loaded' })}
      onError={() => setImageState({ src: avatarUrl, status: 'error' })}
      style={{ opacity: currentImageState === 'loaded' ? 1 : 0 }}
    />}
  </div>;
}

const MessageImage = memo(function MessageImage({ src, onOpen, onLoaded }: { src: string; onOpen?: () => void; onLoaded?: () => void }) {
  const [loadedImage, setLoadedImage] = useState<{ src: string; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [visibleSrc, setVisibleSrc] = useState<string | null>(null);
  const placeholderRef = useRef<HTMLSpanElement>(null);

  const shouldLoad = visibleSrc === src;

  useEffect(() => {
    if (shouldLoad) return;
    const placeholder = placeholderRef.current;
    if (!placeholder) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisibleSrc(src);
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisibleSrc(src);
        observer.disconnect();
      }
    }, { rootMargin: '400px' });
    observer.observe(placeholder);
    return () => observer.disconnect();
  }, [shouldLoad, src]);

  useEffect(() => {
    if (!shouldLoad) return;
    const controller = new AbortController();
    let localUrl = '';
    setLoadedImage(null);
    setFailed(false);
    setProgress(null);
    apiBlobRequest(src, controller.signal, setProgress).then(blob => {
      if (controller.signal.aborted) return;
      localUrl = URL.createObjectURL(blob);
      setLoadedImage({ src, url: localUrl });
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [shouldLoad, src]);

  useLayoutEffect(() => {
    if (loadedImage?.src === src) onLoaded?.();
  }, [loadedImage, onLoaded, src]);

  if (failed) return <span className="message-image-error">Не удалось загрузить фото</span>;
  if (loadedImage?.src !== src) {
    if (!shouldLoad) return <span ref={placeholderRef} className="message-image-loading" aria-hidden="true"/>;
    const circumference = 2 * Math.PI * 17;
    const percent = progress === null ? null : Math.round(progress * 100);
    return <span ref={placeholderRef} className="message-image-loading" role="status" aria-label={percent === null ? 'Загрузка фото' : `Загрузка фото: ${percent}%`}>
      <span className={`message-image-progress ${percent === null ? 'message-image-progress--indeterminate' : ''}`}>
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <circle className="message-image-progress__track" cx="20" cy="20" r="17"/>
          <circle
            className="message-image-progress__value"
            cx="20"
            cy="20"
            r="17"
            style={{
              strokeDasharray: percent === null ? '28 107' : circumference,
              strokeDashoffset: circumference * (1 - (progress ?? 0.22)),
            }}
          />
        </svg>
      </span>
    </span>;
  }

  return <button
    type="button"
    className="message-image-button"
    onPointerUp={event => event.stopPropagation()}
    onClick={event => {
      event.stopPropagation();
      onOpen?.();
    }}
    aria-label="Открыть фото на весь экран"
  >
    <img className="message-image" src={loadedImage.url} alt="Фото в сообщении" decoding="async" onError={() => setFailed(true)} />
  </button>;
});

const MessageRow = memo(function MessageRow({
  message,
  mine,
  leaving,
  reactionPending,
  onOpenMenu,
  onReply,
  onReact,
  onOpenViewer,
  onImageLoaded,
  isSavedMessages,
  onToggleGiftVisibility,
  onOpenGift,
}: {
  message: DirectMessage;
  mine: boolean;
  leaving: boolean;
  reactionPending: boolean;
  onOpenMenu: (messageId: string, clientX: number, clientY: number) => void;
  onReply: (messageId: string) => void;
  onReact: (message: DirectMessage, emoji: string) => void;
  onOpenViewer: (sources: string[], initialIndex: number) => void;
  onImageLoaded: () => void;
  isSavedMessages: boolean;
  onToggleGiftVisibility: (inventoryId: string, visible: boolean) => void;
  onOpenGift: (gift: NonNullable<DirectMessage['gift']>) => void;
}) {
  const images = messageImageUrls(message);
  return <div
    className={`message-row ${mine ? 'mine' : ''} ${message.id.startsWith('temp-') ? 'message-row--entering' : ''} ${leaving ? 'message-row--leaving' : ''}`}
    aria-busy={message.id.startsWith('temp-') || undefined}
    id={`message-${message.id}`}
    data-testid={`message-${message.id}`}
    onClick={event => {
      if (event.target === event.currentTarget) onOpenMenu(message.id, event.clientX, event.clientY);
    }}
    onContextMenu={event => { event.preventDefault(); onOpenMenu(message.id, event.clientX, event.clientY); }}
  >
    <div className={message.gift ? 'message-bubble message-bubble--gift' : 'message-bubble'}>
      {message.forwardedFrom && <span className="message-forwarded-label">Переслано от {message.forwardedFrom}</span>}
      {message.replyTo && <button
        type="button"
        className="message-reply-preview"
        onClick={() => onReply(message.replyTo!.id)}
        aria-label={`Перейти к ответу: ${message.replyTo.authorName}`}
      ><b>{message.replyTo.authorName}</b><span>{message.replyTo.content || 'Сообщение'}</span></button>}
      {images.length > 0 && <div className={`message-image-gallery message-image-gallery--${Math.min(images.length, 4)}`}>
        {images.map((src, index) => <MessageImage
          key={src}
          src={src}
          onOpen={() => onOpenViewer(images, index)}
          onLoaded={onImageLoaded}
        />)}
        {images.length > 4 && <span className="message-image-gallery-count">+{images.length - 4}</span>}
      </div>}
      {message.gift && <div
        className="gift-message-card"
        role="button"
        tabIndex={0}
        onClick={() => onOpenGift(message.gift!)}
        onKeyDown={event => {
          if (event.key === 'Enter' || event.key === ' ') onOpenGift(message.gift!);
        }}
      >
        <GiftAsset gift={message.gift}/>
        <b>{message.gift.title}</b>
        <span>{formatDistanceToNow(new Date(message.gift.acquiredAt), { addSuffix: true, locale: ru })} · {message.gift.price} звёзд</span>
        <button
          type="button"
          className="gift-message-card__view"
          onClick={event => {
            event.stopPropagation();
            onOpenGift(message.gift!);
          }}
        >
          Посмотреть
        </button>
        {mine && isSavedMessages && message.gift.inventoryId && <div className="gift-message-card__visibility">
          Подарок {message.gift.visibleInProfile ? 'виден в Вашем профиле.' : 'скрыт из Вашего профиля.'}
          <button
            type="button"
            onClick={event => {
              event.stopPropagation();
              onToggleGiftVisibility(message.gift!.inventoryId, !message.gift!.visibleInProfile);
            }}
          >
            {message.gift.visibleInProfile ? 'Скрыть' : 'Показать'}
          </button>
        </div>}
      </div>}
      {message.content && <p>{message.content}</p>}
      <time>{clock(message.createdAt)} {mine && <Check size={12}/>}</time>
      {Boolean(message.reactions?.length) && <div className="message-reactions">
        {message.reactions?.map(reaction => <button
          type="button"
          key={reaction.emoji}
          className={reaction.reactedByMe ? 'is-reacted' : ''}
          disabled={reactionPending}
          aria-pressed={reaction.reactedByMe}
          aria-label={`${reaction.emoji}, ${reaction.count} реакций`}
          onClick={() => onReact(message, reaction.emoji)}
        >{reaction.emoji}<span key={reaction.count}>{reaction.count}</span></button>)}
      </div>}
    </div>
  </div>;
});

function ImageViewer({ sources, initialIndex, onClose }: { sources: string[]; initialIndex: number; onClose: () => void }) {
  const [index, setIndex] = useState(initialIndex);
  const [loadedImage, setLoadedImage] = useState<{ src: string; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const source = sources[index];
  const gestureStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let localUrl = '';
    setLoadedImage(null);
    setFailed(false);
    apiBlobRequest(source, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      localUrl = URL.createObjectURL(blob);
      setLoadedImage({ src: source, url: localUrl });
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [source]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowLeft') setIndex(current => (current - 1 + sources.length) % sources.length);
      if (event.key === 'ArrowRight') setIndex(current => (current + 1) % sources.length);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose, sources.length]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, []);

  return createPortal(
    <div
      className="message-image-viewer"
      role="dialog"
      aria-modal="true"
      aria-label="Просмотр фото"
      onPointerDown={event => {
        gestureStartRef.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerUp={event => {
        const start = gestureStartRef.current;
        gestureStartRef.current = null;
        if (!start) return;
        const deltaX = event.clientX - start.x;
        const deltaY = event.clientY - start.y;
        if (Math.abs(deltaX) > 54 && Math.abs(deltaX) > Math.abs(deltaY) && sources.length > 1) {
          setIndex(current => deltaX > 0
            ? (current - 1 + sources.length) % sources.length
            : (current + 1) % sources.length);
          return;
        }
        if (Math.abs(deltaY) > 72 && Math.abs(deltaY) > Math.abs(deltaX)) {
          onClose();
          return;
        }
        onClose();
      }}
      onPointerCancel={() => { gestureStartRef.current = null; }}
    >
      <button type="button" className="message-image-viewer-close glass glass-circle" onClick={onClose} aria-label="Закрыть"><X size={22}/></button>
      {failed ? <span className="message-image-viewer-error">Не удалось загрузить фото</span> : loadedImage?.src === source
        ? <img src={loadedImage.url} alt={`Фото ${index + 1} из ${sources.length}`} decoding="async" />
        : <LoaderCircle className="spin" size={28}/>}
    </div>,
    document.body,
  );
}

function AuthScreen() {
  const { requestDemoCode, verifyDemoCode } = useAuth();
  const [phoneDigits, setPhoneDigits] = useState('');
  const [demoCode, setDemoCode] = useState('');
  const [inputCode, setInputCode] = useState('');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [error, setError] = useState('');
  const [codeFeedback, setCodeFeedback] = useState<'idle' | 'error' | 'success'>('idle');
  const [shakeKey, setShakeKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const formattedPhone = `+7 (${phoneDigits.slice(0, 3).padEnd(3, '_')}) ${phoneDigits.slice(3, 6).padEnd(3, '_')}-${phoneDigits.slice(6, 8).padEnd(2, '_')}-${phoneDigits.slice(8, 10).padEnd(2, '_')}`;

  function updatePhone(event: ChangeEvent<HTMLInputElement>) {
    let digits = event.currentTarget.value.replace(/\D/g, '');
    if (digits.startsWith('7') || digits.startsWith('8')) digits = digits.slice(1);
    const inputType = (event.nativeEvent as InputEvent).inputType;
    if (inputType.startsWith('delete') && digits.length >= phoneDigits.length && phoneDigits.length) {
      digits = phoneDigits.slice(0, -1);
    }
    setPhoneDigits(digits.slice(0, 10));
  }

  async function requestCode(event: FormEvent) {
    event.preventDefault();
    if (phoneDigits.length !== 10) return;
    setError('');
    setBusy(true);
    try {
      setDemoCode(await requestDemoCode(`+7${phoneDigits}`));
      setInputCode('');
      setCodeFeedback('idle');
      setStep('code');
    } catch (e) {
      setError(userError(e, 'Не удалось запросить код. Попробуйте ещё раз.', 'request-code'));
    }
    finally { setBusy(false); }
  }

  async function confirmCode(event: FormEvent) {
    event.preventDefault();
    if (inputCode.length !== 5) {
      setCodeFeedback('error');
      setShakeKey(current => current + 1);
      setError('Введите все пять цифр кода.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await verifyDemoCode(`+7${phoneDigits}`, inputCode, async () => {
        setCodeFeedback('success');
        const transitionDelay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 20 : 430;
        await new Promise<void>(resolve => window.setTimeout(resolve, transitionDelay));
      });
    } catch (e) {
      setCodeFeedback('error');
      setShakeKey(current => current + 1);
      setError(userError(e, 'Не удалось подтвердить код. Попробуйте ещё раз.'));
    } finally {
      setBusy(false);
    }
  }

  return <main className={`mono-auth ${codeFeedback === 'success' ? 'mono-auth--success' : ''}`} data-step={step}>
    <div className="mono-auth__grid" aria-hidden="true" />
    <div className="mono-auth__glow mono-auth__glow--top" aria-hidden="true" />
    <div className="mono-auth__glow mono-auth__glow--bottom" aria-hidden="true" />
    <div className="mono-auth__shell">
      <section className="mono-auth__card" aria-labelledby="mono-auth-title">
        <a className="mono-auth__mobile-brand" href="/" aria-label="MonoGram — главная">
          <span className="mono-auth__brand-icon"><MessageCircle size={20} strokeWidth={2.2} /></span>
          <span>MonoGram</span>
        </a>
        <div className="mono-auth__card-meta">
          <span className="mono-auth__eyebrow">{step === 'phone'
            ? 'ВХОД И РЕГИСТРАЦИЯ'
            : 'ПОДТВЕРЖДЕНИЕ НОМЕРА'}</span>
          <span className="mono-auth__secure"><Shield size={14} /> MonoGram Messenger</span>
        </div>
        <header className="mono-auth__intro">
          <h1 id="mono-auth-title">{step === 'phone'
            ? 'Ваш номер телефона'
            : 'Введите код'}</h1>
          <p>{step === 'phone'
            ? 'Пожалуйста, подтвердите код страны и введите номер телефона.'
            : `Код для номера ${formattedPhone}. SMS не отправляется — это демо-вход.`}</p>
        </header>

        {step === 'phone' ? <form className="mono-auth__form" onSubmit={requestCode}>
          <div className="mono-auth__field">
            <label htmlFor="input-phone">Номер телефона</label>
            <div className="mono-auth__control">
              <Phone size={17} aria-hidden="true" />
              <input
                id="input-phone"
                autoComplete="tel"
                aria-label="Номер телефона"
                inputMode="tel"
                value={formattedPhone}
                onChange={updatePhone}
                data-testid="input-phone"
              />
            </div>
          </div>
          {error && <p className="mono-auth__error" role="alert" data-testid="auth-message">{error}</p>}
          <Button className="mono-auth__submit" type="submit" disabled={busy || phoneDigits.length !== 10} data-testid="button-request-code">
            {busy ? <><LoaderCircle className="spin" size={17} /> Подождите</> : <>Далее <ArrowRight size={17} /></>}
          </Button>
          <p className="mono-auth__hint">На этом демо-этапе код появится на экране, SMS не отправляется.</p>
        </form> : <form className="mono-auth__form" onSubmit={confirmCode}>
          <div className="mono-auth__demo-code" role="status" data-testid="demo-code">
            <span>Ваш демо-код</span>
            <strong>{demoCode}</strong>
          </div>
          <div className="mono-auth__field">
            <label htmlFor="input-demo-code">Код из пяти цифр</label>
            <div
              className="mono-auth__otp-frame"
              data-feedback={codeFeedback}
              data-shake={shakeKey % 2}
            >
              <InputOTP
                id="input-demo-code"
                maxLength={5}
                autoFocus
                autoComplete="one-time-code"
                aria-label="Код из пяти цифр"
                aria-invalid={codeFeedback === 'error'}
                inputMode="numeric"
                value={inputCode}
                disabled={busy || codeFeedback === 'success'}
                pasteTransformer={pasted => pasted.replace(/\D/g, '').slice(0, 5)}
                onChange={value => {
                  setInputCode(value.replace(/\D/g, '').slice(0, 5));
                  if (codeFeedback === 'error') setCodeFeedback('idle');
                  if (error) setError('');
                }}
                data-testid="input-demo-code"
                containerClassName="mono-auth__otp"
                className="mono-auth__otp-input"
              >
                <InputOTPGroup className="mono-auth__otp-group">
                  {Array.from({ length: 5 }, (_, index) => (
                    <InputOTPSlot
                      key={index}
                      index={index}
                      className={`mono-auth__otp-slot ${inputCode[index] ? 'mono-auth__otp-slot--filled' : ''}`}
                    />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>
          </div>
          {error && <p className="mono-auth__error" role="alert" data-testid="auth-message">{error}</p>}
          {codeFeedback === 'success' && <p className="mono-auth__success-message" role="status">Код подтверждён. Открываем чаты…</p>}
          <Button className="mono-auth__submit" type="submit" disabled={busy || inputCode.length !== 5} data-testid="button-confirm-code">
            {busy
              ? <><LoaderCircle className="spin" size={17} /> Проверяем</>
              : <>Подтвердить <Check size={17} /></>}
          </Button>
          <button className="mono-auth__back" type="button" onClick={() => { setError(''); setStep('phone'); }} data-testid="button-edit-phone">
            <ArrowLeft size={15} /> Изменить номер
          </button>
        </form>}
        <footer className="mono-auth__foot"><Shield size={15} /><span>Демо-режим: SMS не отправляется</span></footer>
      </section>
    </div>
  </main>;
}

function Navigation({ profile, hidden = false, unreadChatsCount = 0, showUnreadBadge = true }: {
  profile?: Pick<Profile, 'id' | 'displayName' | 'avatarUrl'>;
  hidden?: boolean;
  unreadChatsCount?: number;
  showUnreadBadge?: boolean;
}) {
  const [path] = useLocation();
  const links = [
    { href: '/', label: 'Чаты', testId: 'messages', icon: MessageCircle },
    { href: '/contacts', label: 'Контакты', testId: 'contacts', icon: CircleUserRound },
    { href: '/settings', label: 'Настройки', testId: 'settings', icon: Settings2 },
    { href: '/profile', label: 'Профиль', testId: 'my-profile', icon: UserRound },
  ];
  return <nav className={`mono-tabbar glass glass-capsule ${hidden ? 'mono-tabbar--hidden' : ''}`} aria-label="Главная навигация">
    {links.map(({ href, label, testId, icon: Icon }) => {
      const active = href === '/'
        ? path === '/' || path.startsWith('/chat/')
        : href === '/settings'
          ? path === '/settings' || path.startsWith('/settings/') || path.startsWith('/channels') || path === '/stars'
          : path === href;
      return <Link
        key={href}
        href={href}
        className={`mono-tab ${active ? 'mono-tab--active' : ''}`}
        aria-current={active ? 'page' : undefined}
        data-testid={`link-${testId}`}
      >
        <span className="mono-tab__icon">
          {href === '/profile' ? <Avatar profile={profile} size="sm" /> : <Icon size={26} strokeWidth={2.1} />}
          {href === '/' && showUnreadBadge && unreadChatsCount > 0 && <span className="mono-tab__badge" aria-label={`${unreadChatsCount} непрочитанных чатов`}>
            {unreadChatsCount > 99 ? '99+' : unreadChatsCount}
          </span>}
        </span>
        <span className="mono-tab__label">{label}</span>
      </Link>;
    })}
  </nav>;
}

function AppShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [path, setPath] = useLocation();
  const [unreadChatsCount, setUnreadChatsCount] = useState(0);
  const profileQuery = useProfile(user?.id || '');
  const chatsQuery = useChats(user?.id || '');
  const privacyQuery = usePrivacyPreferences(user?.id || '');
  const { preferences } = useUserPreferences(user?.id || '');
  useLayoutEffect(() => {
    if (preferences.theme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.dataset.theme = preferences.theme;
  }, [preferences.theme]);
  usePresence(
    user?.id,
    preferences.showOnlineStatus && privacyQuery.data?.lastSeen !== 'nobody',
  );
  const lastMessagesRef = useRef<{ userId: string; ids: Map<string, string> } | null>(null);
  const profile = profileQuery.data;
  const inConversation = path.startsWith('/chat/');
  useEffect(() => {
    if (!user?.id || !chatsQuery.data) {
      lastMessagesRef.current = null;
      return;
    }
    const currentIds = new Map(chatsQuery.data
      .filter(chat => chat.lastMessage)
      .map(chat => [chat.id, chat.lastMessage!.id]));
    const previous = lastMessagesRef.current;
    lastMessagesRef.current = { userId: user.id, ids: currentIds };
    if (!previous || previous.userId !== user.id || !preferences.desktopNotifications) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    for (const chat of chatsQuery.data) {
      const message = chat.lastMessage;
      if (!message || message.authorId === user.id || previous.ids.get(chat.id) === message.id) continue;
      const chatIsOpen = path === `/chat/${encodeURIComponent(chat.id)}`;
      if (chatIsOpen && !document.hidden) continue;
      if (!document.hidden && document.hasFocus()) continue;
      const body = preferences.showNotificationText
        ? message.content || (messageImageUrls(message).length ? 'Отправил(а) фото' : 'Новое сообщение')
        : 'Новое сообщение';
      const notification = new Notification(chat.person.displayName, { body, tag: `monogram-chat-${chat.id}` });
      notification.onclick = () => {
        window.focus();
        setPath(`/chat/${encodeURIComponent(chat.id)}`);
        notification.close();
      };
    }
  }, [chatsQuery.data, path, preferences.desktopNotifications, preferences.showNotificationText, setPath, user?.id]);
  return <UnreadChatsCountContext.Provider value={setUnreadChatsCount}>
    <ConversationsContext.Provider value={{
      items: chatsQuery.data || [],
      isLoading: chatsQuery.isLoading,
      isError: chatsQuery.isError,
      refetch: () => { void chatsQuery.refetch(); },
    }}>
    <div className={`workspace ${inConversation ? 'workspace--chat-open' : ''}`} style={{
      '--chat-message-size': `${preferences.chatMessageSize}px`,
      '--chat-wallpaper': chatWallpaperBackgrounds[preferences.chatWallpaper],
      '--chat-outgoing-bubble': chatAccentBackgrounds[preferences.chatAccent],
      '--chat-name-color': preferences.chatNameColor === 'default' ? 'var(--text)' : chatNameColors[preferences.chatNameColor],
    } as CSSProperties}>
      <div className="workspace-main">{children}</div>
      <Navigation profile={profile} hidden={inConversation || path === '/profile/edit' || path === '/profile/username' || path === '/gifts'} unreadChatsCount={unreadChatsCount} showUnreadBadge={preferences.showUnreadBadge} />
    </div>
    </ConversationsContext.Provider>
  </UnreadChatsCountContext.Provider>;
}

function ChatWorkspace() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [path, setPath] = useLocation();
  const [search, setSearch] = useState('');
  const [searchHidden, setSearchHidden] = useState(false);
  const conversationListRef = useRef<HTMLDivElement>(null);
  const conversationScrollRef = useRef({
    top: 0,
    frame: null as number | null,
  });
  const searchTransitionScrollTopRef = useRef(0);
  const [showChatMenu, setShowChatMenu] = useState(false);
  const [showConversationDetails, setShowConversationDetails] = useState(false);
  const chatMenuRef = useDismissOnOutside<HTMLDivElement>(showChatMenu, () => setShowChatMenu(false));
  const conversationDetailsRef = useDismissOnOutside<HTMLElement>(showConversationDetails, () => setShowConversationDetails(false));
  const [messageMenuId, setMessageMenuId] = useState<string | null>(null);
  const [messageMenuPosition, setMessageMenuPosition] = useState({ left: 12, top: 12 });
  const [showAllReactions, setShowAllReactions] = useState(false);
  const messageMenuRef = useRef<HTMLDivElement>(null);
  const ignoreNextMessageRowClickRef = useRef(false);
  const [replyTarget, setReplyTarget] = useState<DirectMessage | null>(null);
  const [forwardTarget, setForwardTarget] = useState<DirectMessage | null>(null);
  const [forwardSearch, setForwardSearch] = useState('');
  const [forwardError, setForwardError] = useState('');
  const [forwardingToId, setForwardingToId] = useState('');
  const forwardSheetRef = useRef<HTMLElement>(null);
  const [confirmDelete, setConfirmDelete] = useState<'chat' | 'message' | null>(null);
  const [deleteMessageTarget, setDeleteMessageTarget] = useState<DirectMessage | null>(null);
  const [leavingMessageIds, setLeavingMessageIds] = useState<Set<string>>(() => new Set());
  const [username, setUsername] = useState('');
  const [newChat, setNewChat] = useState(false);
  const [giftSendOpen, setGiftSendOpen] = useState(false);
  const [giftView, setGiftView] = useState<DirectMessage['gift'] | null>(null);
  const [startError, setStartError] = useState('');
  const [pendingConversation, setPendingConversation] = useState<Conversation | null>(null);
  const id = path.startsWith('/chat/') ? decodeURIComponent(path.slice(6)) : '';
  const messagesQuery = useMessages(id, user?.id || '');
  const typingQuery = useTypingStatus(id, user?.id || '');
  const profileQuery = useProfile(user?.id || '');
  const { preferences, updatePreference } = useUserPreferences(user?.id || '');
  const [systemPrefersDark, setSystemPrefersDark] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  useEffect(() => {
    const colorScheme = window.matchMedia('(prefers-color-scheme: dark)');
    const updateSystemTheme = () => setSystemPrefersDark(colorScheme.matches);
    colorScheme.addEventListener('change', updateSystemTheme);
    return () => colorScheme.removeEventListener('change', updateSystemTheme);
  }, []);
  const isDarkTheme = preferences.theme === 'dark'
    || (preferences.theme === 'system' && systemPrefersDark);
  const chatsState = useContext(ConversationsContext);
  const chats = chatsState.items;
  const peerIsTyping = Boolean(
    typingQuery.data?.isTyping && Date.now() - typingQuery.dataUpdatedAt < 3_500,
  );
  const current = chats.find(c => c.id === id)
    || (pendingConversation?.id === id ? pendingConversation : undefined);
  useEffect(() => {
    if (pendingConversation && chats.some(chat => chat.id === pendingConversation.id)) {
      setPendingConversation(null);
    }
  }, [chats, pendingConversation]);
  const sendMessage = useSendMessage(user?.id || '');
  const setMessagePinned = useSetMessagePinned();
  const toggleReaction = useToggleMessageReaction();
  const toggleGiftVisibility = useToggleGiftVisibility(user?.id || '');
  const startConversation = useStartConversation(user?.id || '');
  const [draft, setDraft] = useState('');
  const [pendingImages, setPendingImages] = useState<{ file: File; preview: string; uploadedPath?: string }[]>([]);
  const [viewerImages, setViewerImages] = useState<{ sources: string[]; initialIndex: number } | null>(null);
  const pendingImagesRef = useRef(pendingImages);
  pendingImagesRef.current = pendingImages;
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState('');
  const [errorCanRetrySend, setErrorCanRetrySend] = useState(false);
  const setUnreadChatsCount = useContext(UnreadChatsCountContext);
  const { markRead, unreadCountFor } = useChatReadState(user?.id || '');
  const messageAreaRef = useRef<HTMLDivElement>(null);
  const messageThreadRef = useRef<HTMLDivElement>(null);
  const hasInitialMessageScrollRef = useRef(false);
  const shouldStickToBottomRef = useRef(true);
  const previousMessageCountRef = useRef(0);
  const scrollFrameRef = useRef<number | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const composerInputRef = useRef<HTMLTextAreaElement>(null);
  const typingIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingActiveRef = useRef(false);
  const typingLastSentAtRef = useRef(0);
  const typingRequestsRef = useRef<Promise<void>>(Promise.resolve());
  const searchUsers = useUserSearch(username.replace(/^@/, ''), user?.id || '');
  const exactSearchPerson = searchUsers.data?.find(person => (
    person.username?.toLocaleLowerCase('ru') === username.trim().replace(/^@/, '').toLocaleLowerCase('ru')
    || person.publicId === username.trim()
  ));
  const normalizedChatSearch = search.trim().toLocaleLowerCase('ru').replace(/^@+/, '');
  const chatSearchReady = canSearchUsers(normalizedChatSearch);
  const chatUserSearch = useUserSearch(normalizedChatSearch, user?.id || '');
  const chatUserResults = useMemo(() => {
    const existingUserIds = new Set(chats.map(chat => chat.person.id));
    return (chatUserSearch.data || []).filter(person => !existingUserIds.has(person.id));
  }, [chats, chatUserSearch.data]);
  const filtered = useMemo(() => chats.filter(c => (
    `${c.person.displayName} ${c.person.username || ''} ${c.person.publicId} ${c.lastMessage?.content || ''}`
      .toLocaleLowerCase('ru')
      .includes(normalizedChatSearch)
  )), [chats, normalizedChatSearch]);
  const unreadChatsCount = chats.filter(chat => unreadCountFor(chat) > 0).length;
  const messages = messagesQuery.data || [];
  const selectedMenuMessage = messages.find(message => message.id === messageMenuId);
  const pinnedMessage = [...messages].reverse().find(message => message.isPinned);
  useEffect(() => {
    setDraft('');
    setError('');
    setErrorCanRetrySend(false);
    pendingImagesRef.current.forEach(image => URL.revokeObjectURL(image.preview));
    setPendingImages([]);
    setReplyTarget(null);
    setMessageMenuId(null);
    setForwardTarget(null);
    setViewerImages(null);
    setSearchHidden(false);
    hasInitialMessageScrollRef.current = false;
    shouldStickToBottomRef.current = true;
    previousMessageCountRef.current = 0;
  }, [id]);
  useEffect(() => {
    if (search) setSearchHidden(false);
    conversationScrollRef.current.top = conversationListRef.current?.scrollTop ?? 0;
  }, [search]);
  useLayoutEffect(() => {
    const element = conversationListRef.current;
    if (!element) return;
    element.scrollTop = searchTransitionScrollTopRef.current;
  }, [searchHidden]);
  useEffect(() => () => {
    if (conversationScrollRef.current.frame !== null) cancelAnimationFrame(conversationScrollRef.current.frame);
  }, []);

  const handleOpenViewer = useCallback((sources: string[], initialIndex: number) => {
    setViewerImages({ sources, initialIndex });
  }, []);
  function queueTypingStatus(conversationId: string, isTyping: boolean) {
    const request = typingRequestsRef.current
      .catch(() => undefined)
      .then(() => setTypingStatus(conversationId, isTyping));
    typingRequestsRef.current = request.catch(cause => {
      console.warn('Не удалось обновить статус набора текста.', cause);
    });
  }
  function stopTyping(conversationId = id, typingUserId = user?.id) {
    if (typingIdleTimerRef.current) clearTimeout(typingIdleTimerRef.current);
    typingIdleTimerRef.current = null;
    if (!typingActiveRef.current) return;
    typingActiveRef.current = false;
    typingLastSentAtRef.current = 0;
    if (conversationId && typingUserId) queueTypingStatus(conversationId, false);
  }
  function updateDraft(value: string) {
    setDraft(value);
    if (!value.trim() || !id || !user?.id) {
      stopTyping();
      return;
    }

    const now = Date.now();
    if (!typingActiveRef.current || now - typingLastSentAtRef.current >= 1_200) {
      typingActiveRef.current = true;
      typingLastSentAtRef.current = now;
      queueTypingStatus(id, true);
    }
    if (typingIdleTimerRef.current) clearTimeout(typingIdleTimerRef.current);
    typingIdleTimerRef.current = setTimeout(() => stopTyping(), 1_800);
  }
  useEffect(() => {
    const conversationId = id;
    const typingUserId = user?.id;
    return () => {
      if (typingIdleTimerRef.current) clearTimeout(typingIdleTimerRef.current);
      typingIdleTimerRef.current = null;
      if (typingActiveRef.current && conversationId && typingUserId) {
        typingActiveRef.current = false;
        typingLastSentAtRef.current = 0;
        queueTypingStatus(conversationId, false);
      }
    };
  }, [id, user?.id]);
  useEffect(() => {
    return () => pendingImagesRef.current.forEach(image => URL.revokeObjectURL(image.preview));
  }, []);
  const scrollMessagesToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    const messageArea = messageAreaRef.current;
    if (!messageArea) return;
    if (scrollFrameRef.current !== null) cancelAnimationFrame(scrollFrameRef.current);
    scrollFrameRef.current = requestAnimationFrame(() => {
      scrollFrameRef.current = null;
      if (behavior === 'auto') messageArea.scrollTop = messageArea.scrollHeight;
      else messageArea.scrollTo({ top: messageArea.scrollHeight, behavior });
    });
  }, []);
  const handleMessageImageLoaded = useCallback(() => {
    if (hasInitialMessageScrollRef.current && shouldStickToBottomRef.current) {
      scrollMessagesToBottom('auto');
    }
  }, [scrollMessagesToBottom]);

  const handleOpenMessageMenu = useCallback((messageId: string, clientX: number, clientY: number) => {
    if (ignoreNextMessageRowClickRef.current) {
      ignoreNextMessageRowClickRef.current = false;
      return;
    }
    openMessageMenu(messageId, clientX, clientY);
  }, []);

  const handleConversationScroll = useCallback(() => {
    const element = conversationListRef.current;
    if (!element || search) return;
    if (conversationScrollRef.current.frame !== null) cancelAnimationFrame(conversationScrollRef.current.frame);
    conversationScrollRef.current.frame = requestAnimationFrame(() => {
      conversationScrollRef.current.frame = null;
      const previousTop = conversationScrollRef.current.top;
      const currentTop = element.scrollTop;
      const delta = currentTop - previousTop;
      conversationScrollRef.current.top = currentTop;
      if (currentTop <= 0) {
        searchTransitionScrollTopRef.current = currentTop;
        setSearchHidden(false);
        return;
      }
      if (delta > 0) {
        searchTransitionScrollTopRef.current = currentTop;
        setSearchHidden(true);
      }
    });
  }, [search]);

  useLayoutEffect(() => {
    if (!id || messagesQuery.isLoading || !messagesQuery.data) return;
    const messageCount = messagesQuery.data.length;
    const firstRender = !hasInitialMessageScrollRef.current;
    const hasNewMessages = messageCount > previousMessageCountRef.current;
    previousMessageCountRef.current = messageCount;
    if (firstRender || hasNewMessages && shouldStickToBottomRef.current) {
      const messageArea = messageAreaRef.current;
      if (messageArea) messageArea.scrollTop = messageArea.scrollHeight;
      scrollMessagesToBottom(firstRender ? 'auto' : 'smooth');
      hasInitialMessageScrollRef.current = true;
    }
  }, [id, messagesQuery.data, messagesQuery.isLoading, scrollMessagesToBottom]);

  useLayoutEffect(() => {
    if (!id || messagesQuery.isLoading || !messagesQuery.data) return;
    const messageArea = messageAreaRef.current;
    const messageThread = messageThreadRef.current;
    if (!messageArea || !messageThread) return;

    const keepAtBottom = !hasInitialMessageScrollRef.current || shouldStickToBottomRef.current;
    if (!keepAtBottom) return;

    messageArea.scrollTop = messageArea.scrollHeight;
    const observer = new ResizeObserver(() => {
      if (!hasInitialMessageScrollRef.current || shouldStickToBottomRef.current) {
        messageArea.scrollTop = messageArea.scrollHeight;
      }
    });
    observer.observe(messageThread);
    return () => observer.disconnect();
  }, [id, messagesQuery.isLoading, messages.length, pinnedMessage?.id]);

  useEffect(() => () => {
    if (scrollFrameRef.current !== null) cancelAnimationFrame(scrollFrameRef.current);
  }, []);
  useEffect(() => { setUnreadChatsCount(unreadChatsCount); }, [setUnreadChatsCount, unreadChatsCount]);
  useEffect(() => {
    if (id && current?.lastMessage) markRead(id);
  }, [id, current?.lastMessage?.id, markRead]);
  async function send(e?: FormEvent) {
    e?.preventDefault();
    if (!user || !id || (!draft.trim() && pendingImages.length === 0) || sendMessage.isPending || uploadingImage) return;
    stopTyping();
    setError('');
    setErrorCanRetrySend(false);
    const previewsToRevoke = pendingImages.map(image => image.preview);
    try {
      let imagePaths: string[] | undefined;
      if (pendingImages.length) {
        setUploadingImage(true);
        imagePaths = await Promise.all(pendingImages.map(async image => {
          if (image.uploadedPath) return image.uploadedPath;
          const uploadedPath = await uploadMessagePhoto(image.file);
          setPendingImages(current => current.map(item =>
            item.file === image.file ? { ...item, uploadedPath } : item,
          ));
          return uploadedPath;
        }));
      }
      await sendMessage.mutateAsync({
        conversationId: id,
        authorId: user.id,
        content: draft.trim(),
        imagePaths,
        optimisticImageUrls: pendingImages.map(image => image.preview),
        replyToMessageId: replyTarget?.id,
      });
      setDraft('');
      setPendingImages([]);
      setReplyTarget(null);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
    catch (e) {
      setError(userError(e, 'Не удалось отправить сообщение.'));
      setErrorCanRetrySend(true);
    }
    finally {
      previewsToRevoke.forEach(preview => URL.revokeObjectURL(preview));
      setUploadingImage(false);
    }
  }
  function selectImage(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (!files.length) return;
    if (files.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
      setError('Выберите фото JPG, PNG или WebP.');
      return;
    }
    if (files.some(file => file.size > 10 * 1024 * 1024)) {
      setError('Фото должно быть меньше 10 МБ.');
      return;
    }
    if (pendingImages.length + files.length > 10) {
      setError('Можно прикрепить до 10 фото за раз.');
      return;
    }
    setError('');
    setPendingImages(current => [
      ...current,
      ...files.map(file => ({ file, preview: URL.createObjectURL(file) })),
    ]);
  }
  function removePendingImage(preview: string) {
    URL.revokeObjectURL(preview);
    setPendingImages(current => current.filter(image => image.preview !== preview));
  }
  async function beginChat(value = username, person?: Profile) {
    setStartError('');
    try {
      const conversationId = await startConversation.mutateAsync(value.trim().replace(/^@/, ''));
      setPendingConversation(person ? { id: conversationId, person, lastMessage: null } : null);
      setNewChat(false);
      setUsername('');
      setSearch('');
      setPath(`/chat/${encodeURIComponent(conversationId)}`);
    }
    catch (e) { setStartError(userError(e, 'Не удалось начать переписку.')); }
  }
  const forwardChats = chats.filter(chat => (
    chat.id !== id
    && `${chat.person.displayName} ${chat.person.username || ''} ${chat.person.publicId}`
      .toLocaleLowerCase('ru')
      .includes(forwardSearch.trim().toLocaleLowerCase('ru').replace(/^@+/, ''))
  ));
  useEffect(() => {
    if (!forwardTarget) return;
    const handleForwardDialogKeys = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !forwardingToId) {
        setForwardTarget(null);
        setForwardSearch('');
        setForwardError('');
        return;
      }
      if (event.key === 'Tab') {
        const focusable = forwardSheetRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled)',
        );
        if (!focusable?.length) {
          event.preventDefault();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', handleForwardDialogKeys);
    return () => document.removeEventListener('keydown', handleForwardDialogKeys);
  }, [forwardTarget, forwardingToId]);
  const scrollToMessage = useCallback((messageId: string) => {
    const messageArea = messageAreaRef.current;
    const messageElement = document.getElementById(`message-${messageId}`);
    if (!messageArea || !messageElement) return;
    const areaRect = messageArea.getBoundingClientRect();
    const messageRect = messageElement.getBoundingClientRect();
    const messageTop = messageArea.scrollTop + messageRect.top - areaRect.top;
    messageArea.scrollTo({
      top: messageTop - (messageArea.clientHeight - messageRect.height) / 2,
      behavior: 'smooth',
    });
  }, []);
  useEffect(() => {
    if (!messageMenuId) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || messageMenuRef.current?.contains(event.target)) return;
      ignoreNextMessageRowClickRef.current = event.target instanceof Element
        && Boolean(event.target.closest('.message-row'));
      setMessageMenuId(null);
      setShowAllReactions(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        ignoreNextMessageRowClickRef.current = false;
        setMessageMenuId(null);
        setShowAllReactions(false);
      }
    };
    const closeOnScroll = () => {
      setMessageMenuId(null);
      setShowAllReactions(false);
    };
    const messageArea = messageAreaRef.current;
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    messageArea?.addEventListener('scroll', closeOnScroll, { passive: true });
    window.addEventListener('resize', closeOnScroll);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      messageArea?.removeEventListener('scroll', closeOnScroll);
      window.removeEventListener('resize', closeOnScroll);
    };
  }, [messageMenuId]);
  useEffect(() => {
    if (!confirmDelete) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setConfirmDelete(null);
        setDeleteMessageTarget(null);
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [confirmDelete]);
  useLayoutEffect(() => {
    const panel = messageMenuRef.current;
    if (!panel) return;
    const left = Math.max(12, Math.min(messageMenuPosition.left, window.innerWidth - panel.offsetWidth - 12));
    const top = Math.max(12, Math.min(messageMenuPosition.top, window.innerHeight - panel.offsetHeight - 12));
    if (left !== messageMenuPosition.left || top !== messageMenuPosition.top) {
      setMessageMenuPosition({ left, top });
    }
  }, [messageMenuId, showAllReactions]);
  const openMessageMenu = useCallback((messageId: string, clientX: number, clientY: number) => {
    const panelWidth = Math.min(300, window.innerWidth - 24);
    const left = Math.max(12, Math.min(clientX - panelWidth / 2, window.innerWidth - panelWidth - 12));
    const top = Math.max(12, Math.min(clientY - 180, window.innerHeight - 300));
    ignoreNextMessageRowClickRef.current = false;
    setMessageMenuPosition({ left, top: Math.max(12, top) });
    setMessageMenuId(messageId);
    setShowAllReactions(false);
  }, []);
  function closeMessageMenu() {
    setMessageMenuId(null);
    setShowAllReactions(false);
  }
  const reactToMessage = useCallback(async (message: DirectMessage, emoji: string) => {
    closeMessageMenu();
    try {
      await toggleReaction.mutateAsync({
        messageId: message.id,
        conversationId: message.conversationId,
        emoji,
      });
    } catch (cause) {
      setError(userError(cause, 'Не удалось добавить реакцию.'));
      setErrorCanRetrySend(false);
    }
  }, [toggleReaction]);
  const handleReactToMessage = useCallback((target: DirectMessage, emoji: string) => {
    void reactToMessage(target, emoji);
  }, [reactToMessage]);
  async function pinMessage(message: DirectMessage) {
    closeMessageMenu();
    try {
      await setMessagePinned.mutateAsync({
        messageId: message.id,
        conversationId: message.conversationId,
        isPinned: !message.isPinned,
      });
    } catch (cause) {
      setError(userError(cause, 'Не удалось изменить закрепление сообщения.'));
      setErrorCanRetrySend(false);
    }
  }
  async function copyMessage(message: DirectMessage) {
    closeMessageMenu();
    try {
      if (!message.content.trim()) throw new Error('В сообщении нет текста для копирования.');
      if (!navigator.clipboard?.writeText) throw new Error('Копирование недоступно в этом браузере.');
      await navigator.clipboard.writeText(message.content);
    } catch (cause) {
      setError(userError(cause, 'Не удалось скопировать сообщение.'));
      setErrorCanRetrySend(false);
    }
  }
  async function confirmDeletion() {
    const action = confirmDelete;
    setConfirmDelete(null);
    if (action === 'chat') {
      try {
        await deleteConversation(id);
        await queryClient.invalidateQueries({ queryKey: messengerKeys.chats(user?.id || '') });
        setPath('/');
      } catch (cause) {
        setError(userError(cause, 'Не удалось удалить переписку.'));
        setErrorCanRetrySend(false);
      }
    } else if (action === 'message' && deleteMessageTarget) {
      const target = deleteMessageTarget;
      setLeavingMessageIds(previous => new Set(previous).add(target.id));
      try {
        await Promise.all([
          deleteMessage(target.id),
          new Promise(resolve => setTimeout(resolve, 220)),
        ]);
        queryClient.setQueryData<DirectMessage[]>(messengerKeys.messages(target.conversationId), old =>
          old?.filter(message => message.id !== target.id),
        );
        await queryClient.invalidateQueries({ queryKey: messengerKeys.chats(user?.id || '') });
      } catch (cause) {
        setLeavingMessageIds(previous => {
          const next = new Set(previous);
          next.delete(target.id);
          return next;
        });
        void queryClient.invalidateQueries({ queryKey: messengerKeys.messages(target.conversationId) });
        setError(userError(cause, 'Не удалось удалить сообщение.'));
        setErrorCanRetrySend(false);
      } finally {
        setLeavingMessageIds(previous => {
          const next = new Set(previous);
          next.delete(target.id);
          return next;
        });
        setDeleteMessageTarget(null);
      }
    }
  }
  async function sendForward(targetConversationId: string) {
    if (!forwardTarget || forwardingToId) return;
    setForwardingToId(targetConversationId);
    try {
      await forwardMessage(forwardTarget.id, targetConversationId);
      setForwardTarget(null);
      setForwardSearch('');
      setForwardError('');
      setPath(`/chat/${encodeURIComponent(targetConversationId)}`);
      void queryClient.invalidateQueries({ queryKey: messengerKeys.chats(user?.id || '') });
      void queryClient.invalidateQueries({ queryKey: messengerKeys.messages(targetConversationId) });
    } catch (cause) {
      setForwardError(userError(cause, 'Не удалось переслать сообщение.'));
    } finally {
      setForwardingToId('');
    }
  }
  return <div className={`chat-layout ${id ? 'chat-open' : ''}`}>
    <aside className="chat-sidebar">
      <div className="chat-sidebar-top">
        <header className="chat-sidebar-head">
          <h1>Чаты</h1>
          <div className="chat-header-actions" ref={chatMenuRef}>
            <button
              className="chat-menu-button glass glass-circle"
              type="button"
              onClick={() => {
                setSearchHidden(false);
                requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[data-testid="input-chat-search"]')?.focus());
              }}
              aria-label="Поиск чатов"
              title="Поиск чатов"
              data-testid="button-chat-search"
            >
              <Search size={21}/>
            </button>
            <button
              className="chat-menu-button glass glass-circle"
              type="button"
              onClick={() => setShowChatMenu(value => !value)}
              title="Меню чатов"
              aria-label="Меню чатов"
              aria-expanded={showChatMenu}
              data-testid="button-chat-menu"
            >
              <MoreVertical size={22} />
            </button>
            {showChatMenu && <div className="chat-header-menu" role="menu">
              <button role="menuitem" onClick={() => { setNewChat(true); setShowChatMenu(false); }}>
                <PenLine size={16} /> Новая переписка
              </button>
              <button role="menuitem" onClick={() => { setPath('/contacts'); setShowChatMenu(false); }}>
                <CircleUserRound size={16} /> Контакты
              </button>
              <button role="menuitem" onClick={() => { setPath('/settings'); setShowChatMenu(false); }}>
                <Settings2 size={16} /> Настройки
              </button>
              <button
                role="menuitemcheckbox"
                aria-checked={isDarkTheme}
                onClick={() => {
                  updatePreference('theme', isDarkTheme ? 'light' : 'dark');
                  setShowChatMenu(false);
                }}
                data-testid="menu-toggle-dark-theme"
              >
                {isDarkTheme ? <Sun size={16} /> : <Moon size={16} />}
                {isDarkTheme ? 'Светлая тема' : 'Тёмная тема'}
              </button>
            </div>}
          </div>
        </header>
        <div className={`chat-search-shell${searchHidden ? ' chat-search-shell--hidden' : ''}`}>
          <div className="search-control chat-search glass-surface">
            <Search size={17} aria-hidden="true" />
            <input aria-label="Поиск чатов и пользователей" value={search} onChange={e => { setSearch(e.target.value); setStartError(''); }} placeholder="Поиск чатов" data-testid="input-chat-search" />
            {search && <button onClick={() => setSearch('')} aria-label="Очистить поиск"><X size={16} /></button>}
          </div>
        </div>
      </div>
      <div className="conversation-list" ref={conversationListRef} onScroll={handleConversationScroll}>
        {chatsState.isLoading ? <div className="list-skeleton">{[1,2,3,4].map(i => <div className="skeleton-chat" key={i}><i/><span/><b/></div>)}</div> : chatsState.isError ? <StateBlock title="Не удалось загрузить сообщения" detail="Проверьте подключение и попробуйте снова." action="Повторить" onAction={chatsState.refetch} /> : <>
          {startError && !newChat && <StateBlock title="Не удалось начать переписку" detail={startError} />}
          {filtered.map((chat: Conversation) => {
            const unreadCount = unreadCountFor(chat);
            const lastMessage = chat.lastMessage;
            const isOwnMessage = lastMessage?.authorId === user?.id;
            const isRead = lastMessage?.isRead === true || Boolean(lastMessage?.readAt);
            return <button className={`conversation-row ${id === chat.id ? 'row-selected' : ''}`} key={chat.id} onClick={() => { markRead(chat.id); setPath(`/chat/${encodeURIComponent(chat.id)}`); }} data-testid={`conversation-${chat.id}`}>
              <span className="conversation-avatar">
                <Avatar profile={chat.person} />
                {isUserOnline(chat.person.lastSeen) && <span className="presence-dot" aria-label="В сети" title="В сети" />}
              </span>
              <span className="conversation-row-copy">
                <span className="row-title"><span className="row-name">{chat.person.displayName}</span><time>{clock(lastMessage?.createdAt)}</time></span>
                <span className="row-bottom">
                  <span className="row-preview">
                    {isOwnMessage && (isRead
                      ? <CheckCheck size={16} className="row-read-check" aria-label="Прочитано" />
                      : <Check size={14} className="row-sent-check" aria-label="Отправлено" />)}
                    <span className="row-preview-text">{lastMessage
                      ? preferences.showMessagePreviews
                        ? `${isOwnMessage ? 'Вы: ' : ''}${lastMessage.content || (messageImageUrls(lastMessage).length ? 'Фото' : '')}`
                        : `${isOwnMessage ? 'Вы: ' : ''}${messageImageUrls(lastMessage).length ? 'Новое фото' : 'Новое сообщение'}`
                      : 'Сообщений пока нет'}</span>
                  </span>
                  {unreadCount > 0 && <span className="conversation-unread" aria-label={`${unreadCount} непрочитанных`}>
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>}
                </span>
              </span>
            </button>;
          })}
          {chatSearchReady && chatUserSearch.isLoading && filtered.length === 0 && <div className="list-skeleton">{[1,2].map(i => <div className="skeleton-chat" key={`search-${i}`}><i/><span/><b/></div>)}</div>}
          {chatSearchReady && chatUserSearch.isError && <StateBlock title="Поиск пользователей недоступен" detail="Проверьте подключение и попробуйте снова." action="Повторить" onAction={() => { void chatUserSearch.refetch(); }} />}
          {chatUserResults.map(person => <button
            type="button"
            className="conversation-row"
            key={`user-${person.id}`}
            onClick={() => void beginChat(person.username || person.publicId, person)}
            disabled={startConversation.isPending}
            data-testid={`chat-search-user-${person.id}`}
          >
            <Avatar profile={person} />
            <span className="conversation-row-copy">
              <span className="row-title"><span className="row-name">{person.displayName}</span></span>
              <span className="row-bottom">
                <span className="row-preview"><span className="row-preview-text">{profileIdentifier(person)} · Начать переписку</span></span>
              </span>
            </span>
          </button>)}
          {filtered.length === 0 && chatUserResults.length === 0 && !(chatSearchReady && (chatUserSearch.isLoading || chatUserSearch.isError)) && <div className="sidebar-empty">
            {search ? <>
              <div className="empty-mark"><MessageCircle size={19}/></div>
              <b>Ничего не найдено</b>
              <p>Попробуйте другое имя или числовой ID.</p>
            </> : <>
              <img className="welcome-empty-image welcome-empty-image--sidebar" src={welcomeArtwork} alt="Цыпленок в скорлупе"/>
              <b>Добро пожаловать</b>
              <p>Чтобы начать общение, нажмите на значок в правом нижнем углу</p>
            </>}
          </div>}
        </>}
      </div>
    </aside>
    <section className="chat-stage">
      {current ? <>
         <header className="chat-topbar glass-surface" ref={conversationDetailsRef}>
          <button className="mobile-back glass glass-circle" onClick={() => setPath('/')} aria-label="Назад к перепискам" data-testid="button-back-chats"><ArrowLeft size={19}/></button>
          <div className="chat-topbar-center">
            <button type="button" className="chat-top-person" onClick={() => setPath(`/profile/${encodeURIComponent(current.person.id)}/${encodeURIComponent(id)}`)}><b>{current.person.displayName}</b><span className={peerIsTyping ? 'chat-typing-status' : isUserOnline(current.person.lastSeen) ? 'presence-online' : ''}>{peerIsTyping ? 'печатает…' : userPresenceLabel(current.person.lastSeen, current.person.lastSeenVisibility)}</span></button>
          </div>
          <button className="quiet-icon glass glass-circle chat-top-avatar" onClick={() => setPath(`/profile/${encodeURIComponent(current.person.id)}/${encodeURIComponent(id)}`)} aria-label="Открыть профиль собеседника" data-testid="button-conversation-options"><Avatar profile={current.person} size="sm"/></button>
          {showConversationDetails && <div className="conversation-details">
            <b>{current.person.displayName}</b><span>{profileIdentifier(current.person)}</span>
            {current.person.bio && <p>{current.person.bio}</p>}
            <small><Shield size={13}/> Личная переписка</small>
            <button type="button" className="message-delete-chat" onClick={() => { setShowConversationDetails(false); setConfirmDelete('chat'); }}>
              <Trash2 size={16}/> Удалить переписку у обоих
            </button>
          </div>}
         </header>
         {pinnedMessage && <button
           type="button"
           className="message-pinned-bar"
           onClick={() => scrollToMessage(pinnedMessage.id)}
           aria-label="Перейти к закреплённому сообщению"
         >
           <Pin size={16}/>
           <span><b>Закреплённое сообщение</b><small>{pinnedMessage.content || (messageImageUrls(pinnedMessage).length ? 'Фото' : 'Сообщение')}</small></span>
         </button>}
         <div
           className={`message-area${messagesQuery.isLoading ? ' message-area--loading' : ''}`}
           ref={messageAreaRef}
           onScroll={() => {
             const element = messageAreaRef.current;
             if (!element) return;
             shouldStickToBottomRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 96;
           }}
         >
          {messagesQuery.isLoading ? <div className="message-skeleton"><i/><i/><i/></div> : messagesQuery.isError ? <StateBlock title="Не удалось загрузить сообщения" detail="Переписка сохранена. Попробуйте ещё раз." action="Повторить" onAction={() => messagesQuery.refetch()} /> : messages.length === 0 ? <div className="chat-welcome"><span className="welcome-symbol"><MessageCircle size={23}/></span><span className="overline">ЛИЧНАЯ ПЕРЕПИСКА</span><h2>Поздоровайтесь с {current.person.displayName.split(' ')[0]}.</h2><p>Эту переписку видите только вы и собеседник.</p></div> : <div className="message-thread" ref={messageThreadRef}>{messages.map((message: DirectMessage) => <MessageRow
            key={message.id}
            message={message}
            mine={message.authorId === user?.id}
            leaving={leavingMessageIds.has(message.id)}
            reactionPending={toggleReaction.isPending}
            onOpenMenu={handleOpenMessageMenu}
            onReply={scrollToMessage}
            onReact={handleReactToMessage}
            onOpenViewer={handleOpenViewer}
            onImageLoaded={handleMessageImageLoaded}
            isSavedMessages={Boolean(current.isSavedMessages)}
            onToggleGiftVisibility={(inventoryId, visible) => toggleGiftVisibility.mutate({ inventoryId, visible })}
            onOpenGift={gift => setGiftView(gift)}
          />)}</div>}
        </div>
         <form className={`composer ${pendingImages.length ? 'composer--with-image' : ''} ${replyTarget ? 'composer--with-reply' : ''}`} onSubmit={send}>
           {replyTarget && <div className="composer-reply-preview">
             <span><b>Ответ {replyTarget.authorName}</b><small>{replyTarget.content || (messageImageUrls(replyTarget).length ? 'Фото' : 'Сообщение')}</small></span>
             <button type="button" aria-label="Отменить ответ" onClick={() => setReplyTarget(null)}><X size={16}/></button>
           </div>}
           {pendingImages.length > 0 && <div className="composer-image-preview-list">
             {pendingImages.map((image, index) => <div className="composer-image-preview" key={image.preview}>
               <img src={image.preview} alt={`Фото ${index + 1} для отправки`}/>
               <span>{image.file.name}</span>
               <button type="button" aria-label={`Убрать фото ${index + 1}`} onClick={() => removePendingImage(image.preview)}><X size={16}/></button>
             </div>)}
           </div>}
           <div className={`composer-main${current.isSavedMessages ? ' composer-main--with-gift' : ''}`}>
             <input ref={imageInputRef} className="composer-file-input" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={selectImage} aria-label="Выбрать фото"/>
             <button className="composer-attach glass glass-circle" type="button" aria-label="Прикрепить фото" title="Прикрепить фото" onClick={() => imageInputRef.current?.click()} disabled={sendMessage.isPending || uploadingImage} data-testid="button-attach-photo"><ImagePlus size={21}/></button>
             {current.isSavedMessages && <button className="composer-attach glass glass-circle" type="button" aria-label="Отправить подарок" title="Отправить подарок" onClick={() => setGiftSendOpen(true)} data-testid="button-send-gift"><Gift size={21}/></button>}
             <div className="composer-entry">
              <textarea ref={composerInputRef} aria-label="Текст сообщения" value={draft} onChange={e => updateDraft(e.currentTarget.value)} onBlur={() => stopTyping()} onKeyDown={e => { if (preferences.sendMessageOnEnter && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }} placeholder={pendingImages.length ? 'Подпись к фото…' : 'Напишите сообщение…'} maxLength={4000} rows={1} data-testid="input-message" />
              <span className="composer-count">{draft.length ? `${draft.length}/4000` : preferences.sendMessageOnEnter ? 'Ввод — отправить' : 'Ввод — новая строка'}</span>
              <button
                className={`send-circle glass glass-circle ${draft.trim() || pendingImages.length ? 'send-circle--ready' : 'send-circle--microphone'}`}
                type={draft.trim() || pendingImages.length ? 'submit' : 'button'}
                disabled={(!draft.trim() && pendingImages.length === 0) || sendMessage.isPending || uploadingImage}
                aria-label={draft.trim() || pendingImages.length ? 'Отправить сообщение' : 'Голосовые сообщения недоступны'}
                title={draft.trim() || pendingImages.length ? 'Отправить сообщение' : 'Голосовые сообщения недоступны'}
                data-testid="button-send-message"
              >
                {sendMessage.isPending || uploadingImage
                  ? <LoaderCircle className="spin" size={17}/>
                  : draft.trim() || pendingImages.length ? <Send size={17}/> : <Mic size={19}/>}
              </button>
             </div>
           </div>
         </form>
        {error && <div className="inline-error" role="alert">{error}{errorCanRetrySend && <button onClick={() => void send()} data-testid="button-retry-message">Попробовать снова</button>}</div>}
      </> : <div className="conversation-empty">
        <img className="welcome-empty-image" src={welcomeArtwork} alt="Цыпленок в скорлупе"/>
        <h2>Добро пожаловать</h2>
        <p>Чтобы начать общение, нажмите на значок в правом нижнем углу</p>
      </div>}
    </section>
    <button className="chat-compose-fab glass glass-circle" type="button" onClick={() => setNewChat(true)} aria-label="Написать сообщение" title="Новое сообщение" data-testid="button-new-chat">
      <PenLine size={22} />
    </button>
    {messageMenuId && selectedMenuMessage && typeof document !== 'undefined' && createPortal(
      <div
        ref={messageMenuRef}
        className="message-action-panel"
        style={{ left: `${messageMenuPosition.left}px`, top: `${messageMenuPosition.top}px` }}
        role="menu"
        data-testid="message-action-menu"
        onClick={event => event.stopPropagation()}
      >
        <div className="message-quick-reactions">
          {QUICK_REACTIONS.map(emoji => {
            const reaction = selectedMenuMessage.reactions?.find(item => item.emoji === emoji);
            return <button
              type="button"
              key={emoji}
              className={reaction?.reactedByMe ? 'is-reacted' : ''}
              aria-pressed={reaction?.reactedByMe ?? false}
              disabled={toggleReaction.isPending}
              aria-label={`Реакция ${emoji}`}
              onClick={() => void reactToMessage(selectedMenuMessage, emoji)}
            >{emoji}</button>;
          })}
          <button type="button" className="message-reaction-expand" aria-label="Все реакции" aria-expanded={showAllReactions} onClick={() => setShowAllReactions(value => !value)}><ChevronRight size={17}/></button>
        </div>
        {showAllReactions && <div className="message-reaction-picker">
          {Array.from(new Set(ALL_REACTIONS)).map(emoji => <button type="button" key={emoji} disabled={toggleReaction.isPending} aria-label={`Реакция ${emoji}`} onClick={() => void reactToMessage(selectedMenuMessage, emoji)}>{emoji}</button>)}
        </div>}
        <div className="message-action-items">
          <button role="menuitem" onClick={() => {
            setReplyTarget(selectedMenuMessage);
            closeMessageMenu();
            requestAnimationFrame(() => composerInputRef.current?.focus());
          }}><Reply size={17}/> Ответить</button>
          {!messageImageUrls(selectedMenuMessage).length && selectedMenuMessage.content.trim() && <button role="menuitem" onClick={() => void copyMessage(selectedMenuMessage)}><Copy size={17}/> Копировать</button>}
          <button role="menuitem" onClick={() => { setForwardTarget(selectedMenuMessage); setForwardSearch(''); setForwardError(''); closeMessageMenu(); }}><Forward size={17}/> Переслать</button>
          <button role="menuitem" onClick={() => void pinMessage(selectedMenuMessage)}><Pin size={17}/> {selectedMenuMessage.isPinned ? 'Открепить' : 'Закрепить'}</button>
          {selectedMenuMessage.authorId === user?.id && <button role="menuitem" className="is-destructive" onClick={() => { setDeleteMessageTarget(selectedMenuMessage); setConfirmDelete('message'); closeMessageMenu(); }}><Trash2 size={17}/> Удалить</button>}
        </div>
      </div>,
      document.body,
    )}
    {newChat && <div className="modal-backdrop" onPointerDown={e => { if (e.target === e.currentTarget) setNewChat(false); }}><section className="dialog glass-card"><button className="dialog-close glass glass-circle" onClick={() => setNewChat(false)} aria-label="Закрыть"><X size={18}/></button><span className="overline">НАЧНИТЕ ЛИЧНУЮ ПЕРЕПИСКУ</span><h2>Найти человека</h2><p>Введите имя пользователя или числовой ID. Профиль останется закрытым, пока вы не напишете первым.</p><div className="username-input"><Search size={17}/><input autoFocus aria-label="Имя пользователя или ID" value={username} onChange={e => setUsername(e.target.value.replace(/^@/, ''))} placeholder="имя пользователя или ID" data-testid="input-find-username"/></div>
      {canSearchUsers(username) && <div className="user-results">{searchUsers.isLoading ? <div className="result-hint">Ищем людей…</div> : searchUsers.isError ? <div className="result-hint">Сейчас поиск недоступен.</div> : searchUsers.data?.length ? searchUsers.data.map(person => <button key={person.id} className="user-result" onClick={() => void beginChat(person.username || person.publicId, person)} data-testid={`user-result-${person.id}`}><Avatar profile={person} size="sm"/><span><b>{person.displayName}</b><small>{profileIdentifier(person)}</small></span><ArrowLeft size={15}/></button>) : <div className="result-hint">Пользователей с таким именем или ID нет.</div>}</div>}
      {startError && <p className="form-error" role="alert">{startError}</p>}
      <button className="primary-button full-button" onClick={() => void beginChat(username, exactSearchPerson)} disabled={!username.trim() || startConversation.isPending} data-testid="button-start-conversation">{startConversation.isPending ? <LoaderCircle className="spin" size={16}/> : <MessageCircle size={16}/>} Начать переписку</button>
    </section></div>}
    {giftSendOpen && <GiftSendSheet onClose={() => setGiftSendOpen(false)} onSent={conversationId => {
      setGiftSendOpen(false);
      setPath(`/chat/${encodeURIComponent(conversationId)}`);
    }}/>}
    {giftView && <div className="gift-view-backdrop" role="presentation" onPointerDown={event => {
      if (event.target === event.currentTarget) setGiftView(null);
    }}>
      <section className="gift-view-sheet" role="dialog" aria-modal="true" aria-label="Сохранённый подарок">
        <GiftAsset gift={giftView}/>
        <h2>Сохранённый подарок</h2>
        <span>{formatDistanceToNow(new Date(giftView.acquiredAt), { addSuffix: true, locale: ru })} · {giftView.price} звёзд</span>
        <p>Подарок {giftView.visibleInProfile ? 'виден в Вашем профиле.' : 'скрыт из Вашего профиля.'} <button type="button" onClick={() => {
          toggleGiftVisibility.mutate({ inventoryId: giftView.inventoryId, visible: !giftView.visibleInProfile });
          setGiftView(current => current ? { ...current, visibleInProfile: !current.visibleInProfile } : null);
        }}>{giftView.visibleInProfile ? 'Скрыть' : 'Показать'}</button></p>
        <button type="button" className="primary-button" onClick={() => setGiftView(null)}>ОК</button>
      </section>
    </div>}
    {forwardTarget && typeof document !== 'undefined' && createPortal(
      <div
        className="message-forward-overlay"
        onPointerDown={event => {
          if (event.target === event.currentTarget && !forwardingToId) {
            setForwardTarget(null);
            setForwardSearch('');
            setForwardError('');
          }
        }}
      >
        <section
          ref={forwardSheetRef}
          className="message-forward-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="message-forward-title"
          onPointerDown={event => event.stopPropagation()}
        >
          <header className="message-forward-header">
            <div>
              <span className="overline">ПЕРЕСЛАТЬ СООБЩЕНИЕ</span>
              <h2 id="message-forward-title">Выберите чат</h2>
            </div>
            <button type="button" className="message-forward-close" onClick={() => {
              if (!forwardingToId) {
                setForwardTarget(null);
                setForwardSearch('');
                setForwardError('');
              }
            }} disabled={Boolean(forwardingToId)} aria-label="Закрыть список чатов"><X size={19}/></button>
          </header>
          <div className="message-forward-preview">
            {messageImageUrls(forwardTarget)[0] && <img src={messageImageUrls(forwardTarget)[0]} alt="" />}
            <span>{forwardTarget.content || (messageImageUrls(forwardTarget).length ? 'Фото' : 'Сообщение')}</span>
          </div>
          {forwardError && <p className="message-forward-error" role="alert">{forwardError}</p>}
          <label className="message-forward-search">
            <Search size={17}/>
            <input
              type="search"
              value={forwardSearch}
              onChange={event => setForwardSearch(event.currentTarget.value)}
              placeholder="Поиск"
              aria-label="Поиск чатов для пересылки"
              autoFocus
            />
          </label>
          <div className="message-forward-list" aria-label="Чаты">
            {forwardChats.map(chat => <button type="button" className="message-forward-chat" key={chat.id} onClick={() => void sendForward(chat.id)} disabled={Boolean(forwardingToId)}>
              <Avatar profile={chat.person} size="md"/>
              <span className="message-forward-chat-copy">
                <b>{chat.person.displayName}</b>
                <small>{chat.lastMessage?.content || (messageImageUrls(chat.lastMessage).length ? 'Фото' : profileIdentifier(chat.person))}</small>
              </span>
              {forwardingToId === chat.id ? <LoaderCircle className="spin" size={18}/> : <ArrowRight size={18}/>}
            </button>)}
            {forwardChats.length === 0 && <p>{chats.some(chat => chat.id !== id) ? 'Чаты не найдены.' : 'Нет других чатов для пересылки.'}</p>}
          </div>
        </section>
      </div>,
      document.body,
    )}
    {viewerImages && typeof document !== 'undefined' && <ImageViewer
      sources={viewerImages.sources}
      initialIndex={viewerImages.initialIndex}
      onClose={() => setViewerImages(null)}
    />}
    {confirmDelete && typeof document !== 'undefined' && createPortal(
      <div
        className="message-delete-overlay"
        onPointerDown={event => {
          if (event.target === event.currentTarget) {
            setConfirmDelete(null);
            setDeleteMessageTarget(null);
          }
        }}
      >
        <section
          className="message-delete-confirm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="message-delete-title"
          aria-describedby="message-delete-description"
        >
          <h2 id="message-delete-title">{confirmDelete === 'chat' ? 'Удалить переписку у обоих?' : 'Удалить сообщение?'}</h2>
          <p id="message-delete-description">{confirmDelete === 'chat'
            ? 'Переписка и все её сообщения будут безвозвратно удалены у вас и собеседника.'
            : 'Это сообщение будет удалено для всех участников переписки.'}</p>
          <div className="message-delete-actions">
            <button type="button" className="message-delete-cancel" autoFocus onClick={() => {
              setConfirmDelete(null);
              setDeleteMessageTarget(null);
            }}>Отмена</button>
            <button type="button" className="message-delete-confirm-action" onClick={() => void confirmDeletion()}>Удалить</button>
          </div>
        </section>
      </div>,
      document.body,
    )}
  </div>;
}

function StateBlock({ title, detail, action, onAction }: { title: string; detail: string; action?: string; onAction?: () => void }) {
  return <div className="state-block"><span className="state-icon"><MessageCircle size={18}/></span><b>{title}</b><p>{detail}</p>{action && <button className="text-action" onClick={onAction} data-testid={`button-${action.toLowerCase().replaceAll(' ', '-')}`}>{action}</button>}</div>;
}

function PageHeader({ kicker, title, description, action }: { kicker: string; title: string; description: string; action?: React.ReactNode }) {
  return <header className="page-header glass-surface"><div><span className="overline">{kicker}</span><h1>{title}</h1><p>{description}</p></div>{action}</header>;
}

function ChannelsPage() {
  const { user } = useAuth();
  const [, setPath] = useLocation();
  const query = useChannels(user?.id || '');
  const create = useCreateChannel(user?.id || '');
  const [modal, setModal] = useState(false);
  const [filter, setFilter] = useState('');
  const form = useForm<{title:string;username:string;description:string}>({ defaultValues: { title:'', username:'', description:'' } });
  const channels = query.data || [];
  const shown = channels.filter(c => `${c.title} ${c.username} ${c.description}`.toLocaleLowerCase('ru').includes(filter.trim().toLocaleLowerCase('ru')));
  async function submit(value: {title:string;username:string;description:string}) {
    try { const id = await create.mutateAsync({ title: value.title, username: value.username, description: value.description }); form.reset(); setModal(false); setPath(`/channels/${id}`); }
    catch (e) { form.setError('root', { message: userError(e, 'Не удалось создать канал.') }); }
  }
  return <div className="page-content">
    <PageHeader kicker="ОТКРЫТЫЕ СООБЩЕСТВА" title="Каналы" description="Читайте авторов, которые вам интересны, и делитесь своими мыслями." action={<button className="primary-button" onClick={() => setModal(true)} data-testid="button-create-channel"><Plus size={16}/> Создать канал</button>}/>
    <div className="directory-toolbar"><div className="search-control directory-search"><Search size={16}/><input aria-label="Поиск по каналам" value={filter} onChange={e => setFilter(e.target.value)} placeholder="Найти канал" data-testid="input-channel-search"/></div><span>{query.isLoading ? 'Загрузка…' : `${channels.length} ${channelCountLabel(channels.length)}`}</span></div>
    {query.isLoading ? <div className="channel-grid">{[1,2,3].map(i=><div className="channel-skeleton glass-card" key={i}><i/><b/><span/></div>)}</div> : query.isError ? <StateBlock title="Каналы недоступны" detail="Проверьте подключение к интернету." action="Повторить" onAction={() => query.refetch()}/> : shown.length === 0 ? <div className="empty-panel"><div className="empty-mark"><Compass size={21}/></div><h2>{filter ? 'Ничего не найдено' : 'Здесь пока пусто'}</h2><p>{filter ? 'Попробуйте другое название или имя пользователя.' : 'Здесь появятся каналы, на которые вы подпишетесь. Создайте канал, если хотите чем-то поделиться.'}</p>{!filter && <button className="outline-button" onClick={() => setModal(true)} data-testid="button-create-first-channel"><Plus size={15}/> Создать канал</button>}</div> : <div className="channel-grid">{shown.map((channel: Channel, index) => <ChannelCard key={channel.id} channel={channel} index={index}/>)}</div>}
    {modal && <div className="modal-backdrop" onPointerDown={event => { if (event.target === event.currentTarget) setModal(false); }}><section className="dialog glass-card"><button className="dialog-close glass glass-circle" onClick={() => setModal(false)} aria-label="Закрыть"><X size={18}/></button><h2>Создать канал</h2><p>Придумайте название и короткое имя для поиска.</p><Form {...form}><form onSubmit={form.handleSubmit(submit)} className="form-stack">
      <FormField control={form.control} name="title" rules={{ required: 'Введите название канала.' }} render={({field})=><FormItem><FormLabel>Название канала</FormLabel><FormControl><Input placeholder="Например, «Идеи на выходные»" {...field} data-testid="input-channel-title"/></FormControl><FormMessage/></FormItem>}/>
      <FormField control={form.control} name="username" rules={{required:'Придумайте имя пользователя.',pattern:{value:/^[a-z][a-z0-9_]{2,31}$/i,message:'От 3 до 32 латинских букв, цифр или знаков подчёркивания.'}}} render={({field})=><FormItem><FormLabel>Имя пользователя</FormLabel><FormControl><div className="input-prefix"><span>@</span><Input placeholder="primer_kanala" {...field} data-testid="input-channel-username"/></div></FormControl><FormMessage/></FormItem>}/>
      <FormField control={form.control} name="description" render={({field})=><FormItem><FormLabel>Описание</FormLabel><FormControl><Textarea placeholder="О чём будет этот канал?" {...field} data-testid="input-channel-description"/></FormControl><FormMessage/></FormItem>}/>
      {form.formState.errors.root && <p className="form-error">{form.formState.errors.root.message}</p>}
      <Button className="primary-button full-button" disabled={create.isPending} data-testid="button-submit-channel">{create.isPending ? 'Создаём…' : 'Создать канал'}</Button>
    </form></Form></section></div>}
  </div>;
}
function ChannelCard({ channel, index }: {channel: Channel; index:number}) {
  return <Link href={`/channels/${channel.id}`} className="channel-card glass-card" data-testid={`channel-card-${channel.id}`}><div className="channel-card-top"><span className={`channel-monogram tone-${index % 4}`}><Hash size={21}/></span><span className="channel-member">{channel.isMember ? 'ВЫ ПОДПИСАНЫ' : 'ОТКРЫТЫЙ'}</span></div><h2>{channel.title}</h2><span className="channel-handle">@{channel.username}</span><p>{channel.description || 'Канал MonoGram.'}</p><div className="channel-card-bottom"><span>Открыть канал</span><ArrowLeft size={15}/></div></Link>;
}

function ChannelPage() {
  const { channelId = '' } = useParams<{channelId:string}>();
  const { user } = useAuth();
  const channelsQuery = useChannels(user?.id || '');
  const channel = channelsQuery.data?.find(c => c.id === channelId);
  const postsQuery = usePosts(channelId, user?.id || '');
  const join = useJoinChannel(user?.id || '');
  const createPost = useCreatePost(user?.id || '', channelId);
  const wallet = useWallet(user?.id || '');
  const sendStars = useSendStars(user?.id || '', channelId);
  const [body,setBody] = useState('');
  const [postError,setPostError] = useState('');
  const [reactionError,setReactionError] = useState('');
  const [starsTarget,setStarsTarget] = useState('');
  const [stars,setStars] = useState('1');
  async function publish(e: FormEvent) { e.preventDefault(); if (!user || !body.trim()) return; setPostError(''); try { await createPost.mutateAsync({channelId,authorId:user.id,body:body.trim()}); setBody(''); } catch(e) { setPostError(userError(e, 'Не удалось опубликовать запись.')); } }
  async function sendReaction(postId:string) { setReactionError(''); try { await sendStars.mutateAsync({postId,stars:Number(stars)}); setStarsTarget(''); } catch(e) { setReactionError(userError(e, 'Не удалось отправить звёзды.')); } }
  if (channelsQuery.isLoading) return <div className="page-content"><div className="loading-panel glass-card"><i/><b/><span/></div></div>;
  if (!channel) return <div className="page-content"><StateBlock title="Канал не найден" detail="Возможно, его удалили или ссылка неверна."/><Link href="/channels" className="text-action">Вернуться к каналам</Link></div>;
  return <div className="page-content channel-page">
    <div className="channel-hero glass-card"><Link href="/channels" className="back-link"><ArrowLeft size={15}/> Все каналы</Link><div className="channel-hero-mark"><Hash size={25}/></div><span className="overline">КАНАЛ / @{channel.username}</span><h1>{channel.title}</h1><p>{channel.description || 'Открытый канал MonoGram.'}</p><div className="channel-hero-actions">{channel.isMember ? <span className="member-status"><Check size={15}/> Вы подписаны</span> : <button className="primary-button" onClick={() => join.mutate(channelId)} disabled={join.isPending} data-testid="button-join-channel">{join.isPending ? 'Подписываем…' : 'Подписаться'}</button>}<span className="star-balance"><Star size={15}/>{wallet.data?.balance ?? '—'} звёзд MonoGram</span></div></div>
      {channel.role === 'owner' && <form className="publish-box glass-card" onSubmit={publish}><Textarea aria-label="Текст публикации" value={body} onChange={e=>setBody(e.target.value)} maxLength={4000} placeholder="Поделитесь новостью с подписчиками…" data-testid="input-channel-post"/>{postError&&<p className="form-error" role="alert">{postError}</p>}<div><span>{body.length}/4000</span><button className="primary-button" disabled={!body.trim() || createPost.isPending} data-testid="button-publish-post">{createPost.isPending ? 'Публикуем…' : 'Опубликовать'}<Send size={15}/></button></div></form>}
    <div className="posts-heading"><div><span className="overline">ПУБЛИКАЦИИ</span><h2>Последние записи</h2></div><span>{postsQuery.data?.length ?? ''}</span></div>
    {postsQuery.isLoading ? <div className="post-skeleton glass-card"><i/><span/><b/><span/></div> : postsQuery.isError ? <StateBlock title="Не удалось загрузить записи" detail="Попробуйте ещё раз через минуту." action="Повторить" onAction={() => postsQuery.refetch()}/> : !postsQuery.data?.length ? <div className="empty-panel compact-empty"><div className="empty-mark"><MessageCircle size={19}/></div><h2>Записей пока нет</h2><p>{channel.isMember ? 'Опубликуйте первую запись.' : 'Подпишитесь на канал, чтобы видеть новые записи.'}</p></div> : <div className="post-list">{postsQuery.data.map((post:ChannelPost)=><article className="post-card glass-card" key={post.id} data-testid={`post-${post.id}`}><div className="post-byline"><span className="author-mark">{initials(post.authorName)}</span><div><b>{post.authorName}</b><small>@{post.authorUsername} · {dateLabel(post.createdAt)}</small></div><button className={`stars-react ${post.myStars ? 'reacted' : ''}`} onClick={()=>{setStarsTarget(starsTarget===post.id?'':post.id);setReactionError('');}} aria-label="Отправить звёзды MonoGram" data-testid={`button-react-${post.id}`}><Star size={16}/><span>{post.starsTotal}</span></button></div><p className="post-body">{post.body}</p>{starsTarget===post.id && <div className="reaction-panel"><label>Отправить звёзды</label><select aria-label="Количество звёзд для отправки" value={stars} onChange={e=>setStars(e.target.value)} data-testid={`select-stars-${post.id}`}><option value="1">1 звезда</option><option value="5">5 звёзд</option><option value="10">10 звёзд</option><option value="25">25 звёзд</option></select><span>Баланс: {wallet.data?.balance ?? 0}</span><button onClick={()=>void sendReaction(post.id)} disabled={sendStars.isPending} data-testid={`button-send-stars-${post.id}`}>{sendStars.isPending?'Отправляем…':'Отправить'}</button>{reactionError&&<small className="form-error">{reactionError}</small>}</div>}</article>)}</div>}
  </div>;
}

function ProfilePage() {
  const { user } = useAuth();
  const [, setPath] = useLocation();
  const { profileId, conversationId } = useParams<{ profileId?: string; conversationId?: string }>();
  const isForeign = Boolean(profileId && profileId !== user?.id);
  const query = useProfile(profileId || user?.id || '');
  const save = useSaveProfile();
  const [saved,setSaved] = useState(false);
  const [editing,setEditing] = useState(false);
  const [bioMenuOpen,setBioMenuOpen] = useState(false);
  const [usernameMenuOpen,setUsernameMenuOpen] = useState(false);
  const [profileMenuOpen,setProfileMenuOpen] = useState(false);
  const [profileTab,setProfileTab] = useState<'gifts'|'posts'|'archive'>('gifts');
  const profileMenuRef = useDismissOnOutside<HTMLDivElement>(profileMenuOpen, () => setProfileMenuOpen(false));
  const [bioNotice,setBioNotice] = useState('');
  const [usernameNotice,setUsernameNotice] = useState('');
  const [uploadingAvatar,setUploadingAvatar] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [foreignSoundEnabled, setForeignSoundEnabled] = useState(true);
  const [foreignActionNotice, setForeignActionNotice] = useState('');
  const [profilePhotoTextColor,setProfilePhotoTextColor] = useState('#fff');
  const [profilePhotoTextContrastActive,setProfilePhotoTextContrastActive] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bioMenuRef = useRef<HTMLDivElement>(null);
  const usernameMenuRef = useRef<HTMLDivElement>(null);
  const profilePageRef = useRef<HTMLDivElement>(null);
  const profileHeadRef = useRef<HTMLDivElement>(null);
  const profileHeroRef = useRef<HTMLDivElement>(null);
  const profileAvatarRef = useRef<HTMLDivElement>(null);
  const profileActionsRef = useRef<HTMLDivElement>(null);
  const profilePullStartRef = useRef<number | null>(null);
  const profilePullLastYRef = useRef<number | null>(null);
  const profileCollapseCleanupTimerRef = useRef<number | null>(null);
  const profileBannerExpandedRef = useRef(false);
  const profileNormalHeadHeightRef = useRef(0);
  const profileNormalAvatarWidthRef = useRef(0);
  const profileNormalAvatarHeightRef = useRef(0);
  const profileNormalAvatarTopRef = useRef(0);
  const form = useForm<{username:string;avatarUrl:string}>({defaultValues:{username:'',avatarUrl:''}});
  const profile = query.data;
  const displayedProfile = profile && avatarPreview ? { ...profile, avatarUrl: avatarPreview } : profile;
  const initialized = useRef('');
  useEffect(() => () => {
    if (profileCollapseCleanupTimerRef.current !== null) {
      window.clearTimeout(profileCollapseCleanupTimerRef.current);
    }
  }, []);
  useEffect(() => {
    if (!avatarPreview) return;
    return () => URL.revokeObjectURL(avatarPreview);
  }, [avatarPreview]);
  useEffect(() => {
    let cancelled = false;
    const avatarUrl = displayedProfile?.avatarUrl;
    setProfilePhotoTextColor('#fff');
    setProfilePhotoTextContrastActive(false);
    if (!avatarUrl) return;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) return;
        const sourceRatio = image.naturalWidth / image.naturalHeight;
        const targetWidth = profileHeroRef.current?.clientWidth ?? 400;
        const targetHeight = Math.max(1, (profileHeroRef.current?.clientHeight ?? 216) - 8);
        const targetRatio = targetWidth / targetHeight;
        let sourceX = 0;
        let sourceY = 0;
        let sourceWidth = image.naturalWidth;
        let sourceHeight = image.naturalHeight;
        if (sourceRatio > targetRatio) {
          sourceWidth = image.naturalHeight * targetRatio;
          sourceX = (image.naturalWidth - sourceWidth) / 2;
        } else {
          sourceHeight = image.naturalWidth / targetRatio;
          sourceY = (image.naturalHeight - sourceHeight) / 2;
        }
        context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, 32, 32);
        const pixels = context.getImageData(0, 16, 32, 16).data;
        let luminance = 0;
        let count = 0;
        for (let index = 0; index < pixels.length; index += 4) {
          const red = pixels[index] / 255;
          const green = pixels[index + 1] / 255;
          const blue = pixels[index + 2] / 255;
          const linearRed = red <= .04045 ? red / 12.92 : ((red + .055) / 1.055) ** 2.4;
          const linearGreen = green <= .04045 ? green / 12.92 : ((green + .055) / 1.055) ** 2.4;
          const linearBlue = blue <= .04045 ? blue / 12.92 : ((blue + .055) / 1.055) ** 2.4;
          luminance += .2126 * linearRed + .7152 * linearGreen + .0722 * linearBlue;
          count++;
        }
        const average = count ? luminance / count : 0;
        setProfilePhotoTextColor(average > .179 ? '#111' : '#fff');
      } catch {
        setProfilePhotoTextColor('#fff');
      }
    };
    image.onerror = () => {
      if (!cancelled) setProfilePhotoTextColor('#fff');
    };
    image.src = avatarUrl;
    return () => { cancelled = true; };
  }, [displayedProfile?.avatarUrl]);
  useEffect(()=>{if(profile && initialized.current !== profile.id){initialized.current=profile.id;form.reset({username:profile.username || '',avatarUrl:profile.avatarUrl||''});}},[profile,form]);
  useEffect(() => {
    if (!bioMenuOpen && !usernameMenuOpen) return;
    function closeMenu(event: PointerEvent) {
      if (event.target instanceof Node && bioMenuOpen && !bioMenuRef.current?.contains(event.target)) {
        setBioMenuOpen(false);
      }
      if (event.target instanceof Node && usernameMenuOpen && !usernameMenuRef.current?.contains(event.target)) {
        setUsernameMenuOpen(false);
      }
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setBioMenuOpen(false);
        setUsernameMenuOpen(false);
      }
    }
    document.addEventListener('pointerdown', closeMenu);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeMenu);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [bioMenuOpen,usernameMenuOpen]);
  async function submit(v:{username:string;avatarUrl:string}){if(!user || !profile)return;setSaved(false);try{await save.mutateAsync({id:user.id,displayName:profile.displayName,username:v.username,bio:profile.bio,avatarUrl:v.avatarUrl||null});setSaved(true);}catch(e){form.setError('root',{message:userError(e,'Не удалось сохранить профиль.')});}}
  function openBioEditor() {
    setBioMenuOpen(false);
    setPath('/profile/edit');
  }
  function openUsernameEditor() {
    setUsernameMenuOpen(false);
    setPath('/profile/username');
  }
  async function copyUsername() {
    const username = profile?.username?.trim() ?? '';
    setUsernameMenuOpen(false);
    if (!username) {
      setUsernameNotice('Имя пользователя пока не задано.');
      return;
    }
    try {
      await navigator.clipboard.writeText(`@${username}`);
      setUsernameNotice('Имя пользователя скопировано.');
    } catch {
      setUsernameNotice('Не удалось скопировать имя пользователя.');
    }
  }
  async function copyBio() {
    const bio = profile?.bio?.trim() ?? '';
    setBioMenuOpen(false);
    if (!bio) {
      setBioNotice('Пока нечего копировать.');
      return;
    }
    try {
      await navigator.clipboard.writeText(bio);
      setBioNotice('Текст «О себе» скопирован.');
    } catch {
      setBioNotice('Не удалось скопировать текст.');
    }
  }
  function openPhotoEditor() {
    avatarInputRef.current?.click();
  }

  function resetProfilePull() {
    profilePullStartRef.current = null;
    if (!profileBannerExpandedRef.current) return;
    profileBannerExpandedRef.current = false;
    profilePageRef.current?.classList.add('tg-profile-collapsing', 'tg-profile-avatar-animating');
    const avatarWrap = profileAvatarRef.current;
    if (avatarWrap) {
      const avatarHeight = avatarWrap.offsetHeight;
      const scale = profileNormalAvatarHeightRef.current / avatarHeight;
      const translateY = profileNormalAvatarTopRef.current
        - (avatarHeight - profileNormalAvatarHeightRef.current) / 2;
      const clipRadius = profileNormalAvatarWidthRef.current / (2 * scale);
      avatarWrap.style.transition = '';
      avatarWrap.style.transform = `translate(-50%, ${translateY}px) scale(${scale}, ${scale})`;
      avatarWrap.style.clipPath = `circle(${clipRadius}px at 50% 50%)`;
    }
    if (profileCollapseCleanupTimerRef.current !== null) {
      window.clearTimeout(profileCollapseCleanupTimerRef.current);
    }
    profileCollapseCleanupTimerRef.current = window.setTimeout(() => {
      profileCollapseCleanupTimerRef.current = null;
      if (!profileBannerExpandedRef.current) completeProfileBannerCollapse();
    }, 350);
  }

  function finishProfileBannerCollapse(event: TransitionEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.propertyName !== 'transform') return;
    if (profileCollapseCleanupTimerRef.current !== null) {
      window.clearTimeout(profileCollapseCleanupTimerRef.current);
      profileCollapseCleanupTimerRef.current = null;
    }
    if (profileBannerExpandedRef.current) {
      profilePageRef.current?.classList.remove('tg-profile-avatar-animating');
      return;
    }
    completeProfileBannerCollapse();
  }

  function completeProfileBannerCollapse() {
    if (profileCollapseCleanupTimerRef.current !== null) {
      window.clearTimeout(profileCollapseCleanupTimerRef.current);
      profileCollapseCleanupTimerRef.current = null;
    }
    const avatarWrap = profileAvatarRef.current;
    if (avatarWrap) avatarWrap.style.transition = 'none';
    if (profileActionsRef.current) {
      profileActionsRef.current.style.setProperty('--profile-shadow-opacity', '0');
    }
    profilePageRef.current?.classList.remove(
      'tg-profile-banner-expanded',
      'tg-profile-collapsing',
      'tg-profile-avatar-animating',
    );
    setProfilePhotoTextContrastActive(false);
    if (profileHeadRef.current) profileHeadRef.current.style.height = '';
    if (avatarWrap) {
      avatarWrap.style.removeProperty('--profile-avatar-width');
      avatarWrap.style.removeProperty('--profile-avatar-height');
      avatarWrap.style.transform = '';
      avatarWrap.style.transformOrigin = '';
      avatarWrap.style.clipPath = '';
      void avatarWrap.offsetWidth;
      avatarWrap.style.transition = '';
    }
  }

  function finishProfilePull(event: TouchEvent<HTMLDivElement>) {
    const end = event.changedTouches[0]?.clientY ?? null;
    const start = profilePullStartRef.current;
    const last = profilePullLastYRef.current;
    const shouldCollapse = event.type === 'touchcancel'
      || (start !== null && ((end !== null && end < start) || (last !== null && last < start)));
    if (profilePageRef.current?.classList.contains('tg-profile-avatar-animating')) {
      profilePullStartRef.current = null;
      return;
    }
    if (profileBannerExpandedRef.current && shouldCollapse) {
      resetProfilePull();
      return;
    }
    profilePullStartRef.current = null;
  }

  function handleProfileTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (!profileBannerExpandedRef.current && event.target instanceof Element && event.target.closest('button, input')) {
      profilePullStartRef.current = null;
      return;
    }
    if (profileBannerExpandedRef.current || (event.currentTarget.scrollTop || 0) <= 2) {
      profilePullStartRef.current = event.touches[0]?.clientY ?? null;
      profilePullLastYRef.current = profilePullStartRef.current;
      if (!profileBannerExpandedRef.current) {
        profileNormalHeadHeightRef.current = profileHeadRef.current?.offsetHeight
          ?? profileHeroRef.current?.offsetHeight
          ?? 216;
        profileNormalAvatarWidthRef.current = profileAvatarRef.current?.offsetWidth ?? 100;
        profileNormalAvatarHeightRef.current = profileAvatarRef.current?.offsetHeight ?? 100;
        if (profileAvatarRef.current && profileHeadRef.current) {
          profileNormalAvatarTopRef.current = profileAvatarRef.current.getBoundingClientRect().top
            - profileHeadRef.current.getBoundingClientRect().top;
        }
      }
    } else {
      profilePullStartRef.current = null;
    }
  }

  function handleProfileTouchMove(event: TouchEvent<HTMLDivElement>) {
    const start = profilePullStartRef.current;
    if (start === null) return;
    if (profilePageRef.current?.classList.contains('tg-profile-avatar-animating')) {
      event.preventDefault();
      return;
    }
    const current = event.touches[0]?.clientY ?? start;
    const isProfilePull = profileBannerExpandedRef.current || current > start;
    if (isProfilePull) {
      event.preventDefault();
      event.currentTarget.scrollTop = 0;
    }
    profilePullLastYRef.current = current;
    if (profileBannerExpandedRef.current) {
      if (current < start) resetProfilePull();
      else if (current > start) {
        profilePullStartRef.current = current;
        profilePullLastYRef.current = current;
      }
      return;
    }
    if (event.currentTarget.scrollTop > 0) return;
    const pull = Math.min(120, Math.max(0, current - start));
    if (!pull) {
      resetProfilePull();
      return;
    }
    if (profileCollapseCleanupTimerRef.current !== null) {
      window.clearTimeout(profileCollapseCleanupTimerRef.current);
      profileCollapseCleanupTimerRef.current = null;
    }
    const avatarWrap = profileAvatarRef.current;
    if (avatarWrap) avatarWrap.style.transition = 'none';
    const targetBannerHeight = profileNormalHeadHeightRef.current;
    const targetPhotoHeight = Math.max(1, targetBannerHeight - 8);
    if (profileHeadRef.current) profileHeadRef.current.style.height = `${targetBannerHeight}px`;
    event.currentTarget.classList.add('tg-profile-banner-expanded');
    profilePageRef.current?.classList.add('tg-profile-avatar-animating');
    profileBannerExpandedRef.current = true;
    setProfilePhotoTextContrastActive(true);
    if (profileActionsRef.current) {
      profileActionsRef.current.style.setProperty('--profile-shadow-opacity', '1');
    }
    const targetBannerWidth = profileHeadRef.current?.clientWidth ?? targetBannerHeight;
    const avatarWidth = Math.round(targetBannerWidth);
    const avatarHeight = Math.round(targetPhotoHeight);
    if (avatarWrap) {
      avatarWrap.style.setProperty('--profile-avatar-width', `${avatarWidth}px`);
      avatarWrap.style.setProperty('--profile-avatar-height', `${avatarHeight}px`);
    }
    if (avatarWrap) {
      const scale = profileNormalAvatarHeightRef.current / avatarHeight;
      const translateY = profileNormalAvatarTopRef.current
        - (avatarHeight - profileNormalAvatarHeightRef.current) / 2;
      const collapsedClipRadius = profileNormalAvatarWidthRef.current / (2 * scale);
      const expandedClipRadius = Math.hypot(avatarWidth, avatarHeight) / 2 + 1;
      avatarWrap.style.transformOrigin = 'center center';
      avatarWrap.style.transform = `translate(-50%, ${translateY}px) scale(${scale}, ${scale})`;
      avatarWrap.style.clipPath = `circle(${collapsedClipRadius}px at 50% 50%)`;
      void avatarWrap.offsetWidth;
      requestAnimationFrame(() => {
        if (!profileBannerExpandedRef.current) return;
        avatarWrap.style.transition = '';
        avatarWrap.style.transform = 'translate(-50%, 0px) scale(1, 1)';
        avatarWrap.style.clipPath = `circle(${expandedClipRadius}px at 50% 50%)`;
      });
    }
    profileCollapseCleanupTimerRef.current = window.setTimeout(() => {
      profileCollapseCleanupTimerRef.current = null;
      if (profileBannerExpandedRef.current) {
        profilePageRef.current?.classList.remove('tg-profile-avatar-animating');
      }
    }, 350);
  }

  async function uploadAvatarFile(file: File) {
    if (!user) return;
    if (!file.type.startsWith('image/')) {
      setSaved(false);
      form.setError('root', { message: 'Выберите изображение.' });
      return;
    }
    setAvatarPreview(URL.createObjectURL(file));
    setUploadingAvatar(true);
    form.clearErrors('root');
    try {
      const updatedProfile = await uploadAvatarImage(file);
      client.setQueryData(messengerKeys.profile(user.id), updatedProfile);
      void client.invalidateQueries({ queryKey: messengerKeys.chats(user.id) });
      setSaved(true);
    } catch (cause) {
      form.setError('root', { message: userError(cause, 'Не удалось загрузить аватарку.') });
    } finally {
      setUploadingAvatar(false);
      setAvatarPreview(null);
    }
  }
  return <div
    ref={profilePageRef}
    className={`page-content tg-profile-page${isForeign ? ' tg-profile-page--foreign' : ''}`}
    onTouchStart={handleProfileTouchStart}
    onTouchMove={handleProfileTouchMove}
    onTouchEnd={finishProfilePull}
    onTouchCancel={finishProfilePull}
  >
    <input
      ref={avatarInputRef}
      className="tg-profile-avatar-input"
      type="file"
      accept="image/jpeg,image/png,image/webp"
      aria-label="Выбрать фото профиля"
      onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) void uploadAvatarFile(file);
      }}
    />
    {query.isLoading ? <div className="loading-panel glass-card"><i/><b/><span/></div> : query.isError ? <StateBlock title="Профиль недоступен" detail="Попробуйте загрузить профиль ещё раз." action="Повторить" onAction={()=>query.refetch()}/> : <main className="tg-profile">
      <header className="mono-screen-header tg-profile-toolbar">
        {isForeign
          ? <button type="button" className="tg-account-back glass glass-circle" onClick={() => setPath(conversationId ? `/chat/${encodeURIComponent(conversationId)}` : '/')} aria-label="Назад к переписке"><ArrowLeft size={21}/></button>
          : <span className="mono-screen-header-spacer" aria-hidden="true"/>}
        <h2>Профиль</h2>
        <div className="mono-screen-header-actions" ref={profileMenuRef}>
          <button className="glass glass-circle" type="button" aria-label="Дополнительные действия" title="Дополнительные действия" aria-expanded={profileMenuOpen} onClick={() => setProfileMenuOpen(value => !value)} data-testid="button-profile-menu">
            <MoreVertical size={21}/>
          </button>
          {profileMenuOpen && <div className="mono-screen-menu" role="menu">
            {isForeign
              ? <>
                <button type="button" role="menuitem" onClick={() => { setProfileMenuOpen(false); void copyUsername(); }}>Копировать имя</button>
                <button type="button" role="menuitem" onClick={() => { setProfileMenuOpen(false); void navigator.clipboard.writeText(profile?.publicId || '').then(() => setUsernameNotice('ID пользователя скопирован.')).catch(() => setUsernameNotice('Не удалось скопировать ID.')); }}>Копировать ID</button>
              </>
              : <>
                <button type="button" role="menuitem" onClick={() => { setProfileMenuOpen(false); setPath('/profile/edit'); }}>Изменить аккаунт</button>
                <button type="button" role="menuitem" onClick={() => { setProfileMenuOpen(false); setPath('/settings'); }}>Настройки</button>
              </>}
          </div>}
        </div>
      </header>
      <div ref={profileHeadRef} className="tg-profile-head">
        <div ref={profileHeroRef} className="tg-profile-hero">
          <header className="tg-profile-header">
            <div ref={profileAvatarRef} className="tg-profile-avatar-wrap" onTransitionEnd={finishProfileBannerCollapse}>
              <Avatar profile={displayedProfile} size="lg"/>
            </div>
          </header>
        </div>

        <div
          className="tg-profile-head-content"
          style={{
            '--profile-overlay-text': profilePhotoTextContrastActive ? profilePhotoTextColor : '#fff',
          } as CSSProperties}
        >
          <header className="tg-profile-details-header">
            <h1>{profile?.displayName || 'Пользователь'}</h1>
            <span className="tg-profile-status">{isForeign
              ? userPresenceLabel(profile?.lastSeen ?? null, profile?.lastSeenVisibility ?? 'everyone')
              : `${formatPhone(user?.phone)} · ID ${profile?.publicId}`}</span>
          </header>

          <div
            ref={profileActionsRef}
            className={`tg-profile-actions${profilePhotoTextContrastActive ? ' tg-profile-actions--expanded' : ''}`}
            aria-label="Действия профиля"
          >
            {isForeign
              ? <>
                <button type="button" onClick={() => setPath(conversationId ? `/chat/${encodeURIComponent(conversationId)}` : '/')} data-testid="button-peer-chat"><MessageCircle size={21}/><span>Чат</span></button>
                <button type="button" onClick={() => { setForeignSoundEnabled(value => !value); setForeignActionNotice(foreignSoundEnabled ? 'Звук выключен.' : 'Звук включён.'); }} data-testid="button-peer-sound"><Bell size={21}/><span>Звук</span></button>
                <button type="button" onClick={() => setForeignActionNotice('Звонки пока недоступны.')} data-testid="button-peer-call"><Phone size={21}/><span>Звонок</span></button>
              </>
              : <>
                <button type="button" onClick={openPhotoEditor} disabled={uploadingAvatar} data-testid="button-profile-photo"><Camera size={24}/><span>{uploadingAvatar ? 'Загружаем…' : 'Выбрать фото'}</span></button>
                <button type="button" onClick={() => setPath('/profile/edit')} data-testid="button-edit-profile"><PenLine size={19}/><span>Изменить</span></button>
                <button type="button" onClick={() => setPath('/settings')} data-testid="button-profile-settings"><Settings2 size={19}/><span>Настройки</span></button>
              </>}
          </div>
        </div>
      </div>

      <section className="tg-profile-card glass-card" aria-label="Данные профиля">
        {!isForeign && <div className="tg-profile-info-row">
          <p>{profile?.publicId}</p>
          <span>ID пользователя</span>
        </div>}
        {!isForeign && <div className="tg-profile-info-row">
          <p>{formatPhone(user?.phone)}</p>
          <span>Телефон</span>
        </div>}
        {isForeign && profile?.phone && <div className="tg-profile-info-row">
          <p>{formatPhone(profile.phone)}</p>
          <span>Телефон</span>
        </div>}
        {isForeign
          ? profile?.bio && <div className="tg-profile-info-row"><p>{profile.bio}</p><span>О себе</span></div>
          : <div className="tg-profile-info-row tg-profile-bio-row" ref={bioMenuRef}>
          <button
            className="tg-profile-bio-trigger"
            type="button"
            aria-haspopup="menu"
            aria-expanded={bioMenuOpen}
            onClick={() => { setBioNotice(''); setUsernameMenuOpen(false); setBioMenuOpen(value => !value); }}
            data-testid="button-profile-bio-menu"
          >
            <p>{profile?.bio?.trim() || 'Добавьте пару слов о себе'}</p>
            <span>О себе</span>
          </button>
          {bioMenuOpen && <div className="tg-profile-bio-menu glass-card" role="menu" aria-label="Действия с текстом «О себе»">
            <button type="button" role="menuitem" onClick={() => void copyBio()} data-testid="button-copy-profile-bio">
              <Copy size={16}/><span>Копировать</span>
            </button>
            <button type="button" role="menuitem" onClick={openBioEditor} data-testid="button-edit-profile-bio">
              <PenLine size={16}/><span>Изменить «О себе»</span>
            </button>
          </div>}
        </div>}
        {isForeign
          ? <div className="tg-profile-info-row"><p>{profile?.username ? `@${profile.username}` : `ID ${profile?.publicId}`}</p><span>Имя пользователя</span></div>
          : <div className={`tg-profile-info-row tg-profile-username-row${profile?.collectibleUsernames?.length ? ' has-collectible-usernames' : ''}`} ref={usernameMenuRef}>
          <button
            className="tg-profile-username-trigger"
            type="button"
            aria-haspopup="menu"
            aria-expanded={usernameMenuOpen}
            onClick={() => { setUsernameNotice(''); setBioMenuOpen(false); setUsernameMenuOpen(value => !value); }}
            data-testid="button-profile-username-menu"
          >
            <p className="tg-profile-username">{profile?.username ? `@${profile.username}` : 'Не задано'}</p>
            {!profile?.collectibleUsernames?.length && <span>Имя пользователя</span>}
          </button>
          {profile?.collectibleUsernames?.length ? <div className="tg-profile-collectible-row">
            <span>а также</span>{' '}
            {profile.collectibleUsernames.map((item, index) => (
              <span key={item.id}>
                {index > 0 ? ', ' : ''}
                <Link href={`/collectible/${encodeURIComponent(item.username)}`} className="tg-profile-collectible-link">@{item.username}</Link>
              </span>
            ))}
          </div> : null}
          {usernameMenuOpen && <div className="tg-profile-username-menu glass-card" role="menu" aria-label="Действия с именем пользователя">
            <button type="button" role="menuitem" onClick={() => void copyUsername()} data-testid="button-copy-profile-username">
              <Copy size={16}/><span>Копировать имя</span>
            </button>
            <button type="button" role="menuitem" onClick={openUsernameEditor} data-testid="button-edit-profile-username">
              <PenLine size={16}/><span>Изменить имя</span>
            </button>
          </div>}
        </div>}
      </section>
      {profile?.gifts?.length ? <section className="tg-profile-gifts" aria-label="Подарки профиля">
        <h2>Подарки</h2>
        <div>
          {profile.gifts.map(gift => <article key={gift.inventoryId}>
            <GiftAsset gift={gift}/>
            <b>{gift.title}</b>
            <span>{gift.price} звёзд</span>
          </article>)}
        </div>
      </section> : null}
      {bioNotice && <p className="tg-profile-bio-notice" role="status">{bioNotice}</p>}
      {usernameNotice && <p className="tg-profile-username-notice" role="status">{usernameNotice}</p>}
      {foreignActionNotice && <p className="tg-profile-bio-notice" role="status">{foreignActionNotice}</p>}
      {form.formState.errors.root?.message && <p className="tg-profile-bio-notice" role="alert">{form.formState.errors.root.message}</p>}

      <div className="tg-profile-tabs" role="tablist" aria-label="Разделы профиля">
        <button type="button" role="tab" aria-selected={profileTab === 'gifts'} className={profileTab === 'gifts' ? 'is-active' : ''} onClick={() => setProfileTab('gifts')}>Подарки</button>
        <button type="button" role="tab" aria-selected={profileTab === 'posts'} className={profileTab === 'posts' ? 'is-active' : ''} onClick={() => setProfileTab('posts')}>Публикации</button>
        <button type="button" role="tab" aria-selected={profileTab === 'archive'} className={profileTab === 'archive' ? 'is-active' : ''} onClick={() => setProfileTab('archive')}>{isForeign ? 'Группы' : 'Архив'}</button>
      </div>
      <div className="tg-profile-tab-content" role="tabpanel" aria-label="Содержимое вкладки профиля" />

      {editing && <section className="tg-profile-edit glass-card" aria-label="Редактирование профиля">
        <h2>Редактировать профиль</h2>
      <Form {...form}><form onSubmit={form.handleSubmit(submit)} className="form-stack profile-form">
        <FormField control={form.control} name="username" rules={{required:'Укажите имя пользователя.',pattern:{value:/^[a-z][a-z0-9_]{4,31}$/,message:'От 5 до 32 строчных латинских букв, цифр или знаков подчёркивания.'}}} render={({field})=><FormItem><FormLabel>Имя пользователя</FormLabel><FormControl><div className="input-prefix"><span>@</span><Input {...field} data-testid="input-profile-username"/></div></FormControl><FormMessage/></FormItem>}/>
        <FormField control={form.control} name="avatarUrl" render={({field})=><FormItem><FormLabel>Ссылка на фото профиля</FormLabel><FormControl><Input type="url" placeholder="https://…" {...field} data-testid="input-profile-avatar"/></FormControl><FormMessage/></FormItem>}/>
        {form.formState.errors.root&&<p className="form-error">{form.formState.errors.root.message}</p>}
        <div className="form-actions">{saved&&<span className="saved-note"><Check size={15}/> Изменения сохранены</span>}<Button className="primary-button" disabled={save.isPending} data-testid="button-save-profile">{save.isPending?'Сохраняем…':'Сохранить изменения'}</Button></div>
      </form></Form>
      </section>}
    </main>}
  </div>;
}

function AccountEditPage() {
  const { user } = useAuth();
  const [, setPath] = useLocation();
  const query = useProfile(user?.id || '');
  const save = useSaveProfile();
  const profile = query.data;
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [error, setError] = useState('');
  const bioTextareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!profile) return;
    const name = splitDisplayName(profile.displayName);
    setFirstName(name.firstName);
    setLastName(name.lastName);
    setUsername(profile.username || '');
    setBio(profile.bio);
    setError('');
  }, [profile?.id, profile?.displayName, profile?.username, profile?.bio]);

  useEffect(() => {
    const textarea = bioTextareaRef.current;
    if (!textarea) return;
    const minHeight = 78;
    const maxHeight = 130;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(Math.max(textarea.scrollHeight, minHeight), maxHeight)}px`;
    textarea.style.overflowY = textarea.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [bio]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !profile) return;

    const displayName = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
    if (displayName.length < 2) {
      setError('Укажите имя и фамилию длиной не менее двух символов.');
      return;
    }
    if (displayName.length > 80) {
      setError('Имя и фамилия вместе должны содержать не более 80 символов.');
      return;
    }
    const normalizedUsername = username.trim().replace(/^@/, '').toLowerCase();
    if (normalizedUsername && !/^[a-z][a-z0-9_]{4,31}$/.test(normalizedUsername)) {
      setError('Имя пользователя: от 5 до 32 латинских букв, цифр или знаков подчёркивания.');
      return;
    }

    setError('');
    try {
      await save.mutateAsync({
        id: user.id,
        displayName,
        username: normalizedUsername,
        bio: bio.trim(),
        avatarUrl: profile.avatarUrl,
      });
      setPath('/profile');
    } catch (saveError) {
      setError(userError(saveError, 'Не удалось сохранить изменения.'));
    }
  }

  return <div className="tg-account-page">
    <div className="tg-account-screen">
      <header className="tg-account-header">
        <button type="button" className="tg-account-back glass glass-circle" onClick={() => setPath('/profile')} aria-label="Назад в профиль" data-testid="button-account-back">
          <ArrowLeft size={21}/>
        </button>
        <h1>Аккаунт</h1>
        <button
          type="submit"
          form="tg-account-edit-form"
          className="tg-account-save glass glass-circle"
          aria-label="Сохранить"
          title="Сохранить"
          disabled={save.isPending || !profile}
          data-testid="button-account-save"
        >
          {save.isPending ? <LoaderCircle size={20} className="spin"/> : <Check size={21}/>}
        </button>
      </header>

      {query.isLoading ? <div className="loading-panel glass-card"><i/><b/><span/></div> : query.isError ? (
        <StateBlock title="Профиль недоступен" detail="Попробуйте загрузить профиль ещё раз." action="Повторить" onAction={() => query.refetch()}/>
      ) : profile && <form id="tg-account-edit-form" className="tg-account-form" onSubmit={event => void submit(event)}>
        <section className="tg-account-group" aria-labelledby="tg-account-name-label">
          <h2 className="tg-account-section-label" id="tg-account-name-label">Ваше имя</h2>
          <div className="tg-account-name-card">
            <Input
              id="tg-account-first-name"
              aria-label="Имя"
              placeholder="Имя"
              value={firstName}
              onChange={event => setFirstName(event.target.value)}
              maxLength={80}
              data-testid="input-account-first-name"
            />
            <div className="tg-account-divider" aria-hidden="true"/>
            <Input
              id="tg-account-last-name"
              aria-label="Фамилия"
              placeholder="Фамилия"
              value={lastName}
              onChange={event => setLastName(event.target.value)}
              maxLength={80}
              data-testid="input-account-last-name"
            />
          </div>
        </section>
        <section className="tg-account-group" aria-labelledby="tg-account-username-label">
          <h2 className="tg-account-section-label" id="tg-account-username-label">Имя пользователя</h2>
          <div className="tg-account-username-card">
            <span aria-hidden="true">@</span>
            <Input
              id="tg-account-username"
              aria-label="Имя пользователя"
              value={username}
              onChange={event => setUsername(event.target.value.replace(/^@/, ''))}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={32}
              data-testid="input-account-username"
            />
          </div>
          <p className="tg-account-username-hint">5–32 символа: латинские буквы, цифры и подчёркивание.</p>
        </section>
        <section className="tg-account-group" aria-labelledby="tg-account-bio-label">
          <h2 className="tg-account-section-label" id="tg-account-bio-label">О себе</h2>
          <div className="tg-account-bio-card">
            <Textarea
              ref={bioTextareaRef}
              id="tg-account-bio"
              aria-label="О себе"
              value={bio}
              onChange={event => setBio(event.target.value.slice(0, 280))}
              maxLength={280}
              rows={3}
              placeholder="Пара слов о себе — если хотите."
              data-testid="input-account-bio"
            />
            <span className="tg-account-counter">{bio.length}/280</span>
          </div>
        </section>
        {error && <p className="form-error tg-account-error" role="alert">{error}</p>}
      </form>}
    </div>
  </div>;
}

function UsernameEditPage() {
  const { user } = useAuth();
  const [, setPath] = useLocation();
  const query = useProfile(user?.id || '');
  const save = useSaveProfile();
  const profile = query.data;
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (profile) {
      setUsername(profile.username || '');
      setError('');
    }
  }, [profile?.id, profile?.username]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !profile) return;

    const normalizedUsername = username.trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-z][a-z0-9_]{4,31}$/.test(normalizedUsername)) {
      setError('Имя пользователя должно содержать от 5 до 32 символов: латинские буквы, цифры или подчёркивание.');
      return;
    }

    setError('');
    try {
      await save.mutateAsync({
        id: user.id,
        displayName: profile.displayName,
        username: normalizedUsername,
        bio: profile.bio,
        avatarUrl: profile.avatarUrl,
      });
      setPath('/profile');
    } catch (saveError) {
      setError(userError(saveError, 'Не удалось сохранить имя пользователя.'));
    }
  }

  return <div className="tg-account-page tg-username-page">
    <div className="tg-account-screen">
      <header className="tg-account-header">
        <button type="button" className="tg-account-back glass glass-circle" onClick={() => setPath('/profile')} aria-label="Назад в профиль" data-testid="button-username-back">
          <ArrowLeft size={21}/>
        </button>
        <h1>Имя пользователя</h1>
        <button
          type="submit"
          form="tg-username-edit-form"
          className="tg-account-save glass glass-circle"
          aria-label="Сохранить"
          title="Сохранить"
          disabled={save.isPending || !profile}
          data-testid="button-username-save"
        >
          {save.isPending ? <LoaderCircle size={20} className="spin"/> : <Check size={21}/>}
        </button>
      </header>

      {query.isLoading ? <div className="loading-panel glass-card"><i/><b/><span/></div> : query.isError ? (
        <StateBlock title="Профиль недоступен" detail="Попробуйте загрузить профиль ещё раз." action="Повторить" onAction={() => query.refetch()}/>
      ) : profile && <form id="tg-username-edit-form" className="tg-account-form tg-username-form" onSubmit={event => void submit(event)}>
        <section className="tg-account-group" aria-labelledby="tg-username-section-label">
          <h2 className="tg-account-section-label" id="tg-username-section-label">Задать имя пользователя</h2>
          <div className="tg-account-username-card">
            <span aria-hidden="true">@</span>
            <Input
              id="tg-profile-username-edit"
              aria-label="Имя пользователя"
              aria-describedby="tg-username-description tg-username-rules"
              value={username}
              onChange={event => setUsername(event.target.value.replace(/^@/, ''))}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={32}
              data-testid="input-profile-username-edit"
            />
          </div>
        </section>
        <p className="tg-username-description" id="tg-username-description">
          Вы можете выбрать публичное имя пользователя в MonoGram. По нему другие люди смогут найти вас и связаться с вами, не зная вашего телефона.
        </p>
        <p className="tg-username-rules" id="tg-username-rules">
          Можно использовать символы a–z, 0–9 и подчёркивание. Минимальная длина — 5 символов, максимальная — 32.
        </p>
        {error && <p className="form-error tg-account-error" role="alert">{error}</p>}
      </form>}
    </div>
  </div>;
}

function StarsPage() {
  const { user } = useAuth();
  const query = useWallet(user?.id || '');
  const wallet = query.data;
  return <div className="page-content narrow-page"><PageHeader kicker="БЛАГОДАРНОСТЬ В ВАШИХ РУКАХ" title="Звёзды" description="Отправляйте звёзды авторам понравившихся записей."/>
    {query.isLoading ? <div className="loading-panel glass-card"><i/><b/><span/></div> : query.isError ? <StateBlock title="Счёт недоступен" detail="Ваш баланс сохранён. Попробуйте чуть позже." action="Повторить" onAction={()=>query.refetch()}/> : <><section className="balance-card glass-card"><div className="balance-decoration"><Star size={32}/></div><div><span className="overline">ВАШ БАЛАНС</span><div className="balance-value">{wallet?.balance ?? 0}<span>звёзд</span></div><p>Благодарите авторов за публикации.</p></div><div className="balance-stamp"><Sparkles size={18}/><span>ВАЖНЫЕ<br/>ОТКЛИКИ</span></div></section>
      <section className="ledger-section"><div className="section-title"><div><span className="overline">НЕДАВНИЕ ОПЕРАЦИИ</span><h2>История звёзд</h2></div><span>{wallet?.transactions.length || 0} записей</span></div>
        {!wallet?.transactions.length ? <div className="empty-panel ledger-empty"><div className="empty-mark"><Wallet size={20}/></div><h2>Операций пока нет</h2><p>Здесь будут отображаться ваши звёзды MonoGram.</p></div> : <div className="ledger-list glass-card">{wallet.transactions.map(tx=><div className="ledger-row" key={tx.id} data-testid={`transaction-${tx.id}`}><div className={`ledger-icon ${tx.amount < 0 ? 'spent' : ''}`}>{tx.amount < 0 ? <Send size={16}/> : <Star size={16}/>}</div><div className="ledger-copy"><b>{transactionLabel(tx.reason)}</b><span>{dateLabel(tx.createdAt)}</span></div><strong className={tx.amount < 0 ? 'amount-out' : 'amount-in'}>{tx.amount > 0 ? '+' : ''}{tx.amount}</strong></div>)}</div>}
      </section></>}
  </div>;
}

function GiftAsset({ gift, className = '' }: { gift: GiftData; className?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (gift.assetType !== 'lottie' || !containerRef.current) return;
    let animation: ReturnType<typeof lottie.loadAnimation> | null = null;
    let active = true;
    void fetch(gift.assetUrl)
      .then(response => response.ok ? response.json() : Promise.reject())
      .then(data => {
        if (!active || !containerRef.current) return;
        animation = lottie.loadAnimation({
          container: containerRef.current,
          renderer: 'svg',
          loop: true,
          autoplay: true,
          animationData: data,
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
      animation?.destroy();
    };
  }, [gift.assetUrl, gift.assetType]);
  if (gift.assetType === 'lottie') {
    return <div ref={containerRef} className={`gift-asset gift-asset--lottie ${className}`} aria-label={gift.title}/>;
  }
  return <img className={`gift-asset ${className}`} src={gift.assetUrl} alt={gift.title} loading="lazy" decoding="async"/>;
}

function GiftShopPage() {
  const { user } = useAuth();
  const [, setPath] = useLocation();
  const profileQuery = useProfile(user?.id || '');
  const walletQuery = useWallet(user?.id || '');
  const giftsQuery = useGifts();
  const purchaseGift = usePurchaseGift(user?.id || '');
  const [category, setCategory] = useState<'all' | 'collectible'>('all');
  const [selectedGift, setSelectedGift] = useState<GiftData | null>(null);
  const [purchaseError, setPurchaseError] = useState('');
  const [starBurst, setStarBurst] = useState(false);
  const visibleGifts = (giftsQuery.data ?? []).filter(gift => (
    category === 'all' || gift.kind === 'collectible'
  ));

  async function buyGift(gift: GiftData) {
    setPurchaseError('');
    try {
      await purchaseGift.mutateAsync(gift.id);
      setSelectedGift(null);
      setStarBurst(true);
      window.setTimeout(() => setStarBurst(false), 900);
      const saved = await apiRequest<{ conversationId: string }>('/api/messenger/gifts/saved-conversation');
      setPath(`/chat/${encodeURIComponent(saved.conversationId)}`);
    } catch (cause) {
      setPurchaseError(userError(cause, 'Не удалось купить подарок.'));
    }
  }

  return <main className="gift-shop" aria-label="Магазин подарков" data-testid="gift-shop">
    <div className="gift-shop__content">
      <header className="gift-shop__header">
        <button type="button" onClick={() => setPath('/settings')} aria-label="Закрыть магазин подарков" data-testid="button-gift-shop-close">
          <ArrowLeft size={22}/>
        </button>
        <h1>Подарки</h1>
        <span aria-hidden="true"/>
      </header>

      <div className="gift-shop__balance" aria-label="Баланс звёзд">
        <span>Баланс</span>
        <strong><Star size={24} fill="currentColor"/>{walletQuery.data?.balance.toLocaleString('ru-RU') ?? (walletQuery.isLoading ? '…' : '—')}</strong>
        {walletQuery.isError && <button type="button" onClick={() => void walletQuery.refetch()} data-testid="button-gift-wallet-retry">Повторить</button>}
      </div>

      <section className="gift-shop__intro">
        {profileQuery.data
          ? <Avatar profile={profileQuery.data} size="lg"/>
          : profileQuery.isError
            ? <button className="gift-shop__avatar-fallback" type="button" onClick={() => void profileQuery.refetch()} aria-label="Повторить загрузку профиля">
              <Avatar profile={undefined} size="lg"/>
              <span>Не удалось загрузить аватар · Повторить</span>
            </button>
            : <Avatar profile={undefined} size="lg"/>}
        <h2>Купить подарок</h2>
        <p>Подарок можно добавить в профиль или отложить.</p>
        <p>Редкий подарок можно превратить в коллекционный и затем подарить другому пользователю.</p>
      </section>

      {walletQuery.isError && <p className="gift-shop__notice" role="alert">Не удалось обновить баланс из кошелька.</p>}

      <div className="gift-shop__categories" role="group" aria-label="Тип подарка">
        <button type="button" aria-pressed={category === 'all'} onClick={() => setCategory('all')} data-testid="gift-category-all">Все</button>
        <button type="button" aria-pressed={category === 'collectible'} onClick={() => setCategory('collectible')} data-testid="gift-category-collectible">Коллекционные</button>
      </div>

      {giftsQuery.isLoading
        ? <p className="gift-shop__empty">Загружаем подарки…</p>
        : giftsQuery.isError
          ? <p className="gift-shop__empty" role="alert">Не удалось загрузить подарки.</p>
          : visibleGifts.length > 0
        ? <section className="gift-shop__grid" aria-label="Список подарков">
            {visibleGifts.map(gift => <button type="button" className="gift-shop__card" key={gift.id} onClick={() => setSelectedGift(gift)} data-testid={`gift-${gift.id}`}>
              <GiftAsset gift={gift} className="gift-shop__asset"/>
              <span className="gift-shop__price"><Star size={23} fill="currentColor"/>{gift.price}</span>
            </button>)}
          </section>
        : <p className="gift-shop__empty">В этой категории пока нет подарков.</p>}
    </div>
    {selectedGift && <div className="gift-sheet-backdrop" role="presentation" onPointerDown={event => {
      if (event.target === event.currentTarget) setSelectedGift(null);
    }}>
      <section className="gift-sheet glass-card" role="dialog" aria-modal="true" aria-label={selectedGift.title}>
        <GiftAsset gift={selectedGift} className="gift-sheet__asset"/>
        <h2>{selectedGift.title}</h2>
        <span className="gift-sheet__price"><Star size={22} fill="currentColor"/>{selectedGift.price}</span>
        {purchaseError && <p className="form-error" role="alert">{purchaseError}</p>}
        <div className="gift-sheet__actions">
          <button type="button" className="primary-button" disabled={purchaseGift.isPending} onClick={() => void buyGift(selectedGift)}>
            {purchaseGift.isPending ? 'Покупаем…' : 'Купить'}
          </button>
        </div>
      </section>
    </div>}
    {starBurst && <div className="gift-star-burst" aria-hidden="true">{[0,1,2,3,4,5].map(index => <Star key={index} style={{ '--star-index': index } as CSSProperties}/>)}</div>}
  </main>;
}

function GiftSendSheet({ onClose, onSent }: { onClose: () => void; onSent: (conversationId: string) => void }) {
  const { user } = useAuth();
  const profileQuery = useProfile(user?.id || '');
  const inventoryQuery = useGiftInventory(user?.id || '');
  const sendGift = useSendGift(user?.id || '');
  const [term, setTerm] = useState('');
  const [target, setTarget] = useState<Profile | null>(null);
  const [selected, setSelected] = useState<GiftInventory | null>(null);
  const [error, setError] = useState('');
  const search = useUserSearch(term.trim().replace(/^@/, ''), user?.id || '');
  const canSearch = canSearchUsers(term.trim().replace(/^@/, ''));

  async function sendSelected() {
    if (!selected || !target) return;
    setError('');
    try {
      const result = await sendGift.mutateAsync({
        giftId: selected.giftId,
        targetId: target.id,
      });
      onSent(result.conversationId);
    } catch (cause) {
      setError(userError(cause, 'Не удалось отправить подарок.'));
    }
  }

  return createPortal(
    <div className="gift-send-backdrop" role="presentation" onPointerDown={event => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="gift-send-sheet" role="dialog" aria-modal="true" aria-label="Отправить подарок">
        <header>
          <button type="button" onClick={onClose} aria-label="Закрыть"><X size={20}/></button>
          <h2>Отправить подарок</h2>
          <span aria-hidden="true"/>
        </header>
        {selected
          ? <div className="gift-send-selected">
            <GiftAsset gift={selected.gift} className="gift-send-selected__asset"/>
            <h3>{selected.gift.title}</h3>
            <span className="gift-sheet__price"><Star size={20} fill="currentColor"/>{selected.gift.price}</span>
            <div className="gift-send-target">
              <button type="button" className={!target ? 'is-active' : ''} onClick={() => setTarget(profileQuery.data ?? null)}>
                <Avatar profile={profileQuery.data} size="sm"/><span>Себе</span>
              </button>
              <label>
                <Search size={16}/>
                <input value={term} onChange={event => setTerm(event.currentTarget.value)} placeholder="Поиск человека"/>
              </label>
            </div>
            {canSearch && <div className="gift-send-search">
              {search.isLoading
                ? <span>Ищем…</span>
                : search.data?.map(person => <button type="button" key={person.id} onClick={() => setTarget(person)}>
                  <Avatar profile={person} size="sm"/><span><b>{person.displayName}</b><small>{profileIdentifier(person)}</small></span>
                </button>)}
            </div>}
            {target && <p className="gift-send-recipient">Получатель: {target.displayName}</p>}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button type="button" className="primary-button" disabled={!target || sendGift.isPending} onClick={() => void sendSelected()}>
              {sendGift.isPending ? 'Отправляем…' : 'Отправить'}
            </button>
          </div>
          : <>
            <div className="gift-send-target">
              <button type="button" onClick={() => setTarget(profileQuery.data ?? null)}>
                <Avatar profile={profileQuery.data} size="sm"/><span>Себе</span>
              </button>
              <label>
                <Search size={16}/>
                <input value={term} onChange={event => setTerm(event.currentTarget.value)} placeholder="Поиск человека"/>
              </label>
            </div>
            {canSearch && <div className="gift-send-search">
              {search.isLoading
                ? <span>Ищем…</span>
                : search.data?.map(person => <button type="button" key={person.id} onClick={() => setTarget(person)}>
                  <Avatar profile={person} size="sm"/><span><b>{person.displayName}</b><small>{profileIdentifier(person)}</small></span>
                </button>)}
            </div>}
            {target && <p className="gift-send-recipient">Получатель: {target.displayName}</p>}
            <h3>Ваши подарки</h3>
            <div className="gift-send-list">
              {inventoryQuery.isLoading
                ? <span>Загружаем подарки…</span>
                : inventoryQuery.data?.map(item => <button type="button" key={item.id} onClick={() => setSelected(item)}>
                  <GiftAsset gift={item.gift}/>
                  <span>{item.gift.title}</span>
                </button>)}
            </div>
          </>}
      </section>
    </div>,
    document.body,
  );
}

function CollectibleUsernamePage() {
  const params = useParams<{ username: string }>();
  const [, setPath] = useLocation();
  const [card, setCard] = useState<CollectibleUsernameCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const swipeStartRef = useRef<number | null>(null);

  function closeSheet() {
    setPath('/profile');
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiRequest<CollectibleUsernameCard>(`/api/messenger/collectible-usernames/${encodeURIComponent(params.username)}`)
      .then(value => { if (active) setCard(value); })
      .catch(cause => { if (active) setError(userError(cause, 'Не удалось загрузить юзернейм.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [params.username]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeSheet();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  async function copyLink() {
    if (!card) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}/collectible/${encodeURIComponent(card.username)}`);
      setCopied('Ссылка скопирована');
    } catch {
      setCopied('Не удалось скопировать ссылку');
    }
  }

  if (loading) return createPortal(
    <div
      className="collectible-sheet-backdrop"
      role="presentation"
      onPointerDown={event => { event.stopPropagation(); if (event.target === event.currentTarget) closeSheet(); }}
      onClick={event => event.stopPropagation()}
    >
      <div className="collectible-card collectible-sheet glass-card" role="dialog" aria-modal="true" aria-label="Коллекционный юзернейм" onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
        <LoaderCircle className="spin" size={30}/>
      </div>
    </div>,
    document.body,
  );
  if (error || !card) return createPortal(
    <div
      className="collectible-sheet-backdrop"
      role="presentation"
      onPointerDown={event => { event.stopPropagation(); if (event.target === event.currentTarget) closeSheet(); }}
      onClick={event => event.stopPropagation()}
    >
      <div className="collectible-card collectible-sheet glass-card" role="dialog" aria-modal="true" aria-label="Коллекционный юзернейм" onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
        <StateBlock title="Юзернейм недоступен" detail={error || 'Коллекционный юзернейм не найден.'}/>
      </div>
    </div>,
    document.body,
  );

  const purchasedDate = format(new Date(card.purchasedAt), 'd MMM yyyy, HH:mm', { locale: ru });
  return createPortal(
    <div
      className="collectible-sheet-backdrop"
      role="presentation"
      onPointerDown={event => {
        event.stopPropagation();
        if (event.target === event.currentTarget) closeSheet();
      }}
      onClick={event => event.stopPropagation()}
    >
      <div
        className="collectible-card collectible-sheet glass-card"
        role="dialog"
        aria-modal="true"
        aria-label={`Коллекционный юзернейм @${card.username}`}
        onPointerDown={event => {
          event.stopPropagation();
          swipeStartRef.current = event.clientY;
        }}
        onPointerUp={event => {
          event.stopPropagation();
          const start = swipeStartRef.current;
          swipeStartRef.current = null;
          if (start !== null && event.clientY - start > 80) closeSheet();
        }}
        onPointerCancel={event => {
          event.stopPropagation();
          swipeStartRef.current = null;
        }}
        onClick={event => event.stopPropagation()}
      >
      <div className="collectible-mark"><AtSign size={54} strokeWidth={2}/></div>
      <h1>@{card.username} <span>— коллекционное имя пользователя, принадлежащее</span></h1>
      <div className="collectible-owner">
        <Avatar profile={{ id: card.ownerId, displayName: card.ownerName, avatarUrl: card.ownerAvatarUrl }} size="lg"/>
        <b>{card.ownerName}</b>
      </div>
      <p className="collectible-acquisition">Это имя приобретено на платформе Hinge {purchasedDate} за 💎 {card.price}</p>
      <div className="collectible-actions">
        <button type="button" className="primary-button" onClick={() => setCopied(`Владельчик: ${card.ownerName} (@${card.ownerUsername || card.ownerId})`)}>Подробнее</button>
        <button type="button" className="collectible-copy" onClick={() => void copyLink()}>Копировать ссылку</button>
      </div>
      {copied && <p className="collectible-feedback" role="status">{copied}</p>}
    </div>
    </div>,
    document.body,
  );
}

function AdminStarsPage() {
  const { user } = useAuth();
  const [publicId, setPublicId] = useState('');
  const [amount, setAmount] = useState('100');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  type AdminCollectible = {
    id: string;
    username: string;
    price: number;
    purchasedAt: string;
    ownerId: string;
    ownerPublicId: string;
    ownerName: string;
    ownerUsername: string | null;
  };
  const [collectibles, setCollectibles] = useState<AdminCollectible[]>([]);
  const [collectibleUsername, setCollectibleUsername] = useState('');
  const [collectibleUser, setCollectibleUser] = useState('');
  const [collectiblePrice, setCollectiblePrice] = useState('');
  const [collectibleDate, setCollectibleDate] = useState('');
  const [collectibleBusy, setCollectibleBusy] = useState(false);
  const [collectibleError, setCollectibleError] = useState('');
  const [collectibleFeedback, setCollectibleFeedback] = useState('');
  const [gifts, setGifts] = useState<GiftData[]>([]);
  const [giftTitle, setGiftTitle] = useState('');
  const [giftPrice, setGiftPrice] = useState('');
  const [giftKind, setGiftKind] = useState<'regular' | 'collectible'>('regular');
  const [giftAsset, setGiftAsset] = useState<{ assetUrl: string; assetType: GiftData['assetType'] } | null>(null);
  const [editingGiftId, setEditingGiftId] = useState('');
  const [giftBusy, setGiftBusy] = useState(false);
  const [giftError, setGiftError] = useState('');
  const [giftFeedback, setGiftFeedback] = useState('');

  async function loadCollectibles() {
    try {
      const result = await apiRequest<AdminCollectible[]>('/api/messenger/admin/collectible-usernames');
      setCollectibles(result);
    } catch (cause) {
      setCollectibleError(userError(cause, 'Не удалось загрузить коллекционные юзернеймы.'));
    }
  }

  async function loadGifts() {
    try {
      setGifts(await apiRequest<GiftData[]>('/api/messenger/admin/gifts'));
    } catch (cause) {
      setGiftError(userError(cause, 'Не удалось загрузить подарки.'));
    }
  }

  useEffect(() => {
    if (user?.isAdmin) {
      void loadCollectibles();
      void loadGifts();
    }
  }, [user?.isAdmin]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setFeedback('');
    setBusy(true);
    try {
      const result = await apiRequest<{ balance: number }>('/api/messenger/admin/stars', {
        method: 'POST',
        body: JSON.stringify({ publicId: publicId.trim(), amount: Number(amount) }),
      });
      setFeedback(`Звёзды начислены. Новый баланс: ${result.balance}.`);
    } catch (cause) {
      setError(userError(cause, 'Не удалось начислить звёзды.'));
    } finally {
      setBusy(false);
    }
  }

  async function issueCollectible(event: FormEvent) {
    event.preventDefault();
    setCollectibleError('');
    setCollectibleFeedback('');
    setCollectibleBusy(true);
    try {
      await apiRequest('/api/messenger/admin/collectible-usernames', {
        method: 'POST',
        body: JSON.stringify({
          username: collectibleUsername.trim(),
          user: collectibleUser.trim(),
          price: Number(collectiblePrice),
          purchasedAt: collectibleDate,
        }),
      });
      setCollectibleFeedback('Коллекционный юзернейм выдан.');
      setCollectibleUsername('');
      setCollectibleUser('');
      setCollectiblePrice('');
      setCollectibleDate('');
      await loadCollectibles();
    } catch (cause) {
      setCollectibleError(userError(cause, 'Не удалось выдать юзернейм.'));
    } finally {
      setCollectibleBusy(false);
    }
  }

  async function deleteCollectible(id: string) {
    setCollectibleError('');
    setCollectibleFeedback('');
    try {
      await apiRequest(`/api/messenger/admin/collectible-usernames/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setCollectibleFeedback('Коллекционный юзернейм удалён.');
      await loadCollectibles();
    } catch (cause) {
      setCollectibleError(userError(cause, 'Не удалось удалить юзернейм.'));
    }
  }

  async function uploadGiftFile(file: File) {
      setGiftError('');
      setGiftBusy(true);
      try {
        setGiftAsset(await uploadGiftAsset(file));
      } catch (cause) {
        setGiftError(userError(cause, 'Не удалось обработать файл подарка.'));
      } finally {
        setGiftBusy(false);
      }
  }

  function resetGiftForm() {
      setEditingGiftId('');
      setGiftTitle('');
      setGiftPrice('');
      setGiftKind('regular');
      setGiftAsset(null);
  }

  async function submitGift(event: FormEvent) {
      event.preventDefault();
      setGiftError('');
      setGiftFeedback('');
      if (!giftTitle.trim() || !giftPrice || (!editingGiftId && !giftAsset)) {
        setGiftError('Заполните название, цену и файл подарка.');
        return;
      }
      setGiftBusy(true);
      try {
        const body = {
          title: giftTitle.trim(),
          price: Number(giftPrice),
          kind: giftKind,
          ...(giftAsset ? giftAsset : {}),
        };
        if (editingGiftId) {
          await apiRequest(`/api/messenger/admin/gifts/${encodeURIComponent(editingGiftId)}`, {
            method: 'PATCH',
            body: JSON.stringify(body),
          });
          setGiftFeedback('Подарок обновлён.');
        } else {
          await apiRequest('/api/messenger/admin/gifts', {
            method: 'POST',
            body: JSON.stringify(body),
          });
          setGiftFeedback('Подарок выпущен.');
        }
        resetGiftForm();
        await loadGifts();
      } catch (cause) {
        setGiftError(userError(cause, 'Не удалось сохранить подарок.'));
      } finally {
        setGiftBusy(false);
      }
  }

  function editGift(gift: GiftData) {
      setEditingGiftId(gift.id);
      setGiftTitle(gift.title);
      setGiftPrice(String(gift.price));
      setGiftKind(gift.kind);
      setGiftAsset({ assetUrl: gift.assetUrl, assetType: gift.assetType });
      setGiftFeedback('');
      setGiftError('');
  }

  async function deleteGift(id: string) {
      setGiftError('');
      setGiftFeedback('');
      try {
        await apiRequest(`/api/messenger/admin/gifts/${encodeURIComponent(id)}`, { method: 'DELETE' });
        setGiftFeedback('Подарок удалён.');
        await loadGifts();
      } catch (cause) {
        setGiftError(userError(cause, 'Не удалось удалить подарок.'));
    }
  }

  if (!user?.isAdmin) {
    return <div className="page-content narrow-page"><PageHeader kicker="УПРАВЛЕНИЕ MONOGRAM" title="Админ-панель" description="Доступ запрещён."/><StateBlock title="Нет доступа" detail="Эта панель доступна только аккаунту администратора."/></div>;
  }

  return <div className="page-content narrow-page">
    <PageHeader kicker="УПРАВЛЕНИЕ MONOGRAM" title="Админ-панель" description="Начисление звёзд на баланс пользователя по его числовому ID."/>
    <form className="glass-card settings-card form-stack" onSubmit={event => void submit(event)}>
      <div data-slot="form-item">
        <label htmlFor="admin-user-id">ID пользователя</label>
        <Input
          id="admin-user-id"
          inputMode="numeric"
          pattern="[0-9]+"
          required
          value={publicId}
          onChange={event => setPublicId(event.target.value.replace(/\D/g, ''))}
          placeholder="Например, 12345"
          data-testid="input-admin-user-id"
        />
      </div>
      <div data-slot="form-item">
        <label htmlFor="admin-stars-amount">Количество звёзд</label>
        <Input
          id="admin-stars-amount"
          type="number"
          min={1}
          max={1000000}
          step={1}
          required
          value={amount}
          onChange={event => setAmount(event.target.value)}
          data-testid="input-admin-stars-amount"
        />
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {feedback && <p className="saved-note" role="status">{feedback}</p>}
      <Button className="primary-button" type="submit" disabled={busy || !publicId || !amount} data-testid="button-admin-grant-stars">
        {busy ? <><LoaderCircle className="spin" size={16}/> Начисляем…</> : <><Star size={16}/> Выдать звёзды</>}
      </Button>
      <p className="mono-settings-empty">Операция сохраняется в истории звёзд пользователя.</p>
    </form>
    <section className="glass-card settings-card admin-collectibles" aria-label="Коллекционные юзернеймы">
      <div className="settings-heading">
        <div><h2>Коллекционные юзернеймы</h2><p>Список выданных имён и выдача новых.</p></div>
      </div>
      <form className="form-stack" onSubmit={event => void issueCollectible(event)}>
        <div data-slot="form-item">
          <label htmlFor="collectible-username">Юзернейм</label>
          <Input id="collectible-username" required value={collectibleUsername} onChange={event => setCollectibleUsername(event.target.value.replace(/^@/, '').toLowerCase())} placeholder="Например, neon" />
        </div>
        <div data-slot="form-item">
          <label htmlFor="collectible-user">Пользователь</label>
          <Input id="collectible-user" required value={collectibleUser} onChange={event => setCollectibleUser(event.target.value)} placeholder="Имя пользователя или числовой ID" />
        </div>
        <div data-slot="form-item">
          <label htmlFor="collectible-price">Цена, 💎</label>
          <Input id="collectible-price" type="number" min={0} step={0.01} required value={collectiblePrice} onChange={event => setCollectiblePrice(event.target.value)} placeholder="Например, 6" />
        </div>
        <div data-slot="form-item">
          <label htmlFor="collectible-date">Дата приобретения</label>
          <Input id="collectible-date" type="datetime-local" required value={collectibleDate} onChange={event => setCollectibleDate(event.target.value)} />
        </div>
        {collectibleError && <p className="form-error" role="alert">{collectibleError}</p>}
        {collectibleFeedback && <p className="saved-note" role="status">{collectibleFeedback}</p>}
        <Button className="primary-button" type="submit" disabled={collectibleBusy || !collectibleUsername || !collectibleUser || collectiblePrice === '' || !collectibleDate}>
          {collectibleBusy ? <><LoaderCircle className="spin" size={16}/> Выдаём…</> : <><AtSign size={16}/> Выдать</>}
        </Button>
      </form>
      <div className="collectible-admin-list">
        {collectibles.map(item => (
          <div className="collectible-admin-row" key={item.id}>
            <div><b>@{item.username}</b><span>{item.ownerName}{item.ownerUsername ? ` · @${item.ownerUsername}` : ''} · ID {item.ownerPublicId}</span><small>{format(new Date(item.purchasedAt), 'd MMM yyyy, HH:mm', { locale: ru })} · 💎 {item.price}</small></div>
            <button type="button" className="collectible-delete" onClick={() => void deleteCollectible(item.id)} aria-label={`Удалить @${item.username}`}><Trash2 size={16}/><span>Удалить</span></button>
          </div>
        ))}
        {!collectibles.length && <p className="mono-settings-empty">Коллекционных юзернеймов пока нет.</p>}
      </div>
    </section>
    <section className="glass-card settings-card admin-gifts" aria-label="Подарки">
      <div className="settings-heading">
        <div><h2>Подарки</h2><p>Выпуск обычных и коллекционных подарков.</p></div>
      </div>
      <form className="form-stack" onSubmit={event => void submitGift(event)}>
        <div data-slot="form-item">
          <label htmlFor="gift-title">Название</label>
          <Input id="gift-title" required value={giftTitle} onChange={event => setGiftTitle(event.target.value)} placeholder="Например, Торт" />
        </div>
        <div data-slot="form-item">
          <label htmlFor="gift-price">Цена, звёзды</label>
          <Input id="gift-price" type="number" min={1} required value={giftPrice} onChange={event => setGiftPrice(event.target.value)} />
        </div>
        <div data-slot="form-item">
          <label htmlFor="gift-kind">Тип</label>
          <select id="gift-kind" value={giftKind} onChange={event => setGiftKind(event.currentTarget.value as 'regular' | 'collectible')}>
            <option value="regular">Обычный</option>
            <option value="collectible">Коллекционный</option>
          </select>
        </div>
        <div data-slot="form-item">
          <label htmlFor="gift-file">Картинка / анимация</label>
          <Input
            id="gift-file"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,application/json"
            onChange={event => {
              const file = event.currentTarget.files?.[0];
              if (file) void uploadGiftFile(file);
            }}
          />
          {giftAsset && <small>Файл готов: {giftAsset.assetType}</small>}
        </div>
        {giftError && <p className="form-error" role="alert">{giftError}</p>}
        {giftFeedback && <p className="saved-note" role="status">{giftFeedback}</p>}
        <div className="form-actions">
          <Button className="primary-button" type="submit" disabled={giftBusy || !giftTitle || !giftPrice || (!editingGiftId && !giftAsset)}>
            {giftBusy ? <><LoaderCircle className="spin" size={16}/> Обрабатываем…</> : <><Gift size={16}/> {editingGiftId ? 'Сохранить' : 'Выпустить'}</>}
          </Button>
          {editingGiftId && <button type="button" className="outline-button" onClick={resetGiftForm}>Отмена</button>}
        </div>
      </form>
      <div className="gift-admin-list">
        {gifts.map(gift => (
          <div className="gift-admin-row" key={gift.id}>
            <GiftAsset gift={gift} />
            <div><b>{gift.title}</b><span>{gift.kind === 'collectible' ? 'Коллекционный' : 'Обычный'} · {gift.price} звёзд</span></div>
            <button type="button" onClick={() => editGift(gift)} aria-label={`Редактировать ${gift.title}`}><PenLine size={16}/></button>
            <button type="button" onClick={() => void deleteGift(gift.id)} aria-label={`Удалить ${gift.title}`}><Trash2 size={16}/></button>
          </div>
        ))}
        {!gifts.length && <p className="mono-settings-empty">Подарков пока нет.</p>}
      </div>
    </section>
  </div>;
}

function ContactsPage() {
  const { user } = useAuth();
  const [, setPath] = useLocation();
  const [term, setTerm] = useState('');
  const [error, setError] = useState('');
  const normalizedTerm = term.trim().replace(/^@/, '');
  const search = useUserSearch(normalizedTerm, user?.id || '');
  const startConversation = useStartConversation(user?.id || '');
  const canSearch = canSearchUsers(normalizedTerm);

  async function openConversation(username: string) {
    setError('');
    try {
      const conversationId = await startConversation.mutateAsync(username);
      setPath(`/chat/${encodeURIComponent(conversationId)}`);
    } catch (cause) {
      setError(userError(cause, 'Не удалось начать переписку.'));
    }
  }

  return <div className="page-content mono-page">
    <PageHeader
      kicker="ЛЮДИ MONOGRAM"
      title="Контакты"
      description="Найдите человека по имени пользователя или числовому ID."
    />
    <label className="mono-contact-search glass-card">
      <Search size={18} />
      <input
        aria-label="Поиск контактов"
        autoComplete="off"
        onChange={(event) => setTerm(event.target.value)}
        placeholder="Имя пользователя или ID"
        value={term}
      />
      {term && <button type="button" aria-label="Очистить поиск" onClick={() => setTerm('')}><X size={16} /></button>}
    </label>
    {error && <p className="mono-contact-error" role="alert">{error}</p>}
    {!canSearch
      ? <div className="mono-contact-hint"><CircleUserRound size={23} /><b>Поиск по имени пользователя или ID</b><span>Введите имя пользователя или числовой ID.</span></div>
      : search.isLoading
        ? <StateBlock title="Ищем контакты" detail="Подождите немного." />
        : search.isError
          ? <StateBlock title="Не удалось выполнить поиск" detail="Проверьте соединение и попробуйте ещё раз." action="Повторить" onAction={() => { void search.refetch(); }} />
          : !search.data?.length
            ? <StateBlock title="Никого не нашли" detail="Проверьте имя пользователя или числовой ID." />
            : <div className="mono-contact-list">
              {search.data.map((person) => <button
                className="mono-contact-result glass-card"
                disabled={startConversation.isPending}
                key={person.id}
                onClick={() => { void openConversation(person.username || person.publicId); }}
                type="button"
              >
                <Avatar profile={person} />
                <span><b>{person.displayName}</b><small>{profileIdentifier(person)}</small></span>
                <ArrowRight size={18} />
              </button>)}
            </div>}
  </div>;
}

function SettingsSwitch({ label, description, checked, onChange, disabled = false, testId }: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  testId: string;
}) {
  return <div className={`mono-preference-row ${disabled ? 'mono-preference-row--disabled' : ''}`}>
    <span><b>{label}</b><small>{description}</small></span>
    <button
      className={`mono-preference-switch ${checked ? 'is-on' : ''}`}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      data-testid={testId}
    ><i/></button>
  </div>;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} Б`;
  return `${(bytes / 1024).toFixed(1)} КБ`;
}

function currentDeviceLabel() {
  if (typeof navigator === 'undefined') return 'Текущее устройство';
  const ua = navigator.userAgent;
  const platform = /Android/i.test(ua) ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua) ? 'iPhone или iPad'
      : /Windows/i.test(ua) ? 'Windows'
        : /Mac OS/i.test(ua) ? 'macOS'
          : /Linux/i.test(ua) ? 'Linux' : 'Устройство';
  const browser = /Edg\//i.test(ua) ? 'Microsoft Edge'
    : /Firefox\//i.test(ua) ? 'Firefox'
      : /Chrome\//i.test(ua) && !/Edg\//i.test(ua) ? 'Chrome'
        : /Safari\//i.test(ua) && !/Chrome\//i.test(ua) ? 'Safari' : 'браузер';
  return `${platform} · ${browser}`;
}

function localPreferenceBytes(userId: string) {
  if (!userId || typeof window === 'undefined') return null;
  try {
    const values = [
      window.localStorage.getItem(`monogram:user-preferences:${userId}`) || '',
      window.localStorage.getItem(`monogram:chat-read:${userId}`) || '',
    ];
    return values.reduce((sum, value) => sum + new Blob([value]).size, 0);
  } catch {
    return null;
  }
}

function SettingsPage() {
  const { signOut, user } = useAuth();
  const [path, setPath] = useLocation();
  const profileQuery = useProfile(user?.id || '');
  const walletQuery = useWallet(user?.id || '');
  const privacyQuery = usePrivacyPreferences(user?.id || '');
  const savePrivacyPreference = useSavePrivacyPreference(user?.id || '');
  const profile = profileQuery.data;
  const { preferences, updatePreference } = useUserPreferences(user?.id || '');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const settingsMenuRef = useDismissOnOutside<HTMLDivElement>(menuOpen, () => setMenuOpen(false));
  const [confirmCacheClear, setConfirmCacheClear] = useState(false);
  const section = path.startsWith('/settings/') ? path.slice('/settings/'.length).split('/')[0] : '';
  const privacyKey = path.startsWith('/settings/privacy/')
    ? path.slice('/settings/privacy/'.length)
    : '';
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState('');
  const displayedProfile = profile && avatarPreview ? { ...profile, avatarUrl: avatarPreview } : profile;
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('ru');
  const matches = (value: string) => !normalizedSearch || value.toLocaleLowerCase('ru').includes(normalizedSearch);
  type SettingsMenuRow = {
    label: string;
    description: string;
    icon: typeof CircleUserRound;
    color: string;
    href?: string;
    section?: string;
    value?: string;
    testId: string;
    plainIcon?: boolean;
  };
  type PrivacyItem = {
    key: PrivacyPreferenceKey;
    label: string;
    icon: typeof Phone;
    color: string;
  };
  const privacyItems: PrivacyItem[] = [
    { key: 'phoneNumber', label: 'Номер телефона', icon: Phone, color: '#3390ec' },
    { key: 'lastSeen', label: 'Время захода', icon: MessageCircle, color: '#32b56a' },
    { key: 'profilePhotos', label: 'Фотографии профиля', icon: ImagePlus, color: '#477dff' },
    { key: 'messageForwarding', label: 'Пересылка сообщений', icon: Forward, color: '#df5361' },
    { key: 'calls', label: 'Звонки', icon: Phone, color: '#32b56a' },
    { key: 'voiceMessages', label: 'Голосовые сообщения', icon: Mic, color: '#477dff' },
    { key: 'messages', label: 'Сообщения', icon: MessageCircle, color: '#3390ec' },
    { key: 'birthday', label: 'День рождения', icon: Star, color: '#e6a02f' },
    { key: 'gifts', label: 'Подарки', icon: Gift, color: '#a45ad8' },
    { key: 'about', label: 'О себе', icon: AtSign, color: '#18a9c6' },
  ];
  const privacyVisibilityLabels: Record<PrivacyVisibility, string> = {
    everyone: 'Все',
    nobody: 'Никто',
  };
  const privacyVisibilityOptions: { value: PrivacyVisibility; description: string }[] = [
    { value: 'everyone', description: 'Все пользователи MonoGram' },
    { value: 'nobody', description: 'Никто' },
  ];
  const privacyPreferences = privacyQuery.data ?? defaultPrivacyPreferences;
  const privacyItem = privacyItems.find(item => item.key === privacyKey);
  const privacyRows: SettingsMenuRow[] = privacyItems.map(item => ({
    label: item.label,
    description: '',
    icon: item.icon,
    color: item.color,
    href: `/settings/privacy/${item.key}`,
    value: privacyVisibilityLabels[privacyPreferences[item.key]],
    testId: `privacy-${item.key}`,
    plainIcon: true,
  }));
  const securityRows: SettingsMenuRow[] = [
    { label: 'Облачный пароль', description: '', icon: Shield, color: '#3390ec', href: '/settings/privacy/cloud-password', value: 'Вкл.', testId: 'privacy-cloud-password', plainIcon: true },
    { label: 'Чёрный список', description: '', icon: LockKeyhole, color: '#df5361', href: '/settings/privacy/blacklist', value: '0', testId: 'privacy-blacklist', plainIcon: true },
    { label: 'Устройства', description: '', icon: Laptop, color: '#18a9c6', href: '/settings/devices', value: '1', testId: 'privacy-devices', plainIcon: true },
  ];
  const settingsRows: SettingsMenuRow[] = [
    { label: 'Аккаунт', description: 'Имя, номер и имя пользователя', icon: CircleUserRound, color: '#3390ec', href: '/profile/edit', testId: 'settings-account' },
    ...(user?.isAdmin ? [{ label: 'Админ-панель', description: 'Выдача звёзд пользователям', icon: Shield, color: '#477dff', href: '/admin', testId: 'settings-admin' }] : []),
    { label: 'Настройки чатов', description: 'Предпросмотр и отправка сообщений', icon: MessageCircle, color: '#e6a02f', section: 'chats', testId: 'settings-chats' },
    { label: 'Конфиденциальность', description: 'Статус «в сети»', icon: LockKeyhole, color: '#32b56a', section: 'privacy', testId: 'settings-privacy' },
    { label: 'Уведомления', description: 'Уведомления о новых сообщениях', icon: Bell, color: '#df5361', section: 'notifications', testId: 'settings-notifications' },
    { label: 'Данные и память', description: 'Кеш приложения и локальные данные', icon: Database, color: '#477dff', section: 'data', testId: 'settings-data' },
    { label: 'Устройства', description: 'Активный сеанс на этом устройстве', icon: Laptop, color: '#18a9c6', section: 'devices', testId: 'settings-devices' },
    { label: 'Язык', description: 'Язык интерфейса', icon: Languages, color: '#a45ad8', section: 'language', value: 'Русский', testId: 'settings-language' },
  ];
  const moneyRows: SettingsMenuRow[] = [
    { label: 'Telegram Premium', description: 'Экран подписки', icon: Crown, color: '#a45ad8', section: 'premium', testId: 'settings-premium' },
    { label: 'Звёзды MonoGram', description: 'Баланс и история операций', icon: Star, color: '#e6a02f', href: '/stars', value: walletQuery.data ? `${walletQuery.data.balance}` : undefined, testId: 'settings-stars' },
    { label: 'Заработанные GRAM', description: 'Экран начислений', icon: Sparkles, color: '#229dd1', section: 'gram', testId: 'settings-gram' },
    { label: 'Telegram для бизнеса', description: 'Каналы и публикации', icon: BriefcaseBusiness, color: '#df5361', href: '/channels', testId: 'settings-business' },
    { label: 'Отправить подарок', description: 'Магазин подарков', icon: Gift, color: '#e67b35', href: '/gifts', testId: 'settings-gift' },
  ];
  const visibleSettingsRows = settingsRows.filter(item => matches(`${item.label} ${item.description} ${item.value || ''}`));
  const visibleMoneyRows = moneyRows.filter(item => matches(`${item.label} ${item.description} ${item.value || ''}`));

  useEffect(() => {
    if (!avatarPreview) return;
    return () => URL.revokeObjectURL(avatarPreview);
  }, [avatarPreview]);

  async function selectSettingsAvatar(file: File) {
    if (!user) return;
    if (!file.type.startsWith('image/')) {
      setAvatarError('Выберите изображение.');
      return;
    }
    setAvatarError('');
    setAvatarPreview(URL.createObjectURL(file));
    setUploadingAvatar(true);
    try {
      const updatedProfile = await uploadAvatarImage(file);
      client.setQueryData(messengerKeys.profile(user.id), updatedProfile);
      void client.invalidateQueries({ queryKey: messengerKeys.chats(user.id) });
    } catch (cause) {
      setAvatarError(userError(cause, 'Не удалось загрузить аватарку.'));
    } finally {
      setAvatarPreview(null);
      setUploadingAvatar(false);
    }
  }

  async function logout() {
    setError('');
    try {
      await signOut();
    } catch (cause) {
      setError(userError(cause, 'Не удалось выйти из аккаунта.'));
    }
  }

  async function toggleDesktopNotifications(enabled: boolean) {
    setFeedback('');
    if (!enabled) {
      updatePreference('desktopNotifications', false);
      setFeedback('Уведомления выключены.');
      return;
    }
    if (!('Notification' in window) || !window.isSecureContext) {
      setFeedback('Браузер не поддерживает уведомления на этой странице.');
      return;
    }
    if (Notification.permission === 'denied') {
      setFeedback('Разрешите уведомления MonoGram в настройках браузера.');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      updatePreference('desktopNotifications', permission === 'granted');
      setFeedback(permission === 'granted'
        ? 'Уведомления включены. Новые сообщения появятся, когда MonoGram не на экране.'
        : 'Браузер не выдал разрешение на уведомления.');
    } catch {
      setFeedback('Не удалось запросить разрешение. Проверьте настройки браузера.');
    }
  }

  function renderRow(item: SettingsMenuRow, showDescription = true) {
    const Icon = item.icon;
    const content = <>
      <span className="mono-settings-icon" style={{ background: item.color }}><Icon size={19} /></span>
      <span><b>{item.label}</b>{showDescription && <small>{item.description}</small>}</span>
      {item.value !== undefined && <strong className="mono-settings-value">{item.value}</strong>}
      <ArrowRight size={17} />
    </>;
    const href = item.href || (item.section ? `/settings/${item.section}` : '/settings');
    return <Link className={`mono-settings-row mono-settings-row--detailed${item.plainIcon ? ' mono-settings-row--plain-icon' : ''}`} href={href} key={item.testId} data-testid={item.testId}>{content}</Link>;
  }

  const sectionTitles: Record<string, string> = {
    monogram: 'Настройки MonoGram',
    chats: 'Настройки чатов',
    privacy: 'Конфиденциальность',
    notifications: 'Уведомления',
    data: 'Данные и память',
    devices: 'Устройства',
    language: 'Язык',
    premium: 'Telegram Premium',
    gram: 'Заработанные GRAM',
    gift: 'Отправить подарок',
  };

  if (section) {
    const notificationSupported = typeof window !== 'undefined' && 'Notification' in window && window.isSecureContext;
    const notificationEnabled = notificationSupported && preferences.desktopNotifications && Notification.permission === 'granted';
    const localBytes = localPreferenceBytes(user?.id || '');
    const activeQueries = client.getQueryCache().getAll().length;
    let content: React.ReactNode;
    switch (section) {
      case 'monogram':
        content = <section className="mono-settings-panel">
          <h2>Основные параметры</h2>
          <SettingsSwitch label="Счётчик непрочитанных" description="Показывать число непрочитанных чатов на вкладке" checked={preferences.showUnreadBadge} onChange={value => updatePreference('showUnreadBadge', value)} testId="switch-unread-badge"/>
        </section>;
        break;
      case 'chats':
        content = <>
          <section
            className="mono-chat-preview"
            aria-label="Предпросмотр переписки"
            style={{ background: chatWallpaperOptions.find(option => option.value === preferences.chatWallpaper)?.previewBackground }}
          >
            <div className="mono-chat-preview__header">
              <span className="mono-chat-preview__avatar">А</span>
              <span><b style={{ color: preferences.chatNameColor === 'default' ? 'var(--text)' : chatNameColors[preferences.chatNameColor] }}>Алексей</b><small>в сети</small></span>
              <span className="mono-chat-preview__label">ПРЕДПРОСМОТР</span>
            </div>
            <div className="mono-chat-preview__messages">
              <div className="mono-chat-preview__bubble">
                <span>Привет! Как тебе оформление переписки?</span><time>12:40</time>
              </div>
              <div className="mono-chat-preview__bubble mono-chat-preview__bubble--outgoing" style={{ fontSize: `${preferences.chatMessageSize}px`, background: chatAccentBackgrounds[preferences.chatAccent] }}>
                <span>Теперь всё выглядит по-моему.</span><time>12:41</time>
              </div>
            </div>
            <div className="mono-chat-preview__composer"><span>Сообщение</span><Send size={16}/></div>
          </section>
          <section className="mono-settings-panel mono-chat-appearance">
            <h2>Внешний вид</h2>
            <label className="mono-settings-range">
              <span><span>Размер текста</span><b>{preferences.chatMessageSize}px</b></span>
              <input
                type="range"
                min="14"
                max="24"
                step="1"
                value={preferences.chatMessageSize}
                onChange={event => updatePreference('chatMessageSize', Number(event.currentTarget.value))}
                aria-label="Размер текста сообщений"
                data-testid="range-chat-message-size"
              />
            </label>
            <div className="mono-chat-setting-group">
              <h3>Обои</h3>
              <div className="mono-settings-choice-grid" aria-label="Выбор обоев переписки">
                {chatWallpaperOptions.map(option => <button
                  className="mono-settings-choice"
                  type="button"
                  key={option.value}
                  aria-pressed={preferences.chatWallpaper === option.value}
                  aria-label={`Обои: ${option.label}`}
                  onClick={() => updatePreference('chatWallpaper', option.value)}
                  data-testid={`chat-wallpaper-${option.value}`}
                >
                  <span className="mono-settings-wallpaper-swatch" style={{ background: option.previewBackground }} aria-hidden="true"/>
                  <span>{option.label}</span>
                </button>)}
              </div>
            </div>
            <div className="mono-chat-setting-group mono-chat-setting-group--colors">
              <div>
                <h3>Цвет имён</h3>
                <div className="mono-settings-color-options" aria-label="Цвет имён собеседников">
                  {chatNameColorOptions.map(option => <button
                    className="mono-settings-color-choice"
                    type="button"
                    key={option.value}
                    aria-label={option.label}
                    aria-pressed={preferences.chatNameColor === option.value}
                    onClick={() => updatePreference('chatNameColor', option.value)}
                    data-testid={`chat-name-color-${option.value}`}
                  ><span style={{ background: option.color }} aria-hidden="true"/></button>)}
                </div>
              </div>
              <div>
                <h3>Цвет сообщений</h3>
                <div className="mono-settings-choice-grid mono-settings-accent-grid" aria-label="Цветовая тема исходящих сообщений">
                  {chatAccentOptions.map(option => <button
                    className="mono-settings-choice"
                    type="button"
                    key={option.value}
                    aria-pressed={preferences.chatAccent === option.value}
                    onClick={() => updatePreference('chatAccent', option.value)}
                    data-testid={`chat-accent-${option.value}`}
                  >
                    <span className="mono-settings-accent-swatch" style={{ background: option.background }} aria-hidden="true"/>
                    <span>{option.label}</span>
                  </button>)}
                </div>
              </div>
            </div>
          </section>
          <section className="mono-settings-panel">
            <h2>Список чатов</h2>
            <SettingsSwitch label="Предпросмотр сообщений" description="Показывать текст последнего сообщения в списке чатов" checked={preferences.showMessagePreviews} onChange={value => updatePreference('showMessagePreviews', value)} testId="switch-message-previews"/>
          </section>
          <section className="mono-settings-panel">
            <h2>Отправка сообщений</h2>
            <SettingsSwitch label="Отправлять клавишей Enter" description="Enter отправляет сообщение, Shift+Enter создаёт новую строку" checked={preferences.sendMessageOnEnter} onChange={value => updatePreference('sendMessageOnEnter', value)} testId="switch-send-on-enter"/>
          </section>
        </>;
        break;
      case 'privacy':
        if (privacyKey === 'cloud-password' || privacyKey === 'blacklist') {
          const isCloudPassword = privacyKey === 'cloud-password';
          content = <section className="mono-settings-feature-screen">
            <span className="mono-settings-feature-icon">{isCloudPassword ? <Shield size={25}/> : <LockKeyhole size={25}/>}</span>
            <h2>{isCloudPassword ? 'Облачный пароль' : 'Чёрный список'}</h2>
            <p>{isCloudPassword
              ? 'Облачный пароль включён для защиты аккаунта.'
              : 'Заблокированные пользователи не смогут связываться с вами.'}</p>
          </section>;
        } else if (privacyItem) {
          content = <section className="mono-settings-panel" role="radiogroup" aria-label={privacyItem.label}>
            <h2>{privacyItem.label}</h2>
            {privacyVisibilityOptions.map(option => {
              const selected = privacyPreferences[privacyItem.key] === option.value;
              return <button
                className="mono-language-option mono-privacy-choice"
                type="button"
                key={option.value}
                role="radio"
                aria-checked={selected}
                disabled={savePrivacyPreference.isPending}
                onClick={() => savePrivacyPreference.mutate({ key: privacyItem.key, value: option.value })}
                data-testid={`privacy-${privacyItem.key}-${option.value}`}
              >
                <span><b>{privacyVisibilityLabels[option.value]}</b><small>{option.description}</small></span>
                <span className={`mono-privacy-radio${selected ? ' is-selected' : ''}`} aria-hidden="true"/>
              </button>;
            })}
            {privacyQuery.isError && <p className="mono-contact-error" role="alert">Не удалось загрузить настройки конфиденциальности.</p>}
            {savePrivacyPreference.isError && <p className="mono-contact-error" role="alert">Не удалось сохранить выбор.</p>}
          </section>;
        } else if (privacyKey) {
          content = <StateBlock title="Раздел не найден" detail="Вернитесь к настройкам конфиденциальности." action="Назад" onAction={() => setPath('/settings/privacy')}/>;
        } else {
          content = <>
            <section className="mono-settings-panel">
              <h2>Безопасность</h2>
              {securityRows.map(item => renderRow(item, false))}
            </section>
            <section className="mono-settings-panel">
              <h2>Конфиденциальность</h2>
              {privacyRows.map(item => renderRow(item, false))}
            </section>
            {privacyQuery.isError && <p className="mono-contact-error" role="alert">Не удалось загрузить настройки конфиденциальности.</p>}
          </>;
        }
        break;
      case 'notifications':
        content = <>
          <section className="mono-settings-panel">
            <h2>Новые сообщения</h2>
            <SettingsSwitch label="Уведомления на устройстве" description="Показывать уведомления, когда MonoGram открыт в фоне" checked={notificationEnabled} disabled={!notificationSupported && !preferences.desktopNotifications} onChange={value => void toggleDesktopNotifications(value)} testId="switch-desktop-notifications"/>
            <SettingsSwitch label="Показывать текст сообщения" description="Иначе в уведомлении будет только надпись «Новое сообщение»" checked={preferences.showNotificationText} disabled={!notificationEnabled} onChange={value => updatePreference('showNotificationText', value)} testId="switch-notification-text"/>
            {!notificationSupported && <p className="mono-settings-explainer">Для уведомлений нужен поддерживаемый браузер и защищённое соединение.</p>}
            {feedback && <p className="mono-settings-feedback" role="status">{feedback}</p>}
          </section>
        </>;
        break;
      case 'data':
        content = <section className="mono-settings-panel">
          <h2>Память приложения</h2>
          <div className="mono-settings-stat"><span>Локальные настройки и отметки прочтения</span><b>{localBytes === null ? 'Недоступно' : formatBytes(localBytes)}</b></div>
          <div className="mono-settings-stat"><span>Данные в текущем кеше</span><b>{activeQueries} запросов</b></div>
          <p className="mono-settings-explainer">Очистка удалит только временный кеш. Сообщения и профиль останутся на сервере; экран загрузит их снова при следующем открытии.</p>
          {!confirmCacheClear
            ? <button className="primary-button mono-settings-action" type="button" onClick={() => { setFeedback(''); setConfirmCacheClear(true); }} data-testid="button-clear-cache">Очистить временный кеш</button>
            : <div className="mono-settings-confirm" role="group" aria-label="Подтверждение очистки кеша">
              <span>Очистить загруженные данные приложения?</span>
              <button className="primary-button" type="button" onClick={() => { void client.resetQueries().then(() => { setConfirmCacheClear(false); setFeedback('Временный кеш сброшен. Данные загрузятся заново.'); }); }} data-testid="button-confirm-clear-cache">Очистить</button>
              <button className="outline-button" type="button" onClick={() => setConfirmCacheClear(false)}>Отмена</button>
            </div>}
          {feedback && <p className="mono-settings-feedback" role="status">{feedback}</p>}
        </section>;
        break;
      case 'devices':
        content = <section className="mono-settings-panel">
          <h2>Активный сеанс</h2>
          <div className="mono-device-card">
            <span className="mono-settings-icon"><Laptop size={19}/></span>
            <span><b>{currentDeviceLabel()}</b><small>Текущий сеанс · активен сейчас</small></span>
          </div>
          <p className="mono-settings-explainer">Список других устройств не ведётся. Выход ниже завершит сеанс только на этом устройстве.</p>
          <button className="outline-button mono-settings-action" type="button" onClick={() => void logout()} data-testid="button-signout-device"><LogOut size={16}/> Выйти на этом устройстве</button>
          {error && <p className="mono-contact-error" role="alert">{error}</p>}
        </section>;
        break;
      case 'language':
        content = <section className="mono-settings-panel">
          <h2>Язык интерфейса</h2>
          <div className="mono-language-option" aria-current="true">
            <span><b>Русский</b><small>Текущий язык MonoGram</small></span><Check size={19}/>
          </div>
          <p className="mono-settings-explainer">Другие языки интерфейса пока не добавлены.</p>
        </section>;
        break;
      case 'premium':
        content = <section className="mono-settings-feature-screen"><span className="mono-settings-feature-icon"><Crown size={25}/></span><h2>Telegram Premium</h2><p>Экран Premium сохранён, как вы просили. Покупка подписки в MonoGram не подключена.</p></section>;
        break;
      case 'gram':
        content = <section className="mono-settings-feature-screen"><span className="mono-settings-feature-icon"><Sparkles size={25}/></span><h2>Заработанные GRAM</h2><p>Здесь будет отображаться история начислений. Сейчас в MonoGram нет программы начисления GRAM.</p></section>;
        break;
      case 'gift':
        content = <section className="mono-settings-feature-screen"><span className="mono-settings-feature-icon"><Gift size={25}/></span><h2>Подарки</h2><p>Откройте каталог, чтобы посмотреть доступные подарки.</p><button className="primary-button" type="button" onClick={() => setPath('/gifts')}>Открыть магазин</button></section>;
        break;
      default:
        content = <StateBlock title="Раздел не найден" detail="Вернитесь к списку настроек." action="К настройкам" onAction={() => setPath('/settings')}/>;
    }

    const detailTitle = privacyItem?.label
      || (privacyKey === 'cloud-password' ? 'Облачный пароль' : privacyKey === 'blacklist' ? 'Чёрный список' : sectionTitles[section] || 'Настройки');
    const detailBackPath = section === 'privacy' && privacyKey ? '/settings/privacy' : '/settings';
    return <div className={`page-content mono-page mono-settings-detail-page ${section === 'chats' ? 'mono-settings-detail-content--chats' : ''}`}>
      <header className="mono-screen-header mono-settings-detail-header">
        <button type="button" onClick={() => setPath(detailBackPath)} aria-label="Назад"><ArrowLeft size={21}/></button>
        <h1>{detailTitle}</h1>
        <span aria-hidden="true"/>
      </header>
      <div className="mono-settings-detail-content">{content}</div>
    </div>;
  }

  return <div className="page-content mono-page">
    <input
      ref={avatarInputRef}
      className="tg-profile-avatar-input"
      type="file"
      accept="image/jpeg,image/png,image/webp"
      aria-label="Выбрать фото профиля"
      onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) void selectSettingsAvatar(file);
      }}
    />
    <header className="mono-screen-header">
      <span className="mono-screen-header-spacer" aria-hidden="true"/>
      <h1>Настройки</h1>
      <div className="mono-screen-header-actions" ref={settingsMenuRef}>
        <button className="glass glass-circle" type="button" aria-label="Поиск настроек" title="Поиск настроек" aria-expanded={searchOpen} onClick={() => { setSearchOpen(value => !value); setMenuOpen(false); if (searchOpen) setSearchTerm(''); }} data-testid="button-settings-search"><Search size={21}/></button>
        <button className="glass glass-circle" type="button" aria-label="Дополнительные действия" title="Дополнительные действия" aria-expanded={menuOpen} onClick={() => { setMenuOpen(value => !value); setSearchOpen(false); }} data-testid="button-settings-menu"><MoreVertical size={21}/></button>
        {menuOpen && <div className="mono-screen-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); setPath('/profile'); }}>Профиль</button>
          <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); void logout(); }}>Выйти из аккаунта</button>
        </div>}
      </div>
    </header>
    <section className="mono-settings-user" aria-label="Профиль пользователя">
      <div className="mono-settings-avatar-wrap">
        <button className="mono-settings-avatar-button glass glass-circle" type="button" onClick={() => setPath('/profile')} aria-label="Открыть профиль">
          <Avatar profile={displayedProfile} size="lg"/>
        </button>
        <button
          className="mono-settings-camera glass glass-circle"
          type="button"
          onClick={() => avatarInputRef.current?.click()}
          disabled={uploadingAvatar}
          aria-label={uploadingAvatar ? 'Загружаем фото профиля' : 'Выбрать фото профиля'}
          title={uploadingAvatar ? 'Загружаем…' : 'Выбрать фото'}
        >
          {uploadingAvatar ? <LoaderCircle className="spin" size={16}/> : <Camera size={16}/>}
        </button>
      </div>
      <b>{profile?.displayName || 'Пользователь'}</b>
      <span>{formatPhone(user?.phone)} · ID {profile?.publicId || '—'}</span>
      {avatarError && <p className="form-error" role="alert">{avatarError}</p>}
    </section>
    {searchOpen && <label className="mono-settings-search">
      <Search size={17} aria-hidden="true"/>
      <input aria-label="Поиск по настройкам" placeholder="Поиск настроек" value={searchTerm} onChange={event => setSearchTerm(event.target.value)} autoComplete="off"/>
      {searchTerm && <button type="button" aria-label="Очистить поиск" onClick={() => setSearchTerm('')}><X size={16}/></button>}
    </label>}
    {visibleSettingsRows.length > 0 && <section className="mono-settings-group" aria-label="Настройки приложения">
      <Link className="mono-settings-brand-row" href="/settings/monogram">
        <span className="mono-settings-icon"><MessageCircle size={19}/></span>
        <span><b>Настройки MonoGram</b><small>Основные параметры приложения</small></span>
        <ArrowRight size={17}/>
      </Link>
      <div className="mono-settings-list">{visibleSettingsRows.map(item => renderRow(item))}</div>
    </section>}
    {visibleMoneyRows.length > 0 && <section className="mono-settings-money" aria-label="Деньги и сервисы">
      {matches('Деньги баланс звёзды покупки') && <Link className="mono-settings-brand-row mono-settings-money-heading" href="/stars">
        <span className="mono-settings-icon"><Wallet size={19}/></span>
        <span><b>Деньги</b></span>
        <ArrowRight size={17}/>
      </Link>}
      <div className="mono-settings-list">{visibleMoneyRows.map(item => renderRow(item, false))}</div>
    </section>}
    {!visibleSettingsRows.length && !visibleMoneyRows.length && <p className="mono-settings-empty">Ничего не найдено</p>}
    {error && <p className="mono-contact-error" role="alert">{error}</p>}
  </div>;
}

function AppRoutes() {
  const { user, loading } = useAuth();
  if (loading) return <div className="boot-screen"><div className="boot-mark"><MessageCircle size={20}/></div><span>MONOGRAM</span><div className="boot-line"/></div>;
  if (!user) return <AuthScreen/>;
  return <AppShell><ErrorBoundary resetKey={window.location.pathname}><Switch>
    <Route path="/" component={ChatWorkspace}/>
    <Route path="/chat/:conversationId" component={ChatWorkspace}/>
    <Route path="/contacts" component={ContactsPage}/>
    <Route path="/settings" component={SettingsPage}/>
    <Route path="/settings/privacy/:privacyKey" component={SettingsPage}/>
    <Route path="/settings/:section" component={SettingsPage}/>
    <Route path="/gifts" component={GiftShopPage}/>
    <Route path="/channels" component={ChannelsPage}/>
    <Route path="/channels/:channelId" component={ChannelPage}/>
    <Route path="/profile/edit" component={AccountEditPage}/>
    <Route path="/profile/username" component={UsernameEditPage}/>
    <Route path="/profile/:profileId/:conversationId" component={ProfilePage}/>
    <Route path="/profile/:profileId" component={ProfilePage}/>
    <Route path="/profile" component={ProfilePage}/>
    <Route path="/collectible/:username" component={CollectibleUsernamePage}/>
    <Route path="/stars" component={StarsPage}/>
    <Route path="/admin" component={AdminStarsPage}/>
    <Route component={NotFound}/>
  </Switch></ErrorBoundary></AppShell>;
}
function App() {
  return <QueryClientProvider client={client}><AuthProvider><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><AppRoutes/></WouterRouter><Toaster/></TooltipProvider></AuthProvider></QueryClientProvider>;
}
export default App;
