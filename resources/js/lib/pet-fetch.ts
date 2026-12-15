import { ballStyle, bedCenter, pixels, withBowls } from './pet-art';
import type { PetTouch, Resident } from './pet-art';

const clamp = (v: number, min: number, max: number) =>
    Math.max(min, Math.min(max, v));
const floor = 134;
type Point = { x: number; y: number };

// Size of each tap target, followed by the height of the seat above the floor.
export const furniture: Record<string, [string, number, number, number]> = {
    bed: ['Nap in bed', 72, 36, 15],
    tent: ['Rest in the tent', 42, 34, 2],
    sofa: ['Sit on the sofa', 50, 24, 9],
    chair: ['Sit in the chair', 34, 24, 9],
    stool: ['Hop onto the stool', 28, 22, 18],
    mat: ['Relax on the peach rug', 84, 18, 6],
    rug: ['Relax on the ocean rug', 84, 18, 6],
    bowl: ['Feed from food bowl', 24, 15, 0],
    waterDish: ['Drink from water bowl', 24, 15, 0],
    fern: ['Sniff the fern', 30, 40, 0],
    flowers: ['Smell the flowers', 30, 40, 0],
    piano: ['Play the piano', 43, 30, 0],
    aquarium: ['Watch the fish', 36, 26, 0],
};

