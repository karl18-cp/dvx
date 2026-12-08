import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
} from 'react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { chatRequest } from '@/lib/divertext';

type LatestUnread = {
    id: number;
    conversation_id: number;
    sender_name: string;
    avatar: string;
    body: string;
    created_at: string;
    room_name: string;
};

type UnreadResponse = { count: number; latest: LatestUnread | null };
type DesktopPermission = NotificationPermission | 'unsupported';
type UnreadContextValue = {
    count: number;
    desktopEnabled: boolean;
    permission: DesktopPermission;
    toggleDesktopNotifications: () => Promise<void>;
};

const preferenceKey = 'divertext:desktop-notifications';
const currentPermission = (): DesktopPermission =>
    typeof window !== 'undefined' && 'Notification' in window
        ? Notification.permission
        : 'unsupported';
const UnreadContext = createContext<UnreadContextValue>({
    count: 0,
    desktopEnabled: false,
    permission: 'unsupported',
    toggleDesktopNotifications: async () => undefined,
});

export const useDiverTextUnread = () => useContext(UnreadContext).count;
export const useDiverTextNotifications = () => useContext(UnreadContext);

const openConversation = (roomId: number) => {
    window.focus();
    window.dispatchEvent(
        new CustomEvent('divertext:open', { detail: { roomId } }),
    );
};

export function DiverTextUnreadProvider({
    children,
    enabled = true,
}: {
    children: ReactNode;
    enabled?: boolean;
}) {
    const [count, setCount] = useState(0);
    const [permission, setPermission] =
        useState<DesktopPermission>(currentPermission);
    const [desktopEnabled, setDesktopEnabled] = useState(
        () =>
            currentPermission() === 'granted' &&
            window.localStorage.getItem(preferenceKey) === 'on',
    );
    const latestSeen = useRef<number | null>(null);
    const activeRoom = useRef<number | null>(null);
    const audio = useRef<AudioContext | null>(null);

    const sound = useCallback(() => {
        const AudioContextClass =
            window.AudioContext ||
            (
                window as typeof window & {
                    webkitAudioContext?: typeof AudioContext;
                }
            ).webkitAudioContext;

        if (!AudioContextClass) {
            return;
        }

        const context = audio.current ?? new AudioContextClass();
        audio.current = context;
        void context.resume().then(() => {
            const now = context.currentTime;
            [660, 880].forEach((frequency, index) => {
                const oscillator = context.createOscillator();
                const gain = context.createGain();
                oscillator.frequency.value = frequency;
                oscillator.type = 'sine';
                gain.gain.setValueAtTime(0.0001, now + index * 0.09);
                gain.gain.exponentialRampToValueAtTime(
                    0.12,
                    now + index * 0.09 + 0.015,
                );
                gain.gain.exponentialRampToValueAtTime(
                    0.0001,
                    now + index * 0.09 + 0.16,
                );
                oscillator.connect(gain).connect(context.destination);
                oscillator.start(now + index * 0.09);
                oscillator.stop(now + index * 0.09 + 0.17);
            });
        });
    }, []);

    const toggleDesktopNotifications = useCallback(async () => {
        if (!('Notification' in window)) {
            toast.error(
                'Desktop notifications are not supported by this browser.',
            );

            return;
        }

        if (desktopEnabled) {
            window.localStorage.setItem(preferenceKey, 'off');
            setDesktopEnabled(false);
            toast.success('DiverText sound and desktop alerts are muted.');

            return;
        }

        const next =
            Notification.permission === 'default'
                ? await Notification.requestPermission()
                : Notification.permission;
        setPermission(next);

        if (next !== 'granted') {
            window.localStorage.setItem(preferenceKey, 'off');
            toast.error(
                next === 'denied'
                    ? 'Allow notifications for this site in your browser settings.'
                    : 'Notification permission was not enabled.',
            );

            return;
        }

        window.localStorage.setItem(preferenceKey, 'on');
        setDesktopEnabled(true);
        sound();
        toast.success('DiverText sound and desktop alerts are on.');
    }, [desktopEnabled, sound]);

    useEffect(() => {
        if (!enabled) {
            return;
        }

        const controller = new AbortController();
        let pending = false;
        const refresh = async () => {
            if (pending) {
                return;
            }

            pending = true;

            try {
                const result = await chatRequest<UnreadResponse>(
                    '/divertext/unread',
                    'GET',
                    undefined,
                    controller.signal,
                );

                if (controller.signal.aborted) {
                    return;
                }

                setCount(result.count);
                const latest = result.latest;

                if (!latest) {
                    latestSeen.current ??= 0;

                    return;
                }

                if (latestSeen.current === null) {
                    latestSeen.current = latest.id;

                    return;
                }

                if (latest.id <= latestSeen.current) {
                    return;
                }

                latestSeen.current = latest.id;
                const alreadyViewing =
                    activeRoom.current === latest.conversation_id &&
                    document.visibilityState === 'visible' &&
                    document.hasFocus();

                if (alreadyViewing) {
                    return;
                }

                const open = () => openConversation(latest.conversation_id);

                if (document.visibilityState === 'visible') {
                    toast(latest.sender_name, {
                        description: `${latest.room_name}: ${latest.body}`,
                        duration: 7000,
                        action: { label: 'Open', onClick: open },
                    });
                }

                const notificationsOn =
                    'Notification' in window &&
                    Notification.permission === 'granted' &&
                    window.localStorage.getItem(preferenceKey) === 'on';

                if (notificationsOn) {
                    sound();
                    const notification = new Notification(
                        `${latest.sender_name} on DiverText`,
                        {
                            body: `${latest.room_name}: ${latest.body}`,
                            icon: latest.avatar || '/favicon.ico',
                            tag: `divertext-room-${latest.conversation_id}`,
                        },
                    );
                    notification.onclick = () => {
                        notification.close();
                        open();
                    };
                }
            } catch {
                /* Retain the last known unread count if disconnected. */
            } finally {
                pending = false;
            }
        };
        void refresh();
        const timer = window.setInterval(() => void refresh(), 8000);
        const update = () => void refresh();
        const trackRoom = (event: Event) => {
            activeRoom.current =
                (event as CustomEvent<{ roomId: number | null }>).detail
                    ?.roomId ?? null;
        };
        window.addEventListener('divertext:read', update);
        window.addEventListener('divertext:active-room', trackRoom);
        window.addEventListener('focus', update);
        document.addEventListener('visibilitychange', update);

        return () => {
            controller.abort();
            window.clearInterval(timer);
            window.removeEventListener('divertext:read', update);
            window.removeEventListener('divertext:active-room', trackRoom);
            window.removeEventListener('focus', update);
            document.removeEventListener('visibilitychange', update);
        };
    }, [enabled, sound]);

    return (
        <UnreadContext.Provider
            value={{
                count: enabled ? count : 0,
                desktopEnabled,
                permission,
                toggleDesktopNotifications,
            }}
        >
            {children}
        </UnreadContext.Provider>
    );
}
