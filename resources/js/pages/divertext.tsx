import { Head, usePage } from '@inertiajs/react';
import {
    Alert,
    Button,
    Dialog,
    DialogContent,
    DialogTitle,
    IconButton,
    TextField,
} from '@mui/material';
import {
    ArrowLeft,
    Download,
    FileText,
    ImagePlus,
    MessageCircle,
    MessagesSquare,
    Mic,
    Paperclip,
    Plus,
    RefreshCw,
    Search,
    Send,
    Square,
    Trash2,
    UserRoundCog,
    Users,
    X,
    ZoomIn,
    ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { chatRequest } from '@/lib/divertext';
import type { Auth } from '@/types';
import '../../css/divertext.css';

export type Room = {
    id: number;
    type: 'direct' | 'team' | 'group';
    name: string;
    subtitle: string;
    avatar: string;
    can_send: boolean;
    can_manage_members: boolean;
    unread_count: number;
    latest_message: {
        body: string;
        sender_name: string;
        created_at: string;
    } | null;
};
type Message = {
    id: number;
    sender_id: number | null;
    sender_name: string;
    avatar: string;
    body: string;
    created_at: string;
    attachments: {
        id: number;
        type: 'image' | 'audio' | 'file';
        name: string;
        mime_type: string;
        size_bytes: number;
        url: string;
    }[];
};
type PendingPhoto = { file: File; url: string };
type PendingAudio = { file: File; url: string };
type PendingFile = { file: File };
type Person = {
    id: number;
    name: string;
    username: string;
    role: string;
    avatar: string;
};
type MessagePage = { room: Room; messages: Message[]; has_more: boolean };
type MemberPage = { members: Person[] };
const initials = (name: string) =>
    name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join('');
const timeLabel = (value: string) =>
    new Date(value).toLocaleString('en-US', {
        timeZone: 'Asia/Manila',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
const fileSizeLabel = (bytes: number) => {
    if (bytes < 1024) {
        return `${bytes} B`;
    }

    if (bytes < 1024 * 1024) {
        return `${Math.ceil(bytes / 1024)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

function ChatAvatar({
    name,
    avatar,
    group = false,
}: {
    name: string;
    avatar: string;
    group?: boolean;
}) {
    return (
        <Avatar className="size-10 shrink-0">
            <AvatarImage src={avatar} alt={name} />
            <AvatarFallback className="bg-red-100 text-sm font-bold text-red-800">
                {group ? <Users size={19} /> : initials(name)}
            </AvatarFallback>
        </Avatar>
    );
}

export default function DiverText({
    initialRooms,
    initialRoomId = null,
    embedded = false,
}: {
    initialRooms: Room[];
    initialRoomId?: number | null;
    embedded?: boolean;
}) {
    const { auth } = usePage<{ auth: Auth }>().props;
    const [rooms, setRooms] = useState(initialRooms);
    const [selected, setSelected] = useState<Room | null>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState('all');
    const [drafts, setDrafts] = useState<Record<number, string>>({});
    const [loading, setLoading] = useState(false);
    const [olderLoading, setOlderLoading] = useState(false);
    const [hasOlder, setHasOlder] = useState(false);
    const [sending, setSending] = useState(false);
    const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
    const [pendingAudio, setPendingAudio] = useState<PendingAudio | null>(null);
    const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
    const [imageViewer, setImageViewer] = useState<
        Message['attachments'][number] | null
    >(null);
    const [imageZoom, setImageZoom] = useState(1);
    const [recording, setRecording] = useState(false);
    const [recordingSeconds, setRecordingSeconds] = useState(0);
    const [error, setError] = useState('');
    const [listError, setListError] = useState('');
    const [newOpen, setNewOpen] = useState(false);
    const [peopleSearch, setPeopleSearch] = useState('');
    const [people, setPeople] = useState<Person[]>([]);
    const [peopleLoading, setPeopleLoading] = useState(false);
    const [peopleError, setPeopleError] = useState('');
    const [starting, setStarting] = useState(false);
    const [groupOpen, setGroupOpen] = useState(false);
    const [groupName, setGroupName] = useState('');
    const [groupMembers, setGroupMembers] = useState<number[]>([]);
    const [manageOpen, setManageOpen] = useState(false);
    const [manageMembers, setManageMembers] = useState<number[]>([]);
    const [existingMembers, setExistingMembers] = useState<Person[]>([]);
    const [manageLoading, setManageLoading] = useState(false);
    const [manageSaving, setManageSaving] = useState(false);
    const active = useRef<number | null>(null);
    const loaded = useRef<Message[]>([]);
    const scroller = useRef<HTMLDivElement>(null);
    const atBottom = useRef(true);
    const lastRead = useRef<Record<number, number>>({});
    const pendingSend = useRef<{
        room: number;
        body: string;
        id: string;
    } | null>(null);
    const mounted = useRef(true);
    const photoInput = useRef<HTMLInputElement>(null);
    const fileInput = useRef<HTMLInputElement>(null);
    const mediaRecorder = useRef<MediaRecorder | null>(null);
    const mediaStream = useRef<MediaStream | null>(null);
    const audioChunks = useRef<Blob[]>([]);
    const recordingTimer = useRef<ReturnType<typeof setInterval> | null>(null);
    const openedFromNotification = useRef<number | null>(null);
    const roomId = selected?.id;
    useEffect(() => {
        mounted.current = true;

        return () => {
            mounted.current = false;
            active.current = null;

            if (recordingTimer.current) {
                clearInterval(recordingTimer.current);
            }

            if (mediaRecorder.current?.state === 'recording') {
                mediaRecorder.current.stop();
            }

            mediaStream.current?.getTracks().forEach((track) => track.stop());
        };
    }, []);

    const refreshRooms = useCallback(async () => {
        try {
            const next = await chatRequest<Room[]>('/divertext/rooms');

            if (!mounted.current) {
                return;
            }

            setRooms(next);
            setListError('');

            if (
                active.current &&
                !next.some((room) => room.id === active.current)
            ) {
                active.current = null;
                loaded.current = [];
                setSelected(null);
                setMessages([]);
                setListError(
                    'Your conversation access changed. Choose another conversation.',
                );
            }
        } catch (reason) {
            if (mounted.current) {
                setListError(
                    reason instanceof Error
                        ? reason.message
                        : 'Could not refresh conversations.',
                );
            }
        }
    }, []);
    useEffect(() => {
        const refresh = () => {
            if (document.visibilityState === 'visible') {
                void refreshRooms();
            }
        };
        const timer = window.setInterval(refresh, 6000);
        window.addEventListener('focus', refresh);

        return () => {
            window.clearInterval(timer);
            window.removeEventListener('focus', refresh);
        };
    }, [refreshRooms]);

    const markSeen = useCallback(
        async (id: number, last: number) => {
            const topDialog = Array.from(
                document.querySelectorAll('[role="dialog"]'),
            ).at(-1);

            if (
                (topDialog &&
                    (!embedded ||
                        topDialog.getAttribute('aria-labelledby') !==
                            'message-widget-title')) ||
                !last ||
                active.current !== id ||
                document.visibilityState !== 'visible' ||
                !document.hasFocus() ||
                !atBottom.current ||
                (lastRead.current[id] ?? 0) >= last
            ) {
                return;
            }

            try {
                await chatRequest(`/divertext/${id}/read`, 'PATCH', {
                    message_id: last,
                });

                if (!mounted.current) {
                    return;
                }

                lastRead.current[id] = Math.max(
                    lastRead.current[id] ?? 0,
                    last,
                );
                window.dispatchEvent(new Event('divertext:read'));
                void refreshRooms();
            } catch {
                /* Retry on the next visible refresh; keep the unread badge. */
            }
        },
        [refreshRooms, embedded],
    );

    const fetchMessages = useCallback(
        async (
            id: number,
            mode: 'initial' | 'new' | 'older',
            signal?: AbortSignal,
        ) => {
            const snapshot = loaded.current;
            const cursor =
                mode === 'older' ? snapshot[0]?.id : snapshot.at(-1)?.id;
            const query =
                mode === 'initial'
                    ? ''
                    : mode === 'older'
                      ? `?before=${cursor}`
                      : `?after=${cursor ?? 0}`;
            const previousHeight = scroller.current?.scrollHeight ?? 0;

            try {
                const data = await chatRequest<MessagePage>(
                    `/divertext/${id}/messages${query}`,
                    'GET',
                    undefined,
                    signal,
                );

                if (
                    active.current !== id ||
                    signal?.aborted ||
                    !mounted.current
                ) {
                    return;
                }

                const combined =
                    mode === 'initial'
                        ? data.messages
                        : [...loaded.current, ...data.messages];
                const next = [
                    ...new Map(
                        combined.map((message) => [message.id, message]),
                    ).values(),
                ].sort((a, b) => a.id - b.id);
                loaded.current = next;
                setMessages(next);
                setSelected(data.room);
                setError('');

                if (mode !== 'new') {
                    setHasOlder(data.has_more);
                }

                const scrollDown =
                    mode === 'initial' || (mode === 'new' && atBottom.current);
                requestAnimationFrame(() => {
                    if (active.current !== id || !scroller.current) {
                        return;
                    }

                    if (scrollDown) {
                        scroller.current.scrollTop =
                            scroller.current.scrollHeight;
                        atBottom.current = true;
                    }

                    if (mode === 'older') {
                        scroller.current.scrollTop +=
                            scroller.current.scrollHeight - previousHeight;
                    }

                    if (
                        mode !== 'older' &&
                        (!data.has_more || mode === 'initial')
                    ) {
                        void markSeen(id, next.at(-1)?.id ?? 0);
                    }
                });
            } catch (reason) {
                if (
                    active.current === id &&
                    !signal?.aborted &&
                    mounted.current
                ) {
                    setError(
                        reason instanceof Error
                            ? reason.message
                            : 'Unable to load messages.',
                    );
                }
            } finally {
                if (
                    active.current === id &&
                    mounted.current &&
                    !signal?.aborted
                ) {
                    setLoading(false);
                    setOlderLoading(false);
                }
            }
        },
        [markSeen],
    );

    useEffect(() => {
        if (!roomId) {
            return;
        }

        const controller = new AbortController();
        let running = false;
        const refresh = async (initial = false) => {
            if (
                running ||
                (!initial && document.visibilityState !== 'visible')
            ) {
                return;
            }

            running = true;
            await fetchMessages(
                roomId,
                initial ? 'initial' : 'new',
                controller.signal,
            );
            running = false;
        };
        const initial = window.setTimeout(() => void refresh(true), 0);
        const timer = window.setInterval(() => void refresh(), 4000);
        const focus = () => void refresh();
        window.addEventListener('focus', focus);

        return () => {
            controller.abort();
            window.clearTimeout(initial);
            window.clearInterval(timer);
            window.removeEventListener('focus', focus);
        };
    }, [roomId, fetchMessages]);

    useEffect(() => {
        if (!newOpen && !groupOpen && !manageOpen) {
            return;
        }

        const controller = new AbortController();
        const timer = window.setTimeout(
            async () => {
                setPeopleLoading(true);
                setPeopleError('');

                try {
                    const data = await chatRequest<Person[]>(
                        `/divertext/people?search=${encodeURIComponent(peopleSearch)}`,
                        'GET',
                        undefined,
                        controller.signal,
                    );

                    if (!controller.signal.aborted) {
                        setPeople(data);
                    }
                } catch (reason) {
                    if (!controller.signal.aborted) {
                        setPeopleError(
                            reason instanceof Error
                                ? reason.message
                                : 'Unable to search employees.',
                        );
                    }
                } finally {
                    if (!controller.signal.aborted) {
                        setPeopleLoading(false);
                    }
                }
            },
            peopleSearch.trim() === '' ? 0 : 250,
        );

        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [newOpen, groupOpen, manageOpen, peopleSearch]);

    const clearPendingMedia = useCallback(() => {
        setPendingPhotos((current) => {
            current.forEach((photo) => URL.revokeObjectURL(photo.url));

            return [];
        });
        setPendingAudio((current) => {
            if (current) {
                URL.revokeObjectURL(current.url);
            }

            return null;
        });
        setPendingFiles([]);

        if (recordingTimer.current) {
            clearInterval(recordingTimer.current);
            recordingTimer.current = null;
        }

        if (mediaRecorder.current?.state === 'recording') {
            mediaRecorder.current.onstop = null;
            mediaRecorder.current.stop();
        }

        mediaStream.current?.getTracks().forEach((track) => track.stop());
        mediaStream.current = null;
        mediaRecorder.current = null;
        audioChunks.current = [];
        setRecording(false);
        setRecordingSeconds(0);
    }, []);
    const choose = useCallback(
        (room: Room) => {
            if (active.current === room.id) {
                return;
            }

            clearPendingMedia();
            pendingSend.current = null;
            active.current = room.id;
            loaded.current = [];
            atBottom.current = true;
            setSelected(room);
            setMessages([]);
            setLoading(true);
            setHasOlder(false);
            setError('');
        },
        [clearPendingMedia],
    );
    useEffect(() => {
        if (
            !initialRoomId ||
            openedFromNotification.current === initialRoomId
        ) {
            return;
        }

        const room = rooms.find((item) => item.id === initialRoomId);

        if (room) {
            openedFromNotification.current = initialRoomId;
            choose(room);
        }
    }, [choose, initialRoomId, rooms]);
    useEffect(() => {
        window.dispatchEvent(
            new CustomEvent('divertext:active-room', {
                detail: { roomId: roomId ?? null },
            }),
        );

        return () => {
            window.dispatchEvent(
                new CustomEvent('divertext:active-room', {
                    detail: { roomId: null },
                }),
            );
        };
    }, [roomId]);
    const start = async (person: Person) => {
        setStarting(true);
        setPeopleError('');

        try {
            const room = await chatRequest<Room>('/divertext/direct', 'POST', {
                user_id: person.id,
            });

            if (!mounted.current) {
                return;
            }

            setRooms((current) => [
                room,
                ...current.filter((item) => item.id !== room.id),
            ]);
            choose(room);
            setNewOpen(false);
        } catch (reason) {
            setPeopleError(
                reason instanceof Error
                    ? reason.message
                    : 'Unable to start conversation.',
            );
        } finally {
            setStarting(false);
        }
    };
    const createGroup = async () => {
        if (!groupName.trim() || groupMembers.length < 2) {
            return;
        }

        setStarting(true);
        setPeopleError('');

        try {
            const room = await chatRequest<Room>('/divertext/groups', 'POST', {
                name: groupName.trim(),
                member_ids: groupMembers,
            });

            if (!mounted.current) {
                return;
            }

            setRooms((current) => [
                room,
                ...current.filter((item) => item.id !== room.id),
            ]);
            choose(room);
            setGroupOpen(false);
            setGroupName('');
            setGroupMembers([]);
        } catch (reason) {
            setPeopleError(
                reason instanceof Error
                    ? reason.message
                    : 'Unable to create group chat.',
            );
        } finally {
            setStarting(false);
        }
    };
    const openMemberManager = async () => {
        if (!selected?.can_manage_members) {
            return;
        }

        const room = selected;
        setManageOpen(true);
        setManageLoading(true);
        setExistingMembers([]);
        setManageMembers([]);
        setPeopleSearch('');
        setPeople([]);
        setPeopleError('');

        try {
            const data = await chatRequest<MemberPage>(
                `/divertext/${room.id}/members`,
            );

            if (!mounted.current || active.current !== room.id) {
                return;
            }

            setExistingMembers(data.members);
            setManageMembers(
                data.members
                    .filter((member) => member.id !== auth.user.id)
                    .map((member) => member.id),
            );
        } catch (reason) {
            setPeopleError(
                reason instanceof Error
                    ? reason.message
                    : 'Unable to load group members.',
            );
        } finally {
            if (mounted.current) {
                setManageLoading(false);
            }
        }
    };
    const saveMembers = async () => {
        if (
            !selected ||
            existingMembers.length === 0 ||
            manageMembers.length < 1
        ) {
            return;
        }

        const id = selected.id;
        setManageSaving(true);
        setPeopleError('');

        try {
            const room = await chatRequest<Room>(
                `/divertext/${id}/members`,
                'PATCH',
                { member_ids: manageMembers },
            );

            if (!mounted.current) {
                return;
            }

            setSelected(room);
            setRooms((current) =>
                current.map((item) => (item.id === room.id ? room : item)),
            );
            setManageOpen(false);
        } catch (reason) {
            setPeopleError(
                reason instanceof Error
                    ? reason.message
                    : 'Unable to update group members.',
            );
        } finally {
            if (mounted.current) {
                setManageSaving(false);
            }
        }
    };
    const selectPhotos = (files: FileList | null) => {
        if (!files) {
            return;
        }

        const selectedFiles = Array.from(files).filter((file) =>
            file.type.startsWith('image/'),
        );

        if (pendingPhotos.length + selectedFiles.length > 5) {
            setError('You can attach up to 5 photos in one message.');

            return;
        }

        setError('');
        setPendingPhotos((current) => [
            ...current,
            ...selectedFiles.map((file) => ({
                file,
                url: URL.createObjectURL(file),
            })),
        ]);
    };
    const removePhoto = (index: number) => {
        setPendingPhotos((current) => {
            const next = [...current];
            const [removed] = next.splice(index, 1);

            if (removed) {
                URL.revokeObjectURL(removed.url);
            }

            return next;
        });
    };
    const selectFiles = (files: FileList | null) => {
        if (!files) {
            return;
        }

        const selectedFiles = Array.from(files);
        const oversized = selectedFiles.find(
            (file) => file.size > 25 * 1024 * 1024,
        );

        if (oversized) {
            setError(`${oversized.name} is larger than the 25 MB limit.`);

            return;
        }

        if (pendingFiles.length + selectedFiles.length > 5) {
            setError('You can attach up to 5 files in one message.');

            return;
        }

        setError('');
        setPendingFiles((current) => [
            ...current,
            ...selectedFiles.map((file) => ({ file })),
        ]);
    };
    const removeFile = (index: number) => {
        setPendingFiles((current) =>
            current.filter((_, fileIndex) => fileIndex !== index),
        );
    };
    const removeAudio = () => {
        setPendingAudio((current) => {
            if (current) {
                URL.revokeObjectURL(current.url);
            }

            return null;
        });
    };
    const stopRecording = () => {
        if (mediaRecorder.current?.state === 'recording') {
            mediaRecorder.current.stop();
        }
    };
    const startRecording = async () => {
        if (recording) {
            stopRecording();

            return;
        }

        if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
            setError('Voice recording is not supported by this browser.');

            return;
        }

        try {
            removeAudio();
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: true,
            });
            const preferredType = [
                'audio/webm;codecs=opus',
                'audio/webm',
                'audio/ogg;codecs=opus',
            ].find((type) => MediaRecorder.isTypeSupported(type));
            const recorder = new MediaRecorder(
                stream,
                preferredType ? { mimeType: preferredType } : undefined,
            );
            mediaStream.current = stream;
            mediaRecorder.current = recorder;
            audioChunks.current = [];
            recorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    audioChunks.current.push(event.data);
                }
            };
            recorder.onstop = () => {
                const type = recorder.mimeType || 'audio/webm';
                const blob = new Blob(audioChunks.current, { type });
                const extension = type.includes('ogg') ? 'ogg' : 'webm';

                if (blob.size > 0 && mounted.current) {
                    const file = new File(
                        [blob],
                        `voice-message-${Date.now()}.${extension}`,
                        { type },
                    );
                    setPendingAudio({
                        file,
                        url: URL.createObjectURL(file),
                    });
                }

                stream.getTracks().forEach((track) => track.stop());
                mediaStream.current = null;
                mediaRecorder.current = null;
                audioChunks.current = [];

                if (recordingTimer.current) {
                    clearInterval(recordingTimer.current);
                    recordingTimer.current = null;
                }

                if (mounted.current) {
                    setRecording(false);
                }
            };
            recorder.start(500);
            setError('');
            setRecording(true);
            setRecordingSeconds(0);
            let elapsed = 0;
            recordingTimer.current = setInterval(() => {
                elapsed += 1;

                if (mounted.current) {
                    setRecordingSeconds(elapsed);
                }

                if (elapsed >= 300) {
                    stopRecording();
                }
            }, 1000);
        } catch {
            mediaStream.current?.getTracks().forEach((track) => track.stop());
            mediaStream.current = null;
            setRecording(false);
            setError(
                'Microphone access was unavailable. Check your browser permission and try again.',
            );
        }
    };
    const send = async () => {
        if (!selected || sending || loading || !selected.can_send) {
            return;
        }

        const id = selected.id;
        const body = (drafts[id] ?? '').trim();

        if (
            !body &&
            pendingPhotos.length === 0 &&
            !pendingAudio &&
            pendingFiles.length === 0
        ) {
            return;
        }

        if (
            pendingSend.current?.room !== id ||
            pendingSend.current.body !== body
        ) {
            pendingSend.current = { room: id, body, id: crypto.randomUUID() };
        }

        setSending(true);
        setError('');

        try {
            const payload = new FormData();
            payload.append('body', body);
            payload.append('request_id', pendingSend.current.id);
            pendingPhotos.forEach(({ file }) =>
                payload.append('photos[]', file),
            );

            if (pendingAudio) {
                payload.append('audio', pendingAudio.file);
            }

            pendingFiles.forEach(({ file }) => payload.append('files[]', file));

            await chatRequest<Message>(
                `/divertext/${id}/messages`,
                'POST',
                payload,
            );

            if (!mounted.current) {
                return;
            }

            pendingSend.current = null;
            setDrafts((current) => ({ ...current, [id]: '' }));
            clearPendingMedia();

            if (active.current === id) {
                atBottom.current = true;
                await fetchMessages(id, 'new');
            }

            void refreshRooms();
        } catch (reason) {
            if (active.current === id) {
                setError(
                    reason instanceof Error
                        ? reason.message
                        : 'Message was not sent. Please retry.',
                );
            }
        } finally {
            if (mounted.current) {
                setSending(false);
            }
        }
    };
    const filtered = rooms.filter(
        (room) =>
            (filter === 'all' || room.type === filter) &&
            `${room.name} ${room.subtitle}`
                .toLowerCase()
                .includes(search.toLowerCase()),
    );

    return (
        <>
            {!embedded && <Head title="DiverText" />}
            <main
                className={`flex min-h-0 min-w-0 flex-1 flex-col ${embedded ? 'gap-2 p-2' : 'divertext-workspace gap-4 p-3 sm:p-5 lg:p-6'}`}
            >
                <header className="flex shrink-0 items-center justify-between gap-3">
                    <div className={embedded ? 'hidden' : ''}>
                        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
                            <MessagesSquare className="text-red-800" />
                            DiverText
                        </h1>
                        <p className="mt-1 hidden text-sm text-slate-500 sm:block">
                            Stay connected with your colleagues and teams.
                        </p>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                        {['admin', 'team_leader'].includes(auth.user.role) && (
                            <Button
                                variant="outlined"
                                startIcon={<Users size={17} />}
                                onClick={() => {
                                    setGroupOpen(true);
                                    setGroupName('');
                                    setGroupMembers([]);
                                    setPeopleSearch('');
                                    setPeople([]);
                                    setPeopleError('');
                                }}
                            >
                                New group
                            </Button>
                        )}
                        <Button
                            variant="contained"
                            startIcon={<Plus size={17} />}
                            onClick={() => {
                                setNewOpen(true);
                                setPeopleSearch('');
                                setPeople([]);
                                setPeopleError('');
                            }}
                        >
                            New message
                        </Button>
                    </div>
                </header>
                <div
                    className={`grid min-h-0 flex-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ${embedded ? '' : 'md:grid-cols-[300px_minmax(0,1fr)] lg:grid-cols-[340px_minmax(0,1fr)]'}`}
                >
                    <aside
                        className={`${selected ? (embedded ? 'hidden' : 'hidden md:flex') : 'flex'} min-h-0 flex-col border-r border-slate-200`}
                    >
                        <div className="space-y-3 border-b border-slate-100 p-4">
                            <div className="relative">
                                <Search
                                    className="absolute top-3 left-3 text-slate-400"
                                    size={17}
                                />
                                <input
                                    aria-label="Search conversations"
                                    value={search}
                                    onChange={(event) =>
                                        setSearch(event.target.value)
                                    }
                                    placeholder="Search conversations"
                                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pr-3 pl-10 text-sm outline-red-700"
                                />
                            </div>
                            <div className="flex gap-2">
                                {[
                                    ['all', 'All'],
                                    ['direct', 'Direct'],
                                    ['team', 'Teams'],
                                    ['group', 'Groups'],
                                ].map(([value, label]) => (
                                    <button
                                        key={value}
                                        type="button"
                                        aria-pressed={filter === value}
                                        onClick={() => setFilter(value)}
                                        className={`rounded-full px-4 py-1.5 text-xs font-bold ${filter === value ? 'bg-red-800 text-white' : 'bg-slate-100 text-slate-600'}`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        {listError && (
                            <Alert severity="warning">{listError}</Alert>
                        )}
                        <div
                            className="min-h-0 flex-1 overflow-y-auto p-2"
                            aria-label="Conversations"
                        >
                            {filtered.map((room) => (
                                <button
                                    key={room.id}
                                    type="button"
                                    aria-label={`Open ${room.name}`}
                                    onClick={() => choose(room)}
                                    className={`mb-1 flex w-full items-center gap-3 rounded-xl p-3 text-left ${selected?.id === room.id ? 'bg-red-50 ring-1 ring-red-100 ring-inset' : 'hover:bg-slate-50'}`}
                                >
                                    <ChatAvatar
                                        name={room.name}
                                        avatar={room.avatar}
                                        group={room.type !== 'direct'}
                                    />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-bold text-slate-800">
                                            {room.name}
                                        </p>
                                        <p className="mt-1 truncate text-xs text-slate-500">
                                            {room.latest_message
                                                ? `${room.latest_message.sender_name}: ${room.latest_message.body}`
                                                : room.subtitle}
                                        </p>
                                    </div>
                                    {room.unread_count > 0 && (
                                        <span
                                            className="rounded-full bg-red-700 px-2 py-0.5 text-xs font-bold text-white"
                                            aria-label={`${room.unread_count} unread`}
                                        >
                                            {room.unread_count > 99
                                                ? '99+'
                                                : room.unread_count}
                                        </span>
                                    )}
                                </button>
                            ))}
                            {!filtered.length && (
                                <p className="px-4 py-10 text-center text-sm leading-6 text-slate-500">
                                    {search
                                        ? 'No conversations match your search.'
                                        : 'Start a direct message. Your assigned team chats will also appear here.'}
                                </p>
                            )}
                        </div>
                    </aside>
                    <section
                        className={`${selected ? 'flex' : embedded ? 'hidden' : 'hidden md:flex'} min-h-0 min-w-0 flex-col`}
                        aria-label="Chat"
                    >
                        {selected ? (
                            <>
                                <div className="flex shrink-0 items-center gap-3 border-b border-slate-200 p-4">
                                    <IconButton
                                        aria-label="Back to conversations"
                                        className={embedded ? '' : 'md:!hidden'}
                                        onClick={() => {
                                            active.current = null;
                                            setSelected(null);
                                            setMessages([]);
                                        }}
                                    >
                                        <ArrowLeft size={20} />
                                    </IconButton>
                                    <ChatAvatar
                                        name={selected.name}
                                        avatar={selected.avatar}
                                        group={selected.type !== 'direct'}
                                    />
                                    <div className="min-w-0 flex-1">
                                        <h2 className="truncate font-bold text-slate-900">
                                            {selected.name}
                                        </h2>
                                        <p className="truncate text-xs text-slate-500">
                                            {selected.type === 'team'
                                                ? 'Team members, team leader, and admins'
                                                : selected.type === 'group'
                                                  ? 'Private group conversation'
                                                  : 'Private conversation'}{' '}
                                            · {selected.subtitle}
                                        </p>
                                    </div>
                                    {selected.can_manage_members && (
                                        <Button
                                            variant="outlined"
                                            size="small"
                                            startIcon={
                                                <UserRoundCog size={17} />
                                            }
                                            onClick={() =>
                                                void openMemberManager()
                                            }
                                            className="!hidden sm:!inline-flex"
                                        >
                                            Members
                                        </Button>
                                    )}
                                    {selected.can_manage_members && (
                                        <IconButton
                                            aria-label="Manage group members"
                                            onClick={() =>
                                                void openMemberManager()
                                            }
                                            className="sm:!hidden"
                                        >
                                            <UserRoundCog size={19} />
                                        </IconButton>
                                    )}
                                    <IconButton
                                        aria-label="Refresh messages"
                                        disabled={loading}
                                        onClick={() =>
                                            void fetchMessages(
                                                selected.id,
                                                loaded.current.length
                                                    ? 'new'
                                                    : 'initial',
                                            )
                                        }
                                    >
                                        <RefreshCw size={18} />
                                    </IconButton>
                                </div>
                                {error && (
                                    <Alert
                                        severity="error"
                                        className="shrink-0"
                                    >
                                        {error}
                                    </Alert>
                                )}
                                <div
                                    ref={scroller}
                                    className="min-h-0 flex-1 overflow-y-auto bg-gradient-to-b from-red-50/40 to-slate-50 p-4 sm:p-6"
                                    onScroll={() => {
                                        const box = scroller.current;

                                        if (box) {
                                            atBottom.current =
                                                box.scrollHeight -
                                                    box.scrollTop -
                                                    box.clientHeight <
                                                60;

                                            if (
                                                atBottom.current &&
                                                active.current
                                            ) {
                                                void markSeen(
                                                    active.current,
                                                    loaded.current.at(-1)?.id ??
                                                        0,
                                                );
                                            }
                                        }
                                    }}
                                >
                                    {hasOlder && (
                                        <div className="mb-4 text-center">
                                            <Button
                                                size="small"
                                                disabled={olderLoading}
                                                onClick={() => {
                                                    setOlderLoading(true);
                                                    void fetchMessages(
                                                        selected.id,
                                                        'older',
                                                    );
                                                }}
                                            >
                                                {olderLoading
                                                    ? 'Loading…'
                                                    : 'Load older messages'}
                                            </Button>
                                        </div>
                                    )}
                                    {loading && (
                                        <p
                                            role="status"
                                            className="py-10 text-center text-sm text-slate-500"
                                        >
                                            Loading conversation…
                                        </p>
                                    )}
                                    {!loading && !messages.length && (
                                        <div className="py-16 text-center text-slate-500">
                                            <MessageCircle
                                                className="mx-auto mb-3 text-red-300"
                                                size={36}
                                            />
                                            <p className="font-semibold">
                                                Start the conversation
                                            </p>
                                            <p className="mt-2 text-sm">
                                                Say hello or share an update
                                                with {selected.name}.
                                            </p>
                                        </div>
                                    )}
                                    <div
                                        className="space-y-4"
                                        aria-label="Messages"
                                    >
                                        {messages.map((message) => {
                                            const own =
                                                message.sender_id ===
                                                auth.user.id;

                                            return (
                                                <div
                                                    key={message.id}
                                                    className={`flex ${own ? 'justify-end' : 'justify-start'}`}
                                                >
                                                    <div className="max-w-[90%] sm:max-w-[80%]">
                                                        <p
                                                            className={`mb-1 text-xs font-semibold text-slate-500 ${own ? 'text-right' : ''}`}
                                                        >
                                                            {own
                                                                ? 'You'
                                                                : message.sender_name}
                                                        </p>
                                                        <div
                                                            className={`divertext-message rounded-2xl px-4 py-3 text-sm leading-6 shadow-sm ${own ? 'rounded-tr-sm bg-red-800 text-white' : 'rounded-tl-sm border border-slate-200 bg-white text-slate-800'}`}
                                                        >
                                                            {message.attachments.some(
                                                                (attachment) =>
                                                                    attachment.type ===
                                                                    'image',
                                                            ) && (
                                                                <div className="mb-2 grid max-w-md grid-cols-2 gap-2 first:mt-0">
                                                                    {message.attachments
                                                                        .filter(
                                                                            (
                                                                                attachment,
                                                                            ) =>
                                                                                attachment.type ===
                                                                                'image',
                                                                        )
                                                                        .map(
                                                                            (
                                                                                attachment,
                                                                            ) => (
                                                                                <button
                                                                                    key={
                                                                                        attachment.id
                                                                                    }
                                                                                    type="button"
                                                                                    aria-label={`View ${attachment.name}`}
                                                                                    onClick={() => {
                                                                                        setImageViewer(
                                                                                            attachment,
                                                                                        );
                                                                                        setImageZoom(
                                                                                            1,
                                                                                        );
                                                                                    }}
                                                                                    className="overflow-hidden rounded-xl bg-black/5 text-left"
                                                                                >
                                                                                    <img
                                                                                        src={
                                                                                            attachment.url
                                                                                        }
                                                                                        alt={
                                                                                            attachment.name
                                                                                        }
                                                                                        loading="lazy"
                                                                                        className="aspect-square size-full object-cover transition hover:scale-[1.02]"
                                                                                    />
                                                                                </button>
                                                                            ),
                                                                        )}
                                                                </div>
                                                            )}
                                                            {message.attachments
                                                                .filter(
                                                                    (
                                                                        attachment,
                                                                    ) =>
                                                                        attachment.type ===
                                                                        'audio',
                                                                )
                                                                .map(
                                                                    (
                                                                        attachment,
                                                                    ) => (
                                                                        <audio
                                                                            key={
                                                                                attachment.id
                                                                            }
                                                                            controls
                                                                            preload="metadata"
                                                                            src={
                                                                                attachment.url
                                                                            }
                                                                            className="mb-2 h-10 w-full max-w-sm min-w-56"
                                                                        >
                                                                            Your
                                                                            browser
                                                                            cannot
                                                                            play
                                                                            this
                                                                            voice
                                                                            message.
                                                                        </audio>
                                                                    ),
                                                                )}
                                                            {message.attachments
                                                                .filter(
                                                                    (
                                                                        attachment,
                                                                    ) =>
                                                                        attachment.type ===
                                                                        'file',
                                                                )
                                                                .map(
                                                                    (
                                                                        attachment,
                                                                    ) => (
                                                                        <a
                                                                            key={
                                                                                attachment.id
                                                                            }
                                                                            href={
                                                                                attachment.url
                                                                            }
                                                                            download={
                                                                                attachment.name
                                                                            }
                                                                            className={`mb-2 flex max-w-sm items-center gap-3 rounded-xl border p-3 transition ${own ? 'border-white/25 bg-white/10 text-white hover:bg-white/20' : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'}`}
                                                                        >
                                                                            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-white/80 text-red-800">
                                                                                <FileText
                                                                                    size={
                                                                                        20
                                                                                    }
                                                                                />
                                                                            </span>
                                                                            <span className="min-w-0 flex-1">
                                                                                <span className="block truncate font-semibold">
                                                                                    {
                                                                                        attachment.name
                                                                                    }
                                                                                </span>
                                                                                <span
                                                                                    className={`block text-xs ${own ? 'text-white/70' : 'text-slate-500'}`}
                                                                                >
                                                                                    {fileSizeLabel(
                                                                                        attachment.size_bytes,
                                                                                    )}
                                                                                </span>
                                                                            </span>
                                                                            <Download
                                                                                size={
                                                                                    18
                                                                                }
                                                                                className="shrink-0"
                                                                            />
                                                                        </a>
                                                                    ),
                                                                )}
                                                            {message.body && (
                                                                <p className="break-words whitespace-pre-wrap">
                                                                    {
                                                                        message.body
                                                                    }
                                                                </p>
                                                            )}
                                                        </div>
                                                        <p
                                                            className={`mt-1 text-[10px] text-slate-400 ${own ? 'text-right' : ''}`}
                                                        >
                                                            {timeLabel(
                                                                message.created_at,
                                                            )}
                                                        </p>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                                <form
                                    className="shrink-0 border-t border-slate-200 bg-white p-3 sm:p-4"
                                    onSubmit={(event) => {
                                        event.preventDefault();
                                        void send();
                                    }}
                                >
                                    {!selected.can_send ? (
                                        <p className="text-sm text-slate-500">
                                            This employee is no longer active.
                                            Message history is still available.
                                        </p>
                                    ) : (
                                        <>
                                            <input
                                                ref={photoInput}
                                                type="file"
                                                accept="image/jpeg,image/png,image/webp,image/gif"
                                                multiple
                                                hidden
                                                onChange={(event) => {
                                                    selectPhotos(
                                                        event.target.files,
                                                    );
                                                    event.target.value = '';
                                                }}
                                            />
                                            <input
                                                ref={fileInput}
                                                type="file"
                                                accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,.rtf,.zip,.mp3,.wav,.m4a,.ogg,.webm,.mp4,.mov"
                                                multiple
                                                hidden
                                                onChange={(event) => {
                                                    selectFiles(
                                                        event.target.files,
                                                    );
                                                    event.target.value = '';
                                                }}
                                            />
                                            {pendingPhotos.length > 0 && (
                                                <div className="mb-3 flex flex-wrap gap-2">
                                                    {pendingPhotos.map(
                                                        (photo, index) => (
                                                            <div
                                                                key={`${photo.file.name}-${photo.file.lastModified}-${index}`}
                                                                className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                                                            >
                                                                <img
                                                                    src={
                                                                        photo.url
                                                                    }
                                                                    alt="Photo ready to send"
                                                                    className="size-20 object-cover"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    aria-label="Remove photo"
                                                                    onClick={() =>
                                                                        removePhoto(
                                                                            index,
                                                                        )
                                                                    }
                                                                    className="absolute top-1 right-1 grid size-7 place-items-center rounded-full bg-black/70 text-white transition hover:bg-red-700"
                                                                >
                                                                    <X
                                                                        size={
                                                                            14
                                                                        }
                                                                    />
                                                                </button>
                                                            </div>
                                                        ),
                                                    )}
                                                    <span className="self-end pb-1 text-xs font-medium text-slate-500">
                                                        {pendingPhotos.length}/5
                                                        photos
                                                    </span>
                                                </div>
                                            )}
                                            {pendingAudio && (
                                                <div className="mb-3 flex items-center gap-2 rounded-xl border border-red-100 bg-red-50 p-2">
                                                    <audio
                                                        controls
                                                        preload="metadata"
                                                        src={pendingAudio.url}
                                                        className="h-10 min-w-0 flex-1"
                                                    />
                                                    <IconButton
                                                        type="button"
                                                        aria-label="Remove voice recording"
                                                        onClick={removeAudio}
                                                        size="small"
                                                    >
                                                        <Trash2 size={17} />
                                                    </IconButton>
                                                </div>
                                            )}
                                            {pendingFiles.length > 0 && (
                                                <div className="mb-3 grid gap-2 sm:grid-cols-2">
                                                    {pendingFiles.map(
                                                        ({ file }, index) => (
                                                            <div
                                                                key={`${file.name}-${file.lastModified}-${index}`}
                                                                className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2"
                                                            >
                                                                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white text-red-800 shadow-sm">
                                                                    <FileText
                                                                        size={
                                                                            18
                                                                        }
                                                                    />
                                                                </span>
                                                                <span className="min-w-0 flex-1">
                                                                    <span className="block truncate text-xs font-semibold text-slate-800">
                                                                        {
                                                                            file.name
                                                                        }
                                                                    </span>
                                                                    <span className="block text-[10px] text-slate-500">
                                                                        {fileSizeLabel(
                                                                            file.size,
                                                                        )}
                                                                    </span>
                                                                </span>
                                                                <IconButton
                                                                    type="button"
                                                                    aria-label={`Remove ${file.name}`}
                                                                    onClick={() =>
                                                                        removeFile(
                                                                            index,
                                                                        )
                                                                    }
                                                                    size="small"
                                                                >
                                                                    <X
                                                                        size={
                                                                            16
                                                                        }
                                                                    />
                                                                </IconButton>
                                                            </div>
                                                        ),
                                                    )}
                                                </div>
                                            )}
                                            {recording && (
                                                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-red-700">
                                                    <span className="size-2 animate-pulse rounded-full bg-red-600" />
                                                    Recording{' '}
                                                    {Math.floor(
                                                        recordingSeconds / 60,
                                                    )}
                                                    :
                                                    {String(
                                                        recordingSeconds % 60,
                                                    ).padStart(2, '0')}
                                                </div>
                                            )}
                                            <div className="flex items-end gap-2">
                                                <IconButton
                                                    type="button"
                                                    aria-label="Attach photos"
                                                    title="Attach up to 5 photos"
                                                    disabled={
                                                        sending ||
                                                        pendingPhotos.length >=
                                                            5
                                                    }
                                                    onClick={() =>
                                                        photoInput.current?.click()
                                                    }
                                                    sx={{
                                                        width: 48,
                                                        height: 48,
                                                        border: '1px solid',
                                                        borderColor: 'divider',
                                                    }}
                                                >
                                                    <ImagePlus size={20} />
                                                </IconButton>
                                                <IconButton
                                                    type="button"
                                                    aria-label={
                                                        recording
                                                            ? 'Stop voice recording'
                                                            : 'Record voice message'
                                                    }
                                                    title={
                                                        recording
                                                            ? 'Stop recording'
                                                            : 'Record voice message'
                                                    }
                                                    disabled={sending}
                                                    onClick={() =>
                                                        void startRecording()
                                                    }
                                                    color={
                                                        recording
                                                            ? 'error'
                                                            : 'default'
                                                    }
                                                    sx={{
                                                        width: 48,
                                                        height: 48,
                                                        border: '1px solid',
                                                        borderColor: recording
                                                            ? 'error.main'
                                                            : 'divider',
                                                    }}
                                                >
                                                    {recording ? (
                                                        <Square
                                                            size={18}
                                                            fill="currentColor"
                                                        />
                                                    ) : (
                                                        <Mic size={20} />
                                                    )}
                                                </IconButton>
                                                <IconButton
                                                    type="button"
                                                    aria-label="Attach files"
                                                    title="Attach documents, recordings, or other files"
                                                    disabled={
                                                        sending ||
                                                        pendingFiles.length >= 5
                                                    }
                                                    onClick={() =>
                                                        fileInput.current?.click()
                                                    }
                                                    sx={{
                                                        width: 48,
                                                        height: 48,
                                                        border: '1px solid',
                                                        borderColor: 'divider',
                                                    }}
                                                >
                                                    <Paperclip size={20} />
                                                </IconButton>
                                                <TextField
                                                    fullWidth
                                                    multiline
                                                    minRows={1}
                                                    maxRows={4}
                                                    placeholder="Write a message…"
                                                    value={
                                                        drafts[selected.id] ??
                                                        ''
                                                    }
                                                    disabled={sending}
                                                    onChange={(event) =>
                                                        setDrafts(
                                                            (current) => ({
                                                                ...current,
                                                                [selected.id]:
                                                                    event.target
                                                                        .value,
                                                            }),
                                                        )
                                                    }
                                                    slotProps={{
                                                        htmlInput: {
                                                            'aria-label':
                                                                'Message',
                                                            maxLength: 4000,
                                                        },
                                                    }}
                                                    onKeyDown={(event) => {
                                                        if (
                                                            event.key ===
                                                                'Enter' &&
                                                            !event.shiftKey &&
                                                            !event.nativeEvent
                                                                .isComposing
                                                        ) {
                                                            event.preventDefault();
                                                            void send();
                                                        }
                                                    }}
                                                />
                                                <Button
                                                    type="submit"
                                                    variant="contained"
                                                    aria-label="Send message"
                                                    disabled={
                                                        sending ||
                                                        loading ||
                                                        (!(
                                                            drafts[
                                                                selected.id
                                                            ] ?? ''
                                                        ).trim() &&
                                                            pendingPhotos.length ===
                                                                0 &&
                                                            !pendingAudio &&
                                                            pendingFiles.length ===
                                                                0)
                                                    }
                                                    sx={{
                                                        minWidth: 48,
                                                        height: 48,
                                                    }}
                                                >
                                                    <Send size={20} />
                                                </Button>
                                            </div>
                                            <p className="mt-2 text-[10px] text-slate-400">
                                                Enter to send · Up to 5 photos ·
                                                Up to 5 files Â· Voice recording
                                                up to 5 minutes ·{' '}
                                                {
                                                    (drafts[selected.id] ?? '')
                                                        .length
                                                }
                                                /4,000
                                            </p>
                                        </>
                                    )}
                                </form>
                            </>
                        ) : (
                            <div className="m-auto p-10 text-center">
                                <MessagesSquare
                                    size={52}
                                    className="mx-auto mb-5 text-red-200"
                                />
                                <h2 className="text-xl font-bold text-slate-800">
                                    Your team, one conversation away
                                </h2>
                                <p className="mt-3 max-w-sm text-sm leading-6 text-slate-500">
                                    Choose a conversation or start a new direct
                                    message. Messages update automatically.
                                </p>
                            </div>
                        )}
                    </section>
                </div>
            </main>
            <Dialog
                open={Boolean(imageViewer)}
                onClose={() => setImageViewer(null)}
                fullWidth
                maxWidth="xl"
                slotProps={{
                    paper: {
                        sx: {
                            borderRadius: 3,
                            height: { xs: '92dvh', sm: '88dvh' },
                            bgcolor: '#0f1117',
                            color: 'white',
                            overflow: 'hidden',
                        },
                    },
                }}
            >
                <DialogTitle
                    sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1,
                        minHeight: 64,
                        pr: 2,
                        borderBottom: '1px solid rgba(255,255,255,.12)',
                    }}
                >
                    <span className="min-w-0 flex-1 truncate text-base font-semibold">
                        {imageViewer?.name ?? 'Photo'}
                    </span>
                    <IconButton
                        aria-label="Zoom out"
                        title="Zoom out"
                        disabled={imageZoom <= 0.5}
                        onClick={() =>
                            setImageZoom((zoom) => Math.max(0.5, zoom - 0.25))
                        }
                        sx={{ color: 'white' }}
                    >
                        <ZoomOut size={20} />
                    </IconButton>
                    <button
                        type="button"
                        className="min-w-14 rounded-lg border border-white/20 px-2 py-1 text-xs font-semibold text-white hover:bg-white/10"
                        onClick={() => setImageZoom(1)}
                        title="Reset zoom"
                    >
                        {Math.round(imageZoom * 100)}%
                    </button>
                    <IconButton
                        aria-label="Zoom in"
                        title="Zoom in"
                        disabled={imageZoom >= 3}
                        onClick={() =>
                            setImageZoom((zoom) => Math.min(3, zoom + 0.25))
                        }
                        sx={{ color: 'white' }}
                    >
                        <ZoomIn size={20} />
                    </IconButton>
                    {imageViewer && (
                        <a
                            href={imageViewer.url}
                            download={imageViewer.name}
                            aria-label="Download photo"
                            title="Download photo"
                            className="grid size-10 place-items-center rounded-full text-white transition hover:bg-white/10"
                        >
                            <Download size={20} />
                        </a>
                    )}
                    <IconButton
                        aria-label="Close photo viewer"
                        title="Close"
                        onClick={() => setImageViewer(null)}
                        sx={{ color: 'white' }}
                    >
                        <X size={22} />
                    </IconButton>
                </DialogTitle>
                <DialogContent
                    onWheel={(event) => {
                        if (!event.ctrlKey) {
                            return;
                        }

                        event.preventDefault();
                        setImageZoom((zoom) =>
                            Math.min(
                                3,
                                Math.max(
                                    0.5,
                                    zoom + (event.deltaY < 0 ? 0.25 : -0.25),
                                ),
                            ),
                        );
                    }}
                    sx={{
                        display: 'grid',
                        placeItems: 'center',
                        overflow: 'auto',
                        p: { xs: 1, sm: 2 },
                        bgcolor: '#090b10',
                    }}
                >
                    {imageViewer && (
                        <img
                            src={imageViewer.url}
                            alt={imageViewer.name}
                            className="max-h-full max-w-full object-contain transition-transform duration-150"
                            style={{ transform: `scale(${imageZoom})` }}
                            draggable={false}
                        />
                    )}
                </DialogContent>
            </Dialog>
            <Dialog
                open={newOpen}
                onClose={() => {
                    if (!starting) {
                        setNewOpen(false);
                    }
                }}
                fullWidth
                maxWidth="sm"
                scroll="paper"
                slotProps={{
                    paper: { sx: { borderRadius: 3, maxHeight: '85dvh' } },
                }}
            >
                <DialogTitle sx={{ fontWeight: 800, pr: 7 }}>
                    New direct message
                </DialogTitle>
                <IconButton
                    aria-label="Close new message"
                    disabled={starting}
                    onClick={() => setNewOpen(false)}
                    sx={{ position: 'absolute', right: 12, top: 12 }}
                >
                    <X size={20} />
                </IconButton>
                <DialogContent dividers>
                    <TextField
                        fullWidth
                        autoFocus
                        label="Search employee name or ID"
                        value={peopleSearch}
                        onChange={(event) =>
                            setPeopleSearch(event.target.value)
                        }
                        slotProps={{ htmlInput: { maxLength: 100 } }}
                    />
                    <p className="mt-3 text-xs text-slate-500">
                        Select an active employee. Showing up to 50 matches.
                    </p>
                    {peopleError && (
                        <Alert severity="error" sx={{ mt: 2 }}>
                            {peopleError}
                        </Alert>
                    )}
                    <div className="mt-4 space-y-1">
                        {peopleLoading && (
                            <p
                                role="status"
                                className="py-4 text-center text-sm text-slate-500"
                            >
                                Searching…
                            </p>
                        )}
                        {people.map((person) => (
                            <button
                                type="button"
                                key={person.id}
                                disabled={starting}
                                onClick={() => void start(person)}
                                className="flex w-full items-center gap-3 rounded-xl p-3 text-left hover:bg-red-50 disabled:opacity-50"
                            >
                                <ChatAvatar
                                    name={person.name}
                                    avatar={person.avatar}
                                />
                                <div className="min-w-0">
                                    <p className="font-semibold break-words text-slate-800">
                                        {person.name}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                        {person.username} ·{' '}
                                        {person.role.replaceAll('_', ' ')}
                                    </p>
                                </div>
                            </button>
                        ))}
                        {!peopleLoading && !people.length && (
                            <p className="py-6 text-center text-sm text-slate-500">
                                No employees found.
                            </p>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
            <Dialog
                open={groupOpen}
                onClose={() => {
                    if (!starting) {
                        setGroupOpen(false);
                    }
                }}
                fullWidth
                maxWidth="sm"
                scroll="paper"
                slotProps={{
                    paper: { sx: { borderRadius: 3, maxHeight: '88dvh' } },
                }}
            >
                <DialogTitle sx={{ fontWeight: 800, pr: 7 }}>
                    Create group chat
                </DialogTitle>
                <IconButton
                    aria-label="Close group chat form"
                    disabled={starting}
                    onClick={() => setGroupOpen(false)}
                    sx={{ position: 'absolute', right: 12, top: 12 }}
                >
                    <X size={20} />
                </IconButton>
                <DialogContent dividers>
                    <TextField
                        fullWidth
                        autoFocus
                        label="Group name"
                        value={groupName}
                        onChange={(event) => setGroupName(event.target.value)}
                        slotProps={{ htmlInput: { maxLength: 80 } }}
                    />
                    <TextField
                        fullWidth
                        label="Search employee name or ID"
                        value={peopleSearch}
                        onChange={(event) =>
                            setPeopleSearch(event.target.value)
                        }
                        sx={{ mt: 2 }}
                        slotProps={{ htmlInput: { maxLength: 100 } }}
                    />
                    <div className="mt-3 flex items-center justify-between gap-3 text-xs text-slate-500">
                        <span>
                            Select at least two coworkers. You are included
                            automatically.
                        </span>
                        <strong className="shrink-0 text-red-800">
                            {groupMembers.length} selected
                        </strong>
                    </div>
                    {peopleError && (
                        <Alert severity="error" sx={{ mt: 2 }}>
                            {peopleError}
                        </Alert>
                    )}
                    <div className="mt-4 space-y-1">
                        {peopleLoading && (
                            <p
                                role="status"
                                className="py-4 text-center text-sm text-slate-500"
                            >
                                Searching…
                            </p>
                        )}
                        {people.map((person) => {
                            const checked = groupMembers.includes(person.id);

                            return (
                                <label
                                    key={person.id}
                                    className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${checked ? 'border-red-200 bg-red-50' : 'border-transparent hover:bg-slate-50'}`}
                                >
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={starting}
                                        onChange={() =>
                                            setGroupMembers((current) =>
                                                checked
                                                    ? current.filter(
                                                          (id) =>
                                                              id !== person.id,
                                                      )
                                                    : [...current, person.id],
                                            )
                                        }
                                        className="size-4 accent-red-700"
                                    />
                                    <ChatAvatar
                                        name={person.name}
                                        avatar={person.avatar}
                                    />
                                    <span className="min-w-0">
                                        <span className="block font-semibold break-words text-slate-800">
                                            {person.name}
                                        </span>
                                        <span className="block text-xs text-slate-500">
                                            {person.username} ·{' '}
                                            {person.role.replaceAll('_', ' ')}
                                        </span>
                                    </span>
                                </label>
                            );
                        })}
                        {!peopleLoading && !people.length && (
                            <p className="py-6 text-center text-sm text-slate-500">
                                No employees found.
                            </p>
                        )}
                    </div>
                    <Button
                        fullWidth
                        variant="contained"
                        disabled={
                            starting ||
                            groupName.trim().length < 2 ||
                            groupMembers.length < 2
                        }
                        onClick={() => void createGroup()}
                        sx={{ mt: 2, minHeight: 46, borderRadius: 2 }}
                    >
                        {starting ? 'Creating group…' : 'Create group chat'}
                    </Button>
                </DialogContent>
            </Dialog>
            <Dialog
                open={manageOpen}
                onClose={() => {
                    if (!manageSaving) {
                        setManageOpen(false);
                    }
                }}
                fullWidth
                maxWidth="sm"
                scroll="paper"
                slotProps={{
                    paper: { sx: { borderRadius: 3, maxHeight: '88dvh' } },
                }}
            >
                <DialogTitle sx={{ fontWeight: 800, pr: 7 }}>
                    Manage group members
                </DialogTitle>
                <IconButton
                    aria-label="Close member manager"
                    disabled={manageSaving}
                    onClick={() => setManageOpen(false)}
                    sx={{ position: 'absolute', right: 12, top: 12 }}
                >
                    <X size={20} />
                </IconButton>
                <DialogContent dividers>
                    <div className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-slate-700">
                        Check coworkers to add them or uncheck members to remove
                        them. Removed members immediately lose access to this
                        chat when you save.
                    </div>
                    <TextField
                        fullWidth
                        label="Search employee name or ID"
                        value={peopleSearch}
                        onChange={(event) =>
                            setPeopleSearch(event.target.value)
                        }
                        sx={{ mt: 2 }}
                        slotProps={{ htmlInput: { maxLength: 100 } }}
                    />
                    <div className="mt-3 flex items-center justify-between gap-3 text-xs text-slate-500">
                        <span>
                            Keep at least one other member in the group.
                        </span>
                        <strong className="shrink-0 text-red-800">
                            {manageMembers.length + 1} members
                        </strong>
                    </div>
                    {peopleError && (
                        <Alert severity="error" sx={{ mt: 2 }}>
                            {peopleError}
                        </Alert>
                    )}
                    <div className="mt-4 space-y-1">
                        {(manageLoading || peopleLoading) && (
                            <p
                                role="status"
                                className="py-4 text-center text-sm text-slate-500"
                            >
                                Loading members…
                            </p>
                        )}
                        {[
                            ...new Map(
                                [...existingMembers, ...people].map(
                                    (person) => [person.id, person],
                                ),
                            ).values(),
                        ]
                            .filter((person) => person.id !== auth.user.id)
                            .filter((person) =>
                                `${person.name} ${person.username}`
                                    .toLowerCase()
                                    .includes(peopleSearch.toLowerCase()),
                            )
                            .map((person) => {
                                const checked = manageMembers.includes(
                                    person.id,
                                );

                                return (
                                    <label
                                        key={person.id}
                                        className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${checked ? 'border-red-200 bg-red-50' : 'border-transparent hover:bg-slate-50'}`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={checked}
                                            disabled={
                                                manageSaving || manageLoading
                                            }
                                            onChange={() =>
                                                setManageMembers((current) =>
                                                    checked
                                                        ? current.filter(
                                                              (id) =>
                                                                  id !==
                                                                  person.id,
                                                          )
                                                        : [
                                                              ...current,
                                                              person.id,
                                                          ],
                                                )
                                            }
                                            className="size-4 accent-red-700"
                                        />
                                        <ChatAvatar
                                            name={person.name}
                                            avatar={person.avatar}
                                        />
                                        <span className="min-w-0">
                                            <span className="block font-semibold break-words text-slate-800">
                                                {person.name}
                                            </span>
                                            <span className="block text-xs text-slate-500">
                                                {person.username} ·{' '}
                                                {person.role.replaceAll(
                                                    '_',
                                                    ' ',
                                                )}
                                            </span>
                                        </span>
                                    </label>
                                );
                            })}
                    </div>
                    <Button
                        fullWidth
                        variant="contained"
                        disabled={
                            manageSaving ||
                            manageLoading ||
                            existingMembers.length === 0 ||
                            manageMembers.length < 1
                        }
                        onClick={() => void saveMembers()}
                        sx={{ mt: 2, minHeight: 46, borderRadius: 2 }}
                    >
                        {manageSaving ? 'Saving members…' : 'Save members'}
                    </Button>
                </DialogContent>
            </Dialog>
        </>
    );
}

DiverText.layout = {
    breadcrumbs: [{ title: 'DiverText', href: '/divertext' }],
};