// Room coordinates are 224 x 150. Speeds use pixels per second.
export function playFetch(
    canvas: HTMLCanvasElement,
    target: HTMLButtonElement,
    toy: HTMLButtonElement,
    pet: Resident,
) {
    const resident = { ...pet };
    const meals: string[] = [];
    const ctx = canvas.getContext('2d')!;
    const art = pixels(ctx);
    const backdrop = document.createElement('canvas');
    backdrop.width = 224;
    backdrop.height = 150;
    const equipped = withBowls(pet.equipped);

    if (equipped.bed) {
        equipped.bed = [bedCenter(equipped.bed[0]), equipped.bed[1]];
    }

    const design = ballStyle(equipped);
    delete equipped.ball;
    const scenery = pixels(backdrop.getContext('2d')!);
    scenery.background({ ...pet, equipped }, false);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const ball = { x: 161, y: floor, vx: 0, vy: 0, angle: 0 };
    const runner = {
        x: 112,
        y: 127,
        heading: -1,
        step: 0,
        goal: { x: 112, y: 127 },
    };
    let mode:
        | 'idle'
        | 'roam'
        | 'drag'
        | 'flight'
        | 'return'
        | 'celebrate'
        | 'approach'
        | 'hop'
        | 'using'
        | 'settling'
        | 'rising'
        | 'asleep' = 'idle';
    let restProgress = 0;
    let napping = false;
    let destination = '';
    let landing: Point = { x: 112, y: 127 };
    let wait = 2,
        frame = 0,
        timer = 0,
        last = 0;
    let contact: PetTouch | undefined;
    let reaction = '',
        reactionTime = 0;
    let visible = true;
    let drag:
        | {
              id: number;
              start: Point;
              previous: Point;
              time: number;
              moved: boolean;
          }
        | undefined;
    const steps = [0, 2, 3, 2, 0, -2, -3, -2];

    function arrive() {
        runner.x = landing.x;
        runner.y = landing.y;
        mode = napping ? (motion.matches ? 'asleep' : 'settling') : 'using';
        restProgress = mode === 'asleep' ? 1 : 0;

        if (napping) {
            scenery.background({ ...pet, equipped }, true);
        }

        wait = 3;
    }

    function isDish(id: string) {
        return id === 'bowl' || id === 'waterDish';
    }
    function approach(item: string, fromQueue = false) {
        if (!isDish(item)) {
            meals.length = 0;
        }

        const [x, y] = equipped[item] ?? [112, 127];
        const lift = furniture[item]?.[3] ?? 0;
        const side = x < 112 ? 1 : -1;
        const offset = isDish(item)
            ? 16
            : item && !lift
              ? item === 'piano' || item === 'aquarium'
                  ? 33
                  : 22
              : 0;
        destination = item;
        restProgress = 0;
        drag = undefined;
        ball.y = floor;
        reactionTime = 0;
        contact = undefined;
        landing = { x: clamp(x + side * offset, 19, 205), y: y - lift };
        runner.goal = { x: landing.x, y: Math.min(y + 5, 144) };
        mode = 'approach';

        if (motion.matches) {
            arrive();
        }

        if (!fromQueue) {
            wake();
        }
    }

    function nap(value: boolean) {
        if (napping === value) {
            return;
        }

        napping = value;

        if (value) {
            const spot = ['bed', 'tent', 'sofa', 'chair', 'rug', 'mat'].find(
                (id) => equipped[id],
            );
            approach(spot ?? '');
        } else {
            scenery.background({ ...pet, equipped }, false);
            mode = restProgress > 0 && !motion.matches ? 'rising' : 'roam';
            runner.goal = { x: 112, y: 127 };
            contact = undefined;
            reactionTime = 0;

            if (motion.matches) {
                Object.assign(runner, runner.goal);
                mode = 'idle';
            }

            wake();
        }
    }

    function walk(goal: Point, speed: number, dt: number) {
        const dx = goal.x - runner.x,
            dy = goal.y - runner.y;
        const distance = Math.hypot(dx, dy);

        if (distance < 1) {
            return true;
        }

        if (Math.abs(dx) > 1) {
            runner.heading = Math.sign(dx);
        }

        const advance = Math.min(speed * dt, distance);
        runner.x += (dx * advance) / distance;
        runner.y += (dy * advance) / distance;
        runner.step += advance * 0.34;

        return distance <= advance;
    }
    function physics(dt: number) {
        ball.vy += 390 * dt;
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;
        ball.angle += (ball.vx * dt) / 8;

        if (ball.x < 9 || ball.x > 215) {
            ball.x = clamp(ball.x, 9, 215);
            ball.vx *= -0.69;
        }

        if (ball.y < 9) {
            ball.y = 9;
            ball.vy = Math.abs(ball.vy) * 0.55;
        }

        if (ball.y >= floor) {
            ball.y = floor;
            ball.vy = ball.vy > 36 ? -ball.vy * 0.51 : 0;
            ball.vx *= ball.vy === 0 ? Math.exp(-dt * 6) : 0.82;

            if (Math.abs(ball.vx) < 2) {
                ball.vx = 0;
            }
        }
    }
    function tick(dt: number) {
        reactionTime = Math.max(0, reactionTime - dt);

        if (!reactionTime) {
            reaction = '';
            contact = undefined;
        }

        if (mode === 'flight') {
            physics(dt);
        }

        if (reactionTime > 0 || mode === 'drag') {
            return;
        }

        wait -= dt;

        if (mode === 'settling' || mode === 'rising') {
            restProgress = clamp(
                restProgress + (mode === 'settling' ? dt : -dt) / 0.45,
                0,
                1,
            );

            if (restProgress === 1) {
                mode = 'asleep';
            }

            if (restProgress === 0) {
                mode = 'roam';
            }

            return;
        }

        if (mode === 'approach') {
            if (walk(runner.goal, 86, dt)) {
                if (isDish(destination)) {
                    arrive();

                    return;
                }

                mode = 'hop';
                wait = 0.38;
            }

            return;
        }

        if (mode === 'hop') {
            const t = Math.min(1, 1 - wait / 0.38);
            runner.y =
                runner.goal.y +
                (landing.y - runner.goal.y) * t -
                36 * t * (1 - t);

            if (wait <= 0) {
                arrive();
            }

            return;
        }

        if (mode === 'using' && wait <= 0) {
            const nextDish = meals.shift();

            if (nextDish) {
                approach(nextDish, true);

                return;
            }

            mode = 'roam';
            runner.goal = { x: 112, y: 127 };

            if (motion.matches) {
                Object.assign(runner, runner.goal);
                mode = 'idle';
            }

            return;
        }

        if (mode === 'idle' && wait <= 0 && !motion.matches) {
            runner.goal = {
                x:
                    runner.x > 112
                        ? 26 + Math.random() * 60
                        : 138 + Math.random() * 60,
                y: 111 + Math.random() * 20,
            };
            mode = 'roam';
        }

        if (mode === 'roam' && walk(runner.goal, 52, dt)) {
            mode = 'idle';
            wait = 2 + Math.random() * 3;
        } else if (mode === 'flight') {
            const side = ball.x < 112 ? 1 : -1;
            const close = walk({ x: ball.x + side * 15, y: 134 }, 108, dt);

            if (
                close &&
                ball.y >= floor - 4 &&
                Math.abs(ball.vy) < 38 &&
                Math.abs(ball.vx) < 40
            ) {
                mode = 'return';
                runner.heading = side;
                runner.goal = { x: 112, y: 127 };
            }
        } else if (mode === 'return') {
            const home = walk(runner.goal, 84, dt);
            ball.x = runner.x + runner.heading * 14;
            ball.y = runner.y - 19 - Math.abs(Math.sin(runner.step * 0.78)) * 2;

            if (home) {
                ball.x = runner.x + runner.heading * 32;
                ball.y = floor;
                mode = 'celebrate';
                wait = 0.85;
            }
        } else if (mode === 'celebrate' && wait <= 0) {
            mode = 'idle';
            wait = 3;
        }
    }
    function paint() {
        const x = Math.round(runner.x),
            y = Math.round(runner.y);
        const sleeping = mode === 'asleep';
        const reclining = sleeping || mode === 'settling' || mode === 'rising';
        const pose = reclining
            ? restProgress * restProgress * (3 - 2 * restProgress)
            : 0;
        const running =
            !reactionTime &&
            ['roam', 'flight', 'return', 'approach'].includes(mode);
        const stride = running ? steps[Math.floor(runner.step) % 8] : 0;
        let bounce = running ? -Math.abs(stride) : 0;

        if (!motion.matches) {
            if (reclining) {
                bounce = 0;
            } else if (reactionTime > 0) {
                const pulse = Math.abs(Math.sin(reactionTime * Math.PI * 3));
                bounce = Math.round(
                    pulse *
                        (contact?.rub ||
                        reaction === 'feed' ||
                        reaction === 'drink'
                            ? 3
                            : -5),
                );
            } else if (mode === 'celebrate') {
                bounce = -Math.round(6 * Math.abs(Math.sin(wait * 7)));
            } else if (mode === 'using' && !isDish(destination)) {
                bounce = Math.round(3 * Math.abs(Math.sin(wait * 5)));
            }
        }

        ctx.drawImage(backdrop, 0, 0);
        const eating = mode === 'using' && isDish(destination);
        const bite = motion.matches
            ? 0.8
            : Math.min(1, (3 - wait) * 4, wait * 4) *
              (0.7 + 0.3 * Math.cos(wait * Math.PI * 3));
        const facing = running
            ? runner.heading
            : mode === 'using' && equipped[destination][0] > x
              ? 1
              : -1;
        art.animal(
            resident,
            x,
            y,
            sleeping,
            bounce,
            sleeping ? undefined : contact,
            stride,
            facing,
            pose,
            eating ? bite : 0,
        );

        if (reclining) {
            art.tuckIn(
                destination,
                x,
                y + (furniture[destination]?.[3] ?? 0),
                pose,
            );
        } else if (eating) {
            const [bx, by] = equipped[destination];
            const water = destination === 'waterDish';
            // The muzzle dips behind the front rim, above the food or water.
            ctx.save();
            ctx.beginPath();
            ctx.rect(bx - 12, by - 8, 25, 10);
            ctx.clip();
            art.dish(bx, by, water, Math.round(bite * 2));
            ctx.restore();

            if (!motion.matches && bite > 0.68) {
                const rise = Math.round(10 * (1 - bite));

                for (const side of [-1, 1]) {
                    art.oval(
                        bx + side * (8 + rise),
                        by - 13 - rise,
                        1,
                        water ? 2 : 1,
                        water ? '#6ce5ff' : '#ffce68',
                    );
                }
            }
        } else if (mode === 'using') {
            art.furnitureReaction(destination, x, y, wait);
        }

        if (contact || mode === 'celebrate') {
            art.affection(
                { x, lean: 0, rub: contact?.rub ?? false },
                y - 64 + Math.min(0, bounce),
            );
        }

        if (!napping) {
            art.toy(Math.round(ball.x), Math.round(ball.y), ball.angle, design);
        }

        target.style.left = ((x - 10 * pose) / 224) * 100 + '%';
        target.style.top = ((y - 52 + 11 * pose) / 150) * 100 + '%';
        toy.style.left = (ball.x / 224) * 100 + '%';
        toy.style.top = (ball.y / 150) * 100 + '%';
    }
    function stop() {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        last = 0;
    }
    function loop(time: number) {
        if (!visible || document.hidden) {
            return;
        }

        const dt = Math.min((time - last) / 1000, 0.05);

        if (dt < 1 / 30) {
            frame = requestAnimationFrame(loop);

            return;
        }

        last = time;
        tick(dt);
        paint();

        if (mode === 'drag' || (mode === 'asleep' && !reactionTime)) {
            return;
        }

        if (mode === 'idle' && !reactionTime) {
            if (!motion.matches) {
                timer = window.setTimeout(() => {
                    wait = 0;
                    wake();
                }, wait * 1000);
            }

            return;
        }

        frame = requestAnimationFrame(loop);
    }
    function wake() {
        stop();

        if (!visible || document.hidden) {
            return;
        }

        paint();
        last = performance.now();
        frame = requestAnimationFrame(loop);
    }
    function point(e: PointerEvent) {
        const bounds = canvas.getBoundingClientRect();

        return {
            x: clamp(((e.clientX - bounds.left) * 224) / bounds.width, 9, 215),
            y: clamp(
                ((e.clientY - bounds.top) * 150) / bounds.height,
                9,
                floor,
            ),
        };
    }
    function toss(quick: boolean) {
        meals.length = 0;
        mode = 'flight';

        if (quick) {
            ball.vx = ball.x < 112 ? 125 : -125;
            ball.vy = -166;
        }

        if (motion.matches) {
            ball.x = ball.x < 112 ? 162 : 62;
            ball.y = floor;
            mode = 'celebrate';
            wait = 0.75;
        }

        wake();
    }
    function down(e: PointerEvent) {
        if (napping || !e.isPrimary || e.button !== 0) {
            return;
        }

        toy.setPointerCapture(e.pointerId);
        const p = point(e);
        drag = {
            id: e.pointerId,
            start: p,
            previous: p,
            time: e.timeStamp,
            moved: false,
        };
        meals.length = 0;
        mode = 'drag';
        contact = undefined;
        reactionTime = 0;
        stop();
    }
    function move(e: PointerEvent) {
        if (!drag || drag.id !== e.pointerId) {
            return;
        }

        const p = point(e);

        if (
            !drag.moved &&
            Math.hypot(p.x - drag.start.x, p.y - drag.start.y) < 2
        ) {
            return;
        }

        drag.moved = true;
        const dt = Math.max(0.012, (e.timeStamp - drag.time) / 1000);
        ball.vx = clamp(((p.x - drag.previous.x) / dt) * 0.65, -240, 240);
        ball.vy = clamp(((p.y - drag.previous.y) / dt) * 0.65, -230, 160);
        ball.x = p.x;
        ball.y = p.y;
        drag.previous = p;
        drag.time = e.timeStamp;
        paint();
    }
    function up(e: PointerEvent) {
        if (!drag || drag.id !== e.pointerId) {
            return;
        }

        const quick = !drag.moved;

        if (e.timeStamp - drag.time > 100) {
            ball.vx = 0;
            ball.vy = 0;
        }

        if (!quick && ball.y > 105 && ball.vy > -80) {
            ball.vy = -95;
        }

        drag = undefined;
        toss(quick);
    }
    function cancel() {
        if (!drag) {
            return;
        }

        drag = undefined;
        ball.y = floor;
        mode = 'idle';
        wait = 2;
        wake();
    }
    function click(e: MouseEvent) {
        if (!napping && !e.detail && !drag) {
            toss(true);
        }
    }
    function visibility() {
        if (document.hidden) {
            cancel();
            stop();
        } else {
            wake();
        }
    }
    const observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;

        if (visible) {
            wake();
        } else {
            stop();
        }
    });
    // Keep the window moving even when the pet's animation loop is idle.
    const clouds = window.setInterval(() => {
        if (!visible || document.hidden || motion.matches) {
            return;
        }

        scenery.background(
            { ...pet, equipped },
            napping && (mode === 'settling' || mode === 'asleep'),
            performance.now() / 1000,
        );
        paint();
    }, 250);
    observer.observe(canvas);
    document.addEventListener('visibilitychange', visibility);
    motion.addEventListener('change', wake);
    toy.addEventListener('pointerdown', down);
    toy.addEventListener('pointermove', move);
    toy.addEventListener('pointerup', up);
    toy.addEventListener('lostpointercapture', cancel);
    toy.addEventListener('click', click);
    wake();

    return {
        nap,
        setBond(value: number | undefined) {
            if (value !== resident.bond) {
                resident.bond = value;
                paint();
            }
        },
        useFurniture(item: string) {
            if (
                !napping &&
                !isDish(item) &&
                furniture[item] &&
                equipped[item]
            ) {
                approach(item);
            }
        },
        react(kind: string, touch?: PetTouch) {
            if (!touch && (kind === 'feed' || kind === 'drink') && !napping) {
                const dish = kind === 'feed' ? 'bowl' : 'waterDish';

                if (
                    isDish(destination) &&
                    (mode === 'using' || mode === 'approach')
                ) {
                    meals.push(dish);
                } else {
                    approach(dish);
                }

                return;
            }

            contact = touch;
            reaction = kind;
            reactionTime = 1.1;
            wake();
        },
        dispose() {
            stop();
            clearInterval(clouds);
            observer.disconnect();
            document.removeEventListener('visibilitychange', visibility);
            motion.removeEventListener('change', wake);
            toy.removeEventListener('pointerdown', down);
            toy.removeEventListener('pointermove', move);
            toy.removeEventListener('pointerup', up);
            toy.removeEventListener('lostpointercapture', cancel);
            toy.removeEventListener('click', click);
        },
    };
}
