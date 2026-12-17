import { LogOut, Trees } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { gameRequest } from '@/lib/mini-games';
import { ballStyle } from '@/lib/pet-art';
import {
    parkArt,
    parkWidth,
    swingX as swingCenter,
    position,
    rides,
} from '@/lib/pet-park';
import type { Park, Player, Gesture } from '@/lib/pet-park';

const endpoint = '/mini-games/pets/park';
const labels = { slide: 'Slide', swing: 'Swing', bounce: 'Trampoline' };
const verbs = {
    wave: 'waved to',
    heart: 'sent a heart to',
    ball: 'tossed a ball to',
};
type Movement = Pick<Player, 'started' | 'x' | 'y' | 'from_x' | 'from_y'> & {
    action: Player['activity'];
};
type Command = {
    action: string;
    started?: number;
    recipient?: number;
    x?: number;
    y?: number;
    from_x?: number;
    from_y?: number;
};

function drawScene(
    el: HTMLCanvasElement,
    park: Park,
    clock: number,
    chosen: number | undefined,
    displayed: { current: { x: number; y: number } | null },
) {
    const layer = document.createElement('canvas');
    layer.width = parkWidth;
    layer.height = 240;
    parkArt(layer.getContext('2d')!).scenery();
    const ctx = el.getContext('2d')!;
    // Scale whole pixel sprites, not the individual rectangles that make up a coat.
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const spriteContext = sprite.getContext('2d')!;
    const spriteArt = parkArt(spriteContext).art;
    ctx.imageSmoothingEnabled = false;
    const { art, ropes, sky, breeze } = parkArt(ctx);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const tags = new Map(
        Array.from(
            el.parentElement!.querySelectorAll<HTMLButtonElement>(
                '[data-park-id]',
            ),
        ).map((b) => [Number(b.dataset.parkId), b]),
    );
    let frame = 0,
        last = -100;
    function draw(time: number) {
        if (!motion.matches) {
            frame = requestAnimationFrame(draw);
        }

        if (time - last < 15) {
            return;
        }

        last = time;
        const now = clock + time;
        const seconds = motion.matches ? 0 : now / 1000;
        const size = el.clientWidth < 600 ? 36 : 28;
        sky(seconds);
        ctx.drawImage(layer, 0, 0);

        if (!motion.matches) {
            breeze(seconds);
        }

        const actors = park.players.map((p) => ({
            p,
            ...position(p, now),
            ...(motion.matches && p.activity === 'move'
                ? { x: p.x, y: p.y }
                : {}),
        }));
        const seats = actors.filter((a) => 'seat' in a);

        const swingX = seats[0]?.x ?? swingCenter;
        const swingY = seats[0]?.y ?? 139;
        ropes(Math.round(swingX), Math.round(swingY));
        seats.forEach((a, i) => {
            a.x =
                swingX +
                (i - (seats.length - 1) / 2) *
                    Math.min(25, 36 / Math.max(1, seats.length - 1));
            a.y = swingY;
        });
        actors.sort((a, b) => a.y - b.y);

        for (const { p, x, y, walk, dir } of actors) {
            const px = Math.round(x),
                py = Math.round(y);
            const stride =
                walk && !motion.matches
                    ? Math.round(3 * Math.sin(time / 70))
                    : 0;

            if (p.id === park.me) {
                displayed.current = { x: px, y: py };
            }

            const tag = tags.get(p.id);

            if (tag) {
                tag.style.left = (px / parkWidth) * 100 + '%';
                tag.style.top = (py / 240) * 100 + '%';
                tag.style.zIndex = String(py);
            }

            spriteContext.clearRect(0, 0, 64, 64);

            if (p.id === park.me || p.id === chosen) {
                spriteArt.oval(
                    32,
                    57,
                    22,
                    5,
                    p.id === park.me ? '#ffeb79' : '#ffc3e0',
                );
            }

            spriteArt.animal(
                p,
                32,
                58,
                false,
                -Math.abs(stride),
                undefined,
                stride,
                dir,
            );
            ctx.drawImage(
                sprite,
                px - size / 2,
                py - Math.round((size * 58) / 64),
                size,
                size,
            );
        }

        for (const a of actors) {
            const { gesture, recipient, sent } = a.p;

            if (!gesture || !sent) {
                continue;
            }

            const b = actors.find((n) => n.p.id === recipient);

            if (!b) {
                continue;
            }

            const elapsed = now - sent;

            if (elapsed < 0 || elapsed > 15000) {
                continue;
            }

            const t = motion.matches ? 0.5 : (elapsed % 3000) / 3000;
            const progress = 1 - Math.abs(2 * t - 1);
            const x = Math.round(a.x + (b.x - a.x) * progress);
            const y = Math.max(
                10,
                Math.round(
                    a.y +
                        (b.y - a.y) * progress -
                        25 -
                        140 * progress * (1 - progress),
                ),
            );

            if (gesture === 'ball') {
                art.toy(x, y, t * 12, ballStyle(a.p.equipped), false);
            }

            if (gesture === 'heart') {
                art.heart(x, y);
            }

            if (gesture === 'wave') {
                art.box(x - 11, y - 7, 23, 13, '#fff8dc');
                ctx.fillStyle = '#412c46';
                ctx.font = 'bold 10px monospace';
                ctx.fillText('Hi!', x - 8, y + 3);
            }
        }
    }
    function restart() {
        cancelAnimationFrame(frame);
        last = -100;
        draw(performance.now());
    }
    restart();
    motion.addEventListener('change', restart);

    return () => {
        motion.removeEventListener('change', restart);
        cancelAnimationFrame(frame);
    };
}

