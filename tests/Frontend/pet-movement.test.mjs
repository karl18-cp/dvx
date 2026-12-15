import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Resolve the same extensionless sibling import as Vite in the Node test runner.
const hooks = registerHooks({
    resolve(id, context, next) {
        return next(id === './pet-art' ? './pet-art.ts' : id, context);
    },
});
const { playFetch } = await import('../../resources/js/lib/pet-fetch.ts');
const { position } = await import('../../resources/js/lib/pet-park.ts');
hooks.deregister();

test('rapid changes of destination stay continuous and manual walks stop', () => {
    const pet = {
        id: 1,
        activity: 'move',
        started: 0,
        from_x: 22,
        from_y: 180,
        x: 554,
        y: 180,
    };
    assert.equal(position(pet, 1000).x, 167);
    assert.equal(position({ ...pet, x: 200 }, 1000).x, 167);

    for (let i = 1; i <= 100; i++) {
        const now = i * 50;
        const before = position(pet, now);
        pet.started = now;
        pet.from_x = Math.round(before.x);
        pet.x = i % 2 ? 22 : 554;
        assert.ok(Math.abs(before.x - position(pet, now).x) <= 0.5);
    }

    assert.equal(position(pet, 60000).x, 554);
    assert.equal(position(pet, 60000).walk, false);
});

test('ride and meadow transitions stay within the park and do not teleport', () => {
    for (const activity of ['slide', 'swing', 'bounce', 'explore']) {
        for (let id = 1; id <= 12; id++) {
            const pet = {
                id,
                activity,
                started: 0,
                x: 540,
                y: 200,
                from_x: 540,
                from_y: 200,
            };
            let last = position(pet, 0);

            for (let t = 25; t <= 65000; t += 25) {
                const p = position(pet, t);
                assert.ok(p.x >= 0 && p.x <= 576 && p.y >= 0 && p.y <= 240);
                assert.ok(Math.hypot(p.x - last.x, p.y - last.y) < 5);
                last = p;
            }
        }
    }
});

test('two quick servings finish in order and a nap cancels pending dishes', (t) => {
    // Drive the real room loop with a deterministic clock and observe the pet hit target.
    let time = 0;
    let frame = 0;
    const pending = new Map();
    const context = new Proxy({}, { get: () => () => {} });
    const canvas = { getContext: () => context };
    const button = () => Object.assign(new EventTarget(), { style: {} });
    const target = button();
    const toy = button();
    const globals = {
        document: Object.assign(new EventTarget(), {
            createElement: () => canvas,
            hidden: false,
        }),
        window: {
            matchMedia: () =>
                Object.assign(new EventTarget(), { matches: false }),
            setInterval: () => 0,
            setTimeout: () => 0,
        },
        IntersectionObserver: class {
            observe() {}
            disconnect() {}
        },
        requestAnimationFrame: (cb) => {
            pending.set(++frame, cb);

            return frame;
        },
        cancelAnimationFrame: (id) => pending.delete(id),
    };

    for (const [key, value] of Object.entries(globals)) {
        const previous = Object.getOwnPropertyDescriptor(globalThis, key);
        Object.defineProperty(globalThis, key, { value, configurable: true });
        t.after(() => {
            if (previous) {
                Object.defineProperty(globalThis, key, previous);
            } else {
                delete globalThis[key];
            }
        });
    }

    t.mock.method(performance, 'now', () => time);
    const game = playFetch(canvas, target, toy, {
        species: 'cat',
        name: 'Pip',
        equipped: { bed: [38, 109] },
        bond: 1,
    });
    function advance(ms) {
        for (let elapsed = 0; elapsed < ms; elapsed += 40) {
            time += 40;
            assert.ok(pending.size <= 1, 'multiple animation loops');
            const callbacks = [...pending.values()];
            pending.clear();

            for (const cb of callbacks) {
                cb(time);
            }
        }

        return Math.round((parseFloat(target.style.left) * 224) / 100);
    }
    game.react('feed');
    game.react('drink');
    assert.equal(advance(1400), 40);
    game.setBond(10);
    assert.equal(advance(1000), 40);
    assert.equal(advance(2200), 72);
    game.react('feed');
    game.nap(true);
    assert.equal(advance(2400), 28);
    toy.dispatchEvent(new Event('click'));
    assert.equal(advance(1000), 28);
    game.nap(false);
    assert.equal(advance(2400), 112);
    game.react('drink');
    assert.equal(advance(1600), 72);
    assert.equal(advance(3400), 112);
    toy.dispatchEvent(new Event('click'));
    const launch = toy.style.top;
    advance(240);
    assert.notEqual(toy.style.top, launch);
    game.react('feed');
    assert.equal(advance(2600), 40);
    assert.equal(advance(4800), 112);
    game.dispose();
    toy.dispatchEvent(new Event('click'));
    assert.equal(pending.size, 0);
});
