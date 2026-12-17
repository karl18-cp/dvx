import { Head, Link, router } from '@inertiajs/react';
import {
    Apple,
    ArrowLeft,
    Droplets,
    Coins,
    UnlockKeyhole,
    Heart,
    Home,
    Moon,
    ShoppingBag,
    Sun,
    Trees,
    Users,
} from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { PetPark } from '@/components/pet-park';
import { gameRequest } from '@/lib/mini-games';
import { bedCenter, petCenters, pixels, withBowls } from '@/lib/pet-art';
import type { Catalog, PetTouch, Resident } from '@/lib/pet-art';
import { furniture, playFetch } from '@/lib/pet-fetch';
import '../../css/pets.css';

type Pet = Resident & {
    coins: number;
    bond: number;
    listed: boolean;
    owned: string[];
    claims: Record<string, string>;
};
type Needs = { food: number; water: number };
type State = {
    needs: Needs | null;
    pet: Pet | null;
    today: string;
    appointments: number;
    allUnlocked: boolean;
};
type Neighbor = Resident & { id: number; owner: string };
type Village = { homes: Neighbor[]; more: boolean };
const base = '/mini-games/pets';
const tabs = ['Home', 'Store', 'Village'] as const;

function CareMeters({
    name,
    needs,
    fullAt,
    disabled,
    onCare,
}: {
    name: string;
    needs: Needs;
    fullAt: number;
    disabled: boolean;
    onCare: (
        action: string,
        data: Record<string, unknown>,
        message: string,
    ) => void;
}) {
    return (
        <div className="pet-needs">
            {(['food', 'water'] as const).map((key) => {
                const food = key === 'food';
                const value = needs[key];
                const full = value >= fullAt;
                const label = food ? 'Food' : 'Water';

                return (
                    <div key={key} className={'pet-need ' + key}>
                        <div>
                            {food ? (
                                <Apple size={16} />
                            ) : (
                                <Droplets size={16} />
                            )}{' '}
                            {label} <strong>{value}%</strong>
                        </div>
                        <progress aria-label={label} value={value} max={100} />
                        <button
                            disabled={disabled || full}
                            onClick={() =>
                                onCare(
                                    food ? 'feed' : 'drink',
                                    {},
                                    food ? 'Snack time!' : 'Water break!',
                                )
                            }
                        >
                            {full
                                ? food
                                    ? 'Full'
                                    : 'Hydrated'
                                : food
                                  ? 'Feed'
                                  : 'Give water'}
                        </button>
                        {value <= 25 && (
                            <small role="status">
                                {name} is {food ? 'hungry' : 'thirsty'}
                            </small>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

function PetTarget({
    buttonRef,
    x,
    name,
    onPet,
}: {
    buttonRef?: React.Ref<HTMLButtonElement>;
    x: number;
    name: string;
    onPet: (touch: PetTouch) => void;
}) {
    const stroke = useRef({ x: 0, y: 0, time: 0 });

    return (
        <button
            ref={buttonRef}
            type="button"
            className="pet-target"
            style={{ left: (100 * x) / 224 + '%' }}
            aria-label={'Pet ' + name}
            title={'Tap or stroke ' + name}
            onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0) {
                    return;
                }

                e.currentTarget.setPointerCapture(e.pointerId);
                // Recognize even a quick swipe before throttling continued strokes.
                stroke.current = {
                    x: e.clientX,
                    y: e.clientY,
                    time: -Infinity,
                };
                onPet({ x, lean: 0, rub: false });
            }}
            onPointerMove={(e) => {
                if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
                    return;
                }

                const last = stroke.current;
                const dx = e.clientX - last.x;

                if (
                    e.timeStamp - last.time < 100 ||
                    Math.hypot(dx, e.clientY - last.y) < 6
                ) {
                    return;
                }

                const bounds = e.currentTarget.getBoundingClientRect();

                if (
                    e.clientX < bounds.left ||
                    e.clientX > bounds.right ||
                    e.clientY < bounds.top ||
                    e.clientY > bounds.bottom
                ) {
                    return;
                }

                stroke.current = {
                    x: e.clientX,
                    y: e.clientY,
                    time: e.timeStamp,
                };
                onPet({ x, lean: Math.sign(dx) * 2, rub: true });
            }}
            onClick={(e) => {
                if (e.detail === 0) {
                    onPet({ x, lean: 0, rub: false });
                }
            }}
        />
    );
}

function Canvas({
    roam = false,
    onNap,
    onFeed,
    onDrink,
    pet,
    room = false,
    reaction,
    friend,
    sleep = false,
    category,
    item,
    place,
}: {
    roam?: boolean;
    onNap?: () => void;
    onFeed?: () => void;
    onDrink?: () => void;
    pet?: Resident;
    room?: boolean;
    reaction?: string;
    friend?: Resident;
    sleep?: boolean;
    category?: string;
    item?: string;
    place?: (x: number, y: number) => void;
}) {
    const ref = useRef<HTMLCanvasElement>(null);
    const petButton = useRef<HTMLButtonElement>(null);
    const ballButton = useRef<HTMLButtonElement>(null);
    const game = useRef<ReturnType<typeof playFetch> | null>(null);
    const active = room && roam && !friend && !place;
    const [touch, setTouch] = useState<PetTouch>();
    // Server saves return a fresh object. Keep the same running room for unchanged artwork.
    const roomKey =
        active && pet ? JSON.stringify([pet.species, pet.equipped]) : '';
    const currentPet = useEffectEvent(() => pet);
    useEffect(() => {
        const resident = currentPet();

        if (!roomKey || !resident) {
            return;
        }

        const fetchGame = playFetch(
            ref.current!,
            petButton.current!,
            ballButton.current!,
            resident,
        );
        game.current = fetchGame;

        return () => {
            fetchGame.dispose();
            game.current = null;
        };
    }, [roomKey]);
    useEffect(() => {
        game.current?.setBond(pet?.bond);
    }, [pet?.bond, roomKey]);
    useEffect(() => {
        game.current?.nap(sleep);
    }, [sleep, roomKey]);
    useEffect(() => {
        if (reaction) {
            game.current?.react(reaction);
        }
    }, [reaction]);
    useEffect(() => {
        if (touch) {
            game.current?.react('', touch);
        }
    }, [touch]);
    useEffect(() => {
        if (!touch) {
            return;
        }

        const timer = window.setTimeout(() => setTouch(undefined), 1100);

        return () => window.clearTimeout(timer);
    }, [touch]);
    useEffect(() => {
        if (active) {
            return;
        }

        const el = ref.current!;
        const ctx = el.getContext('2d')!;
        ctx.clearRect(0, 0, el.width, el.height);
        const art = pixels(ctx);

        if (room && pet) {
            const reduced = window.matchMedia(
                '(prefers-reduced-motion: reduce)',
            ).matches;
            const contact = place ? undefined : touch;
            const pose = contact && reduced ? { ...contact, lean: 0 } : contact;
            art.room(pet, sleep, friend, 0, pose);

            if ((reaction || contact) && !sleep && !reduced) {
                const frames = contact
                    ? contact.rub
                        ? [2, 3, 1, 0]
                        : [-2, -5, -4, -1, 1, 0]
                    : reaction === 'feed'
                      ? [2, 4, 2, 0, 2, 4, 2, 0]
                      : [-4, -7, -8, -7, -4, 0, -3, -5, -3, 0];
                const timers = frames.map((offset, i) =>
                    window.setTimeout(
                        () => art.room(pet, false, friend, offset, pose),
                        i * 85,
                    ),
                );

                return () => timers.forEach(clearTimeout);
            }
        } else if (pet) {
            art.animal(pet, 32, 56);
        } else if (category && item) {
            art.preview(category, item);
        }
    }, [
        active,
        category,
        item,
        pet,
        room,
        friend,
        sleep,
        reaction,
        touch,
        place,
    ]);

    return (
        <>
            <canvas
                ref={ref}
                width={room ? 224 : 64}
                height={room ? 150 : pet ? 60 : 50}
                aria-label={room && pet ? pet.name + '’s room' : undefined}
                aria-hidden={!room}
                className={place ? 'placing' : ''}
                onClick={
                    place
                        ? (e) => {
                              const b = e.currentTarget.getBoundingClientRect();
                              place(
                                  Math.round(
                                      (224 * (e.clientX - b.left)) / b.width,
                                  ),
                                  Math.round(
                                      (150 * (e.clientY - b.top)) / b.height,
                                  ),
                              );
                          }
                        : undefined
                }
            />
            {room && pet && !place && (
                <>
                    {active &&
                        !sleep &&
                        onNap &&
                        Object.entries(withBowls(pet.equipped))
                            .filter(([id]) => furniture[id])
                            .sort(([, a], [, b]) => a[1] - b[1])
                            .map(([id, [savedX, y]]) => {
                                const x =
                                    id === 'bed' ? bedCenter(savedX) : savedX;
                                const [label, w, h] = furniture[id];

                                return (
                                    <button
                                        type="button"
                                        key={id}
                                        className="pet-furniture"
                                        data-dish={
                                            id === 'bowl' || id === 'waterDish'
                                        }
                                        disabled={
                                            (id === 'bowl' && !onFeed) ||
                                            (id === 'waterDish' && !onDrink)
                                        }
                                        aria-label={label}
                                        title={label}
                                        style={{
                                            left:
                                                (100 * (x - w / 2)) / 224 + '%',
                                            top: (100 * (y - h)) / 150 + '%',
                                            width: (100 * w) / 224 + '%',
                                            height: (100 * h) / 150 + '%',
                                        }}
                                        onClick={() =>
                                            id === 'bed'
                                                ? onNap()
                                                : id === 'bowl'
                                                  ? onFeed?.()
                                                  : id === 'waterDish'
                                                    ? onDrink?.()
                                                    : game.current?.useFurniture(
                                                          id,
                                                      )
                                        }
                                    />
                                );
                            })}
                    <PetTarget
                        key={active ? 'running' : 'still'}
                        buttonRef={petButton}
                        name={pet.name}
                        x={friend ? petCenters.host : petCenters.solo}
                        onPet={setTouch}
                    />
                    {active && (
                        <button
                            ref={ballButton}
                            hidden={sleep}
                            type="button"
                            className="pet-target pet-ball"
                            aria-label="Toss ball"
                            title="Tap to toss or drag and release"
                        />
                    )}
                    {friend && (
                        <PetTarget
                            name={friend.name}
                            x={petCenters.visitor}
                            onPet={setTouch}
                        />
                    )}
                    <span className="sr-only" role="status">
                        {touch &&
                            (touch.x === petCenters.visitor
                                ? friend?.name
                                : pet.name) +
                                (sleep
                                    ? ' is dreaming happily.'
                                    : touch.rub
                                      ? ' loves the head scratches!'
                                      : ' is happy!')}
                    </span>
                </>
            )}
        </>
    );
}
export default function Pets({
    initial,
    catalog,
}: {
    initial: State;
    catalog: Catalog;
}) {
    const { pet, today, appointments, allUnlocked } = initial;
    const roomRef = useRef<HTMLDivElement>(null);
    function showRoom() {
        roomRef.current?.scrollIntoView({ block: 'nearest' });
    }
    const [species, choose] = useState('cat');
    const [name, rename] = useState(pet?.name ?? '');
    const [listed, list] = useState(pet?.listed ?? false);
    const [tab, select] = useState<(typeof tabs)[number]>('Home');
    const [cat, category] = useState('Hats');
    const [ownedOnly, filter] = useState(false);
    const [busy, setBusy] = useState(false);
    const [msg, notify] = useState('');
    const [sleep, rest] = useState(false);
    const [call, setCall] = useState(false);
    const [park, enterPark] = useState(false);
    const [village, setVillage] = useState<Village>({ homes: [], more: false });
    const [page, setPage] = useState(1);
    const [guest, visit] = useState<Neighbor>();
    const [moving, move] = useState('');
    const [preview, previewItem] = useState('');
    const [reaction, react] = useState('');
    const [loading, load] = useState(false);
    const [needs, setNeeds] = useState(initial.needs);
    const awake = !!pet && !sleep && !call;
    const careVersion = useRef(0);
    useEffect(() => {
        if (!awake) {
            return;
        }

        let pending = false;
        let resume = true;
        let timer = 0;
        let delay = 120000;
        const controller = new AbortController();
        async function tick() {
            clearTimeout(timer);
            if (document.hidden || pending) {
                return;
            }

            const version = careVersion.current;
            const starting = resume;
            resume = false;
            pending = true;

            try {
                const levels = await gameRequest<Needs>(
                    base + '/action',
                    'POST',
                    { action: 'care', resume: starting },
                    controller.signal,
                );

                if (
                    !controller.signal.aborted &&
                    version === careVersion.current
                ) {
                    setNeeds(levels);
                }
                delay = 120000;
            } catch {
                resume = true;
                delay = Math.min(delay * 2, 600000);
            } finally {
                pending = false;
                if (!document.hidden && !controller.signal.aborted) {
                    timer = window.setTimeout(
                        () => void tick(),
                        delay + Math.random() * 10000,
                    );
                }
            }
        }
        function visibility() {
            resume = true;

            if (!document.hidden) {
                void tick();
            } else {
                clearTimeout(timer);
            }
        }
        timer = window.setTimeout(
            () => void tick(),
            1000 + Math.random() * 3000,
        );
        document.addEventListener('visibilitychange', visibility);

        return () => {
            controller.abort();
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', visibility);
        };
    }, [awake]);
    const me = pet ?? {
        name: name || catalog.species[species],
        species,
        equipped: {
            sprout: [],
            scarf: [],
            bed: [38, 109],
            fern: [188, 106],
            mat: [112, 136],
            print: [176, 56],
        },
    };
    const done = (action: string) => pet?.claims[action] === today;
    const stage = !pet
        ? 'Choose a friend'
        : pet.bond >= 30
          ? 'Grown'
          : pet.bond >= 10
            ? 'Junior'
            : 'Baby';
    const items = catalog.shop[cat];
    const sample: Resident = { ...me, equipped: { ...me.equipped } };

    if (preview && items[preview]) {
        const [, , x, y] = items[preview];

        if (x === undefined) {
            for (const key of Object.keys(items)) {
                delete sample.equipped[key];
            }
        }

        sample.equipped[preview] =
            x !== undefined && y !== undefined ? [x, y] : [];
    }

    useEffect(() => {
        const start = () => {
                setCall(true);
                enterPark(false);
            },
            end = () => setCall(false);
        window.addEventListener('divertex:incoming-call', start);
        window.addEventListener('divertex:call-ended', end);

        return () => {
            window.removeEventListener('divertex:incoming-call', start);
            window.removeEventListener('divertex:call-ended', end);
        };
    }, []);
    useEffect(() => {
        if (!reaction) {
            return;
        }

        const timer = setTimeout(() => react(''), 1700);

        return () => clearTimeout(timer);
    }, [reaction]);
    useEffect(() => {
        const midnight = new Date(today + 'T16:00:00Z').getTime();
        const timer = setTimeout(
            () => router.reload({ only: ['initial'] }),
            Math.max(1000, midnight - Date.now() + 1000),
        );

        return () => clearTimeout(timer);
    }, [today]);
    async function act(
        action: string,
        data: Record<string, unknown> = {},
        message = 'Saved',
    ) {
        if (busy) {
            return;
        }

        setBusy(true);

        if (reaction === action) {
            react('');
        }

        notify('');

        try {
            const next = await gameRequest<State>(base + '/action', 'POST', {
                action,
                ...data,
            });
            careVersion.current++;
            setNeeds(next.needs);
            router.replaceProp('initial', next);
            notify(
                ['feed', 'drink'].includes(action) &&
                    next.pet &&
                    pet &&
                    next.pet.bond > pet.bond
                    ? message + ' +1 bond'
                    : message,
            );
            move('');
            previewItem('');

            if (['feed', 'drink', 'play', 'visit', 'adopt'].includes(action)) {
                react(action);
            }
        } catch (e) {
            notify((e as Error).message);
        } finally {
            setBusy(false);
        }
    }
    async function neighbors(n: number) {
        load(true);
        notify('');
        visit(undefined);

        try {
            setVillage(await gameRequest<Village>(base + '/village?page=' + n));
            setPage(n);
        } catch (e) {
            notify((e as Error).message);
        } finally {
            load(false);
        }
    }
    function switchTab(t: (typeof tabs)[number]) {
        select(t);
        move('');
        previewItem('');
        visit(undefined);
        notify('');
        rest(false);

        if (t === 'Village') {
            void neighbors(1);
        }
    }
    function place(x: number, y: number) {
        const wall = cat === 'Wall art';
        void act(
            'equip',
            {
                category: cat,
                item: moving,
                x:
                    moving === 'bed'
                        ? bedCenter(x)
                        : Math.max(15, Math.min(209, x)),
                y: Math.max(wall ? 25 : 95, Math.min(wall ? 78 : 144, y)),
            },
            'Decoration placed',
        );
    }
    const bonus = appointments * catalog.per_appointment;

    function petStore() {
        if (!pet) {
            return null;
        }

        return (
            <>
                <div className="pet-flex">
                    <h2>Village store</h2>
                    {allUnlocked ? (
                        <strong>All items unlocked</strong>
                    ) : (
                        <button
                            aria-pressed={ownedOnly}
                            onClick={() => {
                                filter(!ownedOnly);
                                previewItem('');
                                move('');
                            }}
                        >
                            Owned only
                        </button>
                    )}
                </div>
                <div className="pet-cats">
                    {Object.keys(catalog.shop).map((c) => (
                        <button
                            key={c}
                            disabled={busy}
                            aria-pressed={c === cat}
                            onClick={() => {
                                category(c);
                                previewItem('');
                                move('');
                            }}
                        >
                            {c}
                        </button>
                    ))}
                </div>
                {!allUnlocked &&
                    ownedOnly &&
                    !Object.keys(items).some((k) => pet.owned.includes(k)) && (
                        <p>No items owned in this category yet.</p>
                    )}
                <div className="pet-items">
                    {Object.entries(items)
                        .filter(
                            ([id]) =>
                                allUnlocked ||
                                !ownedOnly ||
                                pet.owned.includes(id),
                        )
                        .map(([id, [label, cost, x]]) => {
                            const owned = allUnlocked || pet.owned.includes(id),
                                used = !!pet.equipped[id],
                                shown = preview === id;
                            const op = used
                                ? 'remove'
                                : owned
                                  ? 'equip'
                                  : 'buy';

                            return (
                                <article key={id}>
                                    <button
                                        className="pet-look"
                                        aria-label={'Preview ' + label}
                                        aria-pressed={shown}
                                        disabled={busy}
                                        onClick={() => {
                                            previewItem(shown ? '' : id);

                                            if (!shown) {
                                                showRoom();
                                            }

                                            move('');
                                            notify('');
                                        }}
                                    >
                                        <Canvas category={cat} item={id} />
                                        {label}
                                    </button>
                                    <button
                                        disabled={
                                            busy || (!owned && cost > pet.coins)
                                        }
                                        title={
                                            !owned && cost > pet.coins
                                                ? 'Earn ' +
                                                  (cost - pet.coins) +
                                                  ' more coins'
                                                : undefined
                                        }
                                        onClick={() =>
                                            void act(
                                                op,
                                                {
                                                    item: id,
                                                    category: cat,
                                                },
                                                label +
                                                    (used
                                                        ? ' removed'
                                                        : owned
                                                          ? ' equipped'
                                                          : ' purchased'),
                                            )
                                        }
                                    >
                                        {used
                                            ? 'Remove'
                                            : owned
                                              ? 'Use'
                                              : 'Buy · ' + cost}
                                    </button>
                                    {used && x !== undefined && (
                                        <button
                                            disabled={busy}
                                            aria-pressed={moving === id}
                                            onClick={() => {
                                                previewItem('');
                                                move(moving === id ? '' : id);
                                                showRoom();
                                            }}
                                        >
                                            {moving === id ? 'Cancel' : 'Move'}
                                        </button>
                                    )}
                                </article>
                            );
                        })}
                </div>
            </>
        );
    }

    return (
        <main className="dvxp">
            <Head title="DVX Pets" />
            <div className="pet-wrap">
                <Link href="/mini-games" className="pet-back">
                    <ArrowLeft size={15} /> Mini-Games
                </Link>
                <header>
                    <div>
                        <span className="pet-kicker">Divertex Village</span>
                        <h1>DVX Pets</h1>
                    </div>
                    {pet && (
                        <div className="pet-wallet">
                            {allUnlocked ? (
                                <>
                                    <UnlockKeyhole size={19} /> Admin
                                </>
                            ) : (
                                <>
                                    <Coins size={21} />
                                    {pet.coins.toLocaleString()} coins
                                </>
                            )}
                        </div>
                    )}
                </header>
                {pet && !call && !park && (
                    <section className="park-bar pet-flex">
                        <div>
                            <strong>Clover Park</strong>
                            <p>
                                Meet other pets on the playground. Joining
                                shares your name, pet and outfit with visitors.
                            </p>
                        </div>
                        <button
                            className="primary"
                            onClick={() => {
                                switchTab('Home');
                                enterPark(true);
                            }}
                        >
                            <Trees size={18} />
                            Visit park
                        </button>
                    </section>
                )}
                {call ? (
                    <div className="pet-card">
                        Game paused for your call. Your pet is resting.
                    </div>
                ) : park && pet ? (
                    <PetPark leave={() => enterPark(false)} />
                ) : (
                    <div className="pet-grid">
                        <div className="pet-left" ref={roomRef}>
                            <section className="pet-frame">
                                <div className="pet-caption">
                                    <strong>
                                        {guest
                                            ? guest.name + '’s home'
                                            : pet
                                              ? pet.name + '’s home'
                                              : catalog.species[species]}
                                    </strong>
                                    {pet && !guest ? (
                                        <span>
                                            <Heart size={15} fill="#f27c87" />{' '}
                                            {pet.bond} · {stage}
                                        </span>
                                    ) : (
                                        <span>
                                            {guest ? guest.owner : 'Preview'}
                                        </span>
                                    )}
                                </div>
                                <div className="pet-scene">
                                    <Canvas
                                        key={guest?.id ?? me.species}
                                        room
                                        roam={tab === 'Home'}
                                        onFeed={
                                            pet &&
                                            needs &&
                                            !busy &&
                                            needs.food < catalog.full_at
                                                ? () =>
                                                      void act(
                                                          'feed',
                                                          {},
                                                          'Snack time!',
                                                      )
                                                : undefined
                                        }
                                        onDrink={
                                            pet &&
                                            needs &&
                                            !busy &&
                                            needs.water < catalog.full_at
                                                ? () =>
                                                      void act(
                                                          'drink',
                                                          {},
                                                          'Water break!',
                                                      )
                                                : undefined
                                        }
                                        onNap={
                                            pet
                                                ? () => {
                                                      notify('');
                                                      rest(true);
                                                  }
                                                : undefined
                                        }
                                        reaction={reaction}
                                        pet={guest ?? (preview ? sample : me)}
                                        sleep={sleep}
                                        friend={guest ? me : undefined}
                                        place={moving ? place : undefined}
                                    />
                                    {reaction && (
                                        <span className="pet-pop">
                                            {reaction === 'feed'
                                                ? 'Yum!'
                                                : reaction === 'drink'
                                                  ? 'Refreshing!'
                                                  : reaction === 'adopt'
                                                    ? 'Hello!'
                                                    : '♥ +1'}
                                        </span>
                                    )}
                                    {preview && (
                                        <span className="pet-tag">Preview</span>
                                    )}
                                </div>
                                {!moving && (
                                    <div className="pet-touch-hint">
                                        {sleep
                                            ? 'Pet gently for sweet dreams'
                                            : guest
                                              ? 'Tap or stroke either pet'
                                              : tab === 'Home'
                                                ? pet
                                                    ? 'Tap the red bowl to feed or the blue bowl to give water.'
                                                    : 'Stroke your pet. Tap the ball or drag and release to play fetch.'
                                                : 'Tap or stroke your pet'}
                                    </div>
                                )}
                                {pet && tab === 'Home' && needs && (
                                    <>
                                        <CareMeters
                                            name={pet.name}
                                            needs={needs}
                                            fullAt={catalog.full_at}
                                            disabled={busy || sleep}
                                            onCare={act}
                                        />
                                        <div className="pet-controls">
                                            <button
                                                disabled={
                                                    busy ||
                                                    sleep ||
                                                    done('play')
                                                }
                                                onClick={() =>
                                                    act(
                                                        'play',
                                                        {},
                                                        'Play time! +1 bond',
                                                    )
                                                }
                                            >
                                                {done('play')
                                                    ? 'Played ✓'
                                                    : 'Play'}
                                            </button>
                                            <button
                                                onClick={() => {
                                                    notify('');
                                                    rest(!sleep);
                                                }}
                                            >
                                                {sleep ? (
                                                    <Sun size={16} />
                                                ) : (
                                                    <Moon size={16} />
                                                )}
                                                {sleep ? 'Wake' : 'Nap'}
                                            </button>
                                        </div>
                                    </>
                                )}
                                {guest && (
                                    <div className="pet-controls">
                                        <button
                                            className="primary"
                                            disabled={busy || done('visit')}
                                            onClick={() =>
                                                act(
                                                    'visit',
                                                    { home: guest.id },
                                                    'Playdate complete! +1 bond',
                                                )
                                            }
                                        >
                                            {done('visit')
                                                ? 'Playdate complete ✓'
                                                : 'Play together'}
                                        </button>
                                        <button
                                            onClick={() => visit(undefined)}
                                        >
                                            Go home
                                        </button>
                                    </div>
                                )}
                                {moving && (
                                    <p className="pet-tip">
                                        Tap the{' '}
                                        {cat === 'Wall art' ? 'wall' : 'floor'}{' '}
                                        to place {items[moving][0]}.{' '}
                                        <button onClick={() => move('')}>
                                            Cancel
                                        </button>
                                    </p>
                                )}
                            </section>
                            <p role="status" className="pet-note">
                                {msg ||
                                    (pet
                                        ? guest
                                            ? 'Both pets can play here.'
                                            : sleep
                                              ? 'Resting peacefully.'
                                              : tab === 'Store'
                                                ? allUnlocked
                                                    ? 'Preview any item and select Use to equip it for free.'
                                                    : 'Preview items before buying. Purchases equip automatically.'
                                                : 'Your pet rests while you’re away. No missed-day penalties.'
                                        : 'Your first pet and starter room are free.')}
                            </p>
                        </div>
                        <section className="pet-card">
                            {!pet ? (
                                <form
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        void act(
                                            'adopt',
                                            { species, name },
                                            'Welcome home!',
                                        );
                                    }}
                                >
                                    <h2>Meet your companion</h2>
                                    <p>
                                        Choose one pet for this account. You can
                                        change its name and outfit later.
                                    </p>
                                    <div className="pet-choices">
                                        {Object.entries(catalog.species).map(
                                            ([id, label]) => (
                                                <button
                                                    type="button"
                                                    key={id}
                                                    aria-pressed={
                                                        species === id
                                                    }
                                                    onClick={() => choose(id)}
                                                >
                                                    <Canvas
                                                        pet={{
                                                            name: label,
                                                            species: id,
                                                            equipped: {},
                                                        }}
                                                    />
                                                    {label}
                                                </button>
                                            ),
                                        )}
                                    </div>
                                    <label>
                                        Pet name
                                        <input
                                            value={name}
                                            placeholder="e.g. Mochi"
                                            maxLength={24}
                                            required
                                            onChange={(e) =>
                                                rename(e.target.value)
                                            }
                                        />
                                    </label>
                                    <button
                                        className="primary wide"
                                        disabled={busy || !name.trim()}
                                    >
                                        Adopt {catalog.species[species]}
                                    </button>
                                </form>
                            ) : (
                                <>
                                    <nav>
                                        {tabs.map((t, i) => {
                                            const Icon = [
                                                Home,
                                                ShoppingBag,
                                                Users,
                                            ][i];

                                            return (
                                                <button
                                                    key={t}
                                                    aria-pressed={tab === t}
                                                    disabled={busy || loading}
                                                    onClick={() => switchTab(t)}
                                                >
                                                    <Icon size={17} />
                                                    {t}
                                                </button>
                                            );
                                        })}
                                    </nav>
                                    {tab === 'Home' && (
                                        <>
                                            {!allUnlocked && (
                                                <>
                                                    <h2>Earn coins</h2>
                                                    <div className="pet-reward">
                                                        <div>
                                                            <strong>
                                                                Daily login
                                                            </strong>
                                                            <p>
                                                                Resets at
                                                                midnight in
                                                                Manila.
                                                            </p>
                                                        </div>
                                                        <button
                                                            className="primary"
                                                            disabled={
                                                                busy ||
                                                                done('daily')
                                                            }
                                                            onClick={() =>
                                                                act(
                                                                    'daily',
                                                                    {},
                                                                    'Daily coins collected!',
                                                                )
                                                            }
                                                        >
                                                            {done('daily')
                                                                ? 'Claimed ✓'
                                                                : 'Claim +' +
                                                                  catalog.daily}
                                                        </button>
                                                    </div>
                                                    <div className="pet-reward">
                                                        <div>
                                                            <strong>
                                                                Appointments
                                                            </strong>
                                                            <p>
                                                                {
                                                                    catalog.per_appointment
                                                                }{' '}
                                                                coins per
                                                                appointment from
                                                                finalized
                                                                monthly KPI
                                                                reviews.
                                                            </p>
                                                            {bonus > 0 && (
                                                                <b>
                                                                    {
                                                                        appointments
                                                                    }{' '}
                                                                    unclaimed
                                                                </b>
                                                            )}
                                                        </div>
                                                        <button
                                                            className="primary"
                                                            disabled={
                                                                busy || !bonus
                                                            }
                                                            onClick={() =>
                                                                act(
                                                                    'appointments',
                                                                    {},
                                                                    bonus +
                                                                        ' coins collected!',
                                                                )
                                                            }
                                                        >
                                                            {bonus
                                                                ? 'Claim +' +
                                                                  bonus
                                                                : 'Up to date'}
                                                        </button>
                                                    </div>
                                                </>
                                            )}
                                            <h2>Grow together</h2>
                                            <p>
                                                Feeding, giving water, playing
                                                and visiting each earn one bond
                                                point per day. Reach Junior at
                                                10 and Grown at 30.
                                            </p>
                                            <progress
                                                value={Math.min(30, pet.bond)}
                                                max={30}
                                            />
                                            <p>
                                                Each serving adds up to 40%.
                                                Serving stops at{' '}
                                                {catalog.full_at}% or more.
                                                Meters only drop during active
                                                play and pause during naps and
                                                calls.
                                            </p>
                                            <h2>Pet profile</h2>
                                            <form
                                                onSubmit={(e) => {
                                                    e.preventDefault();
                                                    void act('profile', {
                                                        name,
                                                        listed,
                                                    });
                                                }}
                                            >
                                                <label>
                                                    Pet name
                                                    <input
                                                        required
                                                        value={name}
                                                        maxLength={24}
                                                        onChange={(e) =>
                                                            rename(
                                                                e.target.value,
                                                            )
                                                        }
                                                    />
                                                </label>
                                                <label className="pet-check">
                                                    <input
                                                        type="checkbox"
                                                        checked={listed}
                                                        onChange={(e) =>
                                                            list(
                                                                e.target
                                                                    .checked,
                                                            )
                                                        }
                                                    />
                                                    Share my name, pet and room
                                                    in the village
                                                </label>
                                                <button
                                                    className="wide"
                                                    disabled={
                                                        busy ||
                                                        !name.trim() ||
                                                        (name === pet.name &&
                                                            listed ===
                                                                pet.listed)
                                                    }
                                                >
                                                    Save profile
                                                </button>
                                            </form>
                                        </>
                                    )}

                                    {tab === 'Store' && petStore()}
                                    {tab === 'Village' && (
                                        <>
                                            <h2>Visit a neighbor</h2>
                                            <p>
                                                Choose a home for a playdate.
                                                Only shared homes appear here.
                                                Your coins and rewards stay
                                                private.
                                            </p>
                                            {loading ? (
                                                <p>Looking for neighbors…</p>
                                            ) : (
                                                <>
                                                    {!village.homes.length && (
                                                        <p className="pet-tip">
                                                            No neighbors here
                                                            yet. Share your home
                                                            from the Home tab to
                                                            let others visit.
                                                        </p>
                                                    )}
                                                    <div className="pet-items">
                                                        {village.homes.map(
                                                            (h) => (
                                                                <button
                                                                    key={h.id}
                                                                    aria-pressed={
                                                                        guest?.id ===
                                                                        h.id
                                                                    }
                                                                    onClick={() => {
                                                                        visit(
                                                                            h,
                                                                        );
                                                                        showRoom();
                                                                        notify(
                                                                            '',
                                                                        );
                                                                    }}
                                                                >
                                                                    <Canvas
                                                                        pet={h}
                                                                    />
                                                                    <strong>
                                                                        {h.name}
                                                                    </strong>
                                                                    <small>
                                                                        {
                                                                            h.owner
                                                                        }
                                                                    </small>
                                                                </button>
                                                            ),
                                                        )}
                                                    </div>
                                                    <div className="pet-flex">
                                                        <button
                                                            disabled={
                                                                page === 1
                                                            }
                                                            onClick={() =>
                                                                neighbors(
                                                                    page - 1,
                                                                )
                                                            }
                                                        >
                                                            Previous
                                                        </button>
                                                        <button
                                                            onClick={() =>
                                                                neighbors(page)
                                                            }
                                                        >
                                                            Refresh
                                                        </button>
                                                        <button
                                                            disabled={
                                                                !village.more
                                                            }
                                                            onClick={() =>
                                                                neighbors(
                                                                    page + 1,
                                                                )
                                                            }
                                                        >
                                                            Next
                                                        </button>
                                                    </div>
                                                </>
                                            )}
                                        </>
                                    )}
                                </>
                            )}
                        </section>
                    </div>
                )}
            </div>
        </main>
    );
}