export function PetPark({ leave }: { leave: () => void }) {
    const [session, setSession] = useState<{ park: Park; clock: number }>();
    const [selected, select] = useState<number>();
    const [error, report] = useState('');
    const [paused, pause] = useState(false);
    const [busy, working] = useState(false);
    const canvas = useRef<HTMLCanvasElement>(null);
    const displayed = useRef<{ x: number; y: number } | null>(null);
    const intent = useRef<Movement | undefined>(undefined);
    const send = useRef<(cmd: Command) => void>(() => {});
    const park = session?.park;
    const me = park?.players.find((p) => p.id === park.me);
    const others = park?.players.filter((p) => p.id !== park.me) ?? [];
    const friend = others.find((p) => p.id === selected) ?? others[0];
    useEffect(() => {
        let visit = '',
            timer = 0,
            closed = false;
        let request: AbortController | undefined;
        let nextMove = 0;
        let turnTimer = 0;
        let delay = 12000;
        let failures = 0;
        function flush() {
            clearTimeout(turnTimer);

            if (!intent.current || request || !visit || closed) {
                return;
            }

            const delay = nextMove - performance.now();

            if (delay > 0) {
                turnTimer = window.setTimeout(flush, delay);

                return;
            }

            // Coalesce rapid taps while keeping writes ordered under the park rate limit.
            nextMove = performance.now() + 2000;
            void update(intent.current);
        }
        async function update(command: Command) {
            if (closed || !visit) {
                return;
            }

            clearTimeout(timer);

            if (request && command.action === 'pulse') {
                return;
            }

            request?.abort();
            const controller = new AbortController();
            request = controller;

            if (command.action !== 'pulse') {
                working(true);
            }

            try {
                const next = await gameRequest<Park & { expired?: boolean }>(
                    endpoint,
                    'POST',
                    {
                        ...command,
                        visit,
                        x: command.action === 'move' ? command.x : undefined,
                        y: command.action === 'move' ? command.y : undefined,
                    },
                    controller.signal,
                );

                if (controller.signal.aborted || closed) {
                    return;
                }
                failures = 0;
                delay = next.players.length > 1 ? 6000 : 12000;

                if (next.expired) {
                    visit = '';
                    pause(true);

                    return;
                }

                if (command === intent.current) {
                    intent.current = undefined;
                }

                const pending = intent.current;

                if (pending) {
                    const mine = next.players.find((p) => p.id === next.me);

                    if (mine) {
                        Object.assign(mine, pending, {
                            activity: pending.action,
                        });
                    }
                }

                const offset = next.now - performance.now();
                setSession((previous) => ({
                    park: next,
                    clock:
                        previous && Math.abs(previous.clock - offset) < 1000
                            ? previous.clock * 0.9 + offset * 0.1
                            : offset,
                }));
                report('');
            } catch (e) {
                if (!controller.signal.aborted && !closed) {
                    failures++;
                    if (command === intent.current) {
                        intent.current = undefined;
                    }

                    report((e as Error).message);
                }
            } finally {
                if (!closed && request === controller) {
                    request = undefined;
                    working(false);

                    if (intent.current) {
                        flush();
                    } else if (visit) {
                        timer = window.setTimeout(
                            () => void update({ action: 'pulse' }),
                            (failures
                                ? Math.min(15000 * 2 ** (failures - 1), 120000)
                                : delay) +
                                Math.random() * 1000,
                        );
                    }
                }
            }
        }
        function exit() {
            clearTimeout(turnTimer);
            intent.current = undefined;
            nextMove = 0;
            clearTimeout(timer);
            request?.abort();
            request = undefined;

            if (visit) {
                void gameRequest(endpoint, 'POST', {
                    visit,
                    action: 'leave',
                }).catch(() => {});
            }

            visit = '';
        }
        function join() {
            if (closed || document.hidden || visit) {
                return;
            }

            intent.current = undefined;
            visit = crypto.randomUUID();
            pause(false);
            setSession(undefined);
            void update({ action: 'join' });
        }
        function visibility() {
            if (document.hidden) {
                exit();
                setSession(undefined);
            } else {
                join();
            }
        }
        send.current = (cmd) => {
            if (cmd.action === 'join') {
                join();
            } else if (cmd.started !== undefined) {
                flush();
            } else {
                void update(cmd);
            }
        };
        join();
        document.addEventListener('visibilitychange', visibility);
        window.addEventListener('pagehide', exit);
        window.addEventListener('pageshow', join);

        return () => {
            closed = true;
            exit();
            document.removeEventListener('visibilitychange', visibility);
            window.removeEventListener('pagehide', exit);
            window.removeEventListener('pageshow', join);
        };
    }, []);
    useEffect(() => {
        if (canvas.current && session && !paused) {
            return drawScene(
                canvas.current,
                session.park,
                session.clock,
                friend?.id,
                displayed,
            );
        }
    }, [session, friend?.id, paused]);
    function go(action: Player['activity'], x?: number, y?: number) {
        if (!me || !session) {
            return;
        }

        const started = Math.round(performance.now() + session.clock);
        // Shared swing seats and reduced motion can differ from the individual path.
        const current = displayed.current ?? position(me, started);
        const from_x = Math.round(current.x);
        const from_y = Math.round(current.y);
        const move: Movement = {
            action,
            started,
            from_x,
            from_y,
            x: x ?? from_x,
            y: y ?? from_y,
        };
        intent.current = move;
        setSession({
            ...session,
            park: {
                ...session.park,
                players: session.park.players.map((p) =>
                    p.id === me.id ? { ...p, ...move, activity: action } : p,
                ),
            },
        });
        send.current(move);
    }
    function interact(gesture: Gesture) {
        if (friend && !busy) {
            send.current({ action: gesture, recipient: friend.id });
        }
    }
    function activity(p: Player) {
        const to = park?.players.find((f) => f.id === p.recipient);

        return to && p.gesture
            ? p.name + ' ' + verbs[p.gesture] + ' ' + to.name
            : null;
    }

    return (
        <section className="park">
            <div className="pet-flex park-bar">
                <h2>
                    <Trees size={22} /> Clover Park
                </h2>
                <button onClick={leave}>
                    <LogOut size={16} /> Go home
                </button>
            </div>
            {error && <p role="alert">{error}</p>}
            {paused ? (
                <div className="pet-card">
                    Your park visit ended.{' '}
                    <button onClick={() => send.current({ action: 'join' })}>
                        Rejoin
                    </button>
                </div>
            ) : !me || !park ? (
                <p role="status">Entering the park…</p>
            ) : (
                <div className="park-layout">
                    <div className="pet-frame">
                        <div
                            className="park-scene"
                            data-crowded={park.players.length > 6}
                        >
                            <canvas
                                ref={canvas}
                                width={parkWidth}
                                height={240}
                                aria-label="Clover Park playground"
                                onClick={(e) => {
                                    const b =
                                        e.currentTarget.getBoundingClientRect();
                                    const x = Math.round(
                                            ((e.clientX - b.left) * parkWidth) /
                                                b.width,
                                        ),
                                        y = Math.round(
                                            ((e.clientY - b.top) * 240) /
                                                b.height,
                                        );

                                    if (
                                        y >= 30 &&
                                        y <= 154 &&
                                        x >= 62 &&
                                        x <= 171
                                    ) {
                                        go('slide');
                                    } else if (
                                        y >= 42 &&
                                        y <= 150 &&
                                        x >= 235 &&
                                        x <= 341
                                    ) {
                                        go('swing');
                                    } else if (
                                        y >= 126 &&
                                        y <= 154 &&
                                        x >= 411 &&
                                        x <= 497
                                    ) {
                                        go('bounce');
                                    } else if (y >= 143) {
                                        go(
                                            'move',
                                            Math.min(
                                                parkWidth - 22,
                                                Math.max(22, x),
                                            ),
                                            Math.min(225, y),
                                        );
                                    }
                                }}
                            />
                            {park.players.map((p) => (
                                <button
                                    key={p.id}
                                    data-park-id={p.id}
                                    className={
                                        'park-name ' +
                                        (p.id === park.me
                                            ? 'is-me'
                                            : friend?.id === p.id
                                              ? 'is-chosen'
                                              : '')
                                    }
                                    title={p.name + ' · ' + p.owner}
                                    disabled={p.id === park.me}
                                    onClick={() => select(p.id)}
                                >
                                    <span>
                                        {p.id === park.me ? 'You' : p.name}
                                    </span>
                                </button>
                            ))}
                        </div>
                        <div className="pet-controls">
                            <button onClick={() => go('explore')}>
                                Explore
                            </button>
                            {rides.map((id) => (
                                <button key={id} onClick={() => go(id)}>
                                    {labels[id]}
                                </button>
                            ))}
                        </div>
                        <p className="pet-tip">
                            Tap the grass to move {me.name}, or choose a ride.
                            Choose Explore to resume roaming.
                        </p>
                    </div>
                    <aside className="pet-card">
                        <h2>Here now · {park.players.length}</h2>
                        <p>{me.name} is here with you.</p>
                        {friend ? (
                            <>
                                <div className="park-roster">
                                    {others.map((p) => (
                                        <button
                                            key={p.id}
                                            aria-pressed={p.id === friend.id}
                                            onClick={() => select(p.id)}
                                        >
                                            {p.name}
                                            <small>{p.owner}</small>
                                        </button>
                                    ))}
                                </div>
                                <strong>Play with {friend.name}</strong>
                                <div className="park-actions">
                                    <button
                                        disabled={busy}
                                        onClick={() => interact('wave')}
                                    >
                                        Wave
                                    </button>
                                    <button
                                        disabled={busy}
                                        onClick={() => interact('heart')}
                                    >
                                        ♥ Heart
                                    </button>
                                    <button
                                        disabled={busy}
                                        onClick={() => interact('ball')}
                                    >
                                        Pass ball
                                    </button>
                                </div>
                            </>
                        ) : (
                            <p className="pet-tip">
                                You’re first here! When a coworker joins, select
                                their pet to wave, send hearts or pass a ball.
                            </p>
                        )}
                        <div aria-live="polite">
                            {park.players
                                .filter((p) => p.gesture)
                                .sort((a, b) => (b.sent ?? 0) - (a.sent ?? 0))
                                .slice(0, 5)
                                .map((p) => (
                                    <p key={p.id}>{activity(p)}</p>
                                ))}
                        </div>
                        <p className="park-privacy">
                            Visitors see your name, pet and outfit while you’re
                            here. Use Go home to leave.
                        </p>
                    </aside>
                </div>
            )}
        </section>
    );
}
