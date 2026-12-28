# Working on this repo

Read [DIRECTION.md](DIRECTION.md) before changing how the game plays, and [PLAN.md](PLAN.md) before adding a system. Don't add ideas nobody asked for.

## Testing

This is a game, and it is tested by playing it. Tests are only for what goes wrong without anyone noticing: lost saves, people who vanish, things held by nobody, impossible land, slowness. Anything you would notice by playing gets no test. To check how something plays, run it in the browser or write a script outside the repo, and throw it away.

While working, run only what covers your change:

- `npm run typecheck`
- `node tests/world.mjs 0 4`: one quarter of the checks that the world stays whole (0 to 3)
- `node tests/chaos.mjs 1 0.3 room`: random trouble for 0.3 game minutes (`room` or `outside`)
- `node tests/mix.mjs`: puts every kind of thing with water and fire, nobody acting, and prints what comes of it
- `node tests/scale.mjs far`: what the world costs (`journey`, `smooth`, `far` or `crowd`). Run nothing else meanwhile
- `node tests/fingerprint.mjs`: run before and after a refactor. The numbers must match.

Run `npm test` once, when you're done. It takes about a minute and must pass.

If it changes what's on screen, look at it in the browser too.

## Rules, not prompts

What happens to things is decided by a rule that looks at their parts every step, whoever or whatever brought them together. Food cooks because it is near heat. A bucket fills because its rim is under water.

- An action only moves things, or decides something only a person can: take, tie, give. It never has an effect of its own that the world could not have without it.
- Before adding an effect to `actions.ts`, ask: would it happen if the thing fell there, was thrown there, or floated there? It should, so write the rule in `src/sim` and let the action put things in place for it.
- A prompt is a shortcut to a pose or a place. Without it, the same thing must still be possible.
- Every rule like this gets a line in `tests/mix.mjs`, which puts things together with nobody acting.

## Code

- `src/sim` is the game and runs without a screen. The rest of `src` is drawing, input and camera.
- Both scenes share one simulation. Never copy rules for a scene.
- Entities are bags of parts (`parts.ts`). Rules check for parts, not names. Only what makes each monster itself may be special.
- Prefer a new line in `matter.ts`, `actions.ts` or `make.ts` over a special case.
- The player and people act through `start()` and `shove()`.
- A wish in `wants.ts` says what it is for (`about`), and that is what shows over their head. How they feel is worked out in `showing.ts`.
- What a crew does together is a job on its list (`jobs.ts`). Add a job there, and how it is done in `wants.ts`.
- Remove things with `World.remove()`. Take them out of hands or a vehicle with `drop()`, `leave()` or `World.detach()`.
- Two things pulling on each other go through `links.ts`. A new vehicle is a line in `VEHICLES` in `rules.ts`, a new tyre one in `TYRES`.
- Vehicles float (`driving.ts`) or roll (`wheels.ts`). On wheels, only force through the tyres moves it: never set its speed.
- Nothing may cost more because the world is big. Ask `w.near()` or `w.with()`, never go through everybody.
- Only what is near you is real. The rest is records (`records.ts`), and a new part that can change has to be written and read there. Never hold on to an entity that may be put away: keep its id.
- Changed how the world is made, or what a record looks like? Raise `VERSION` in `save.ts`. Old worlds then start over.
- Physics counts from `w.base`, not from the middle of the world. Go through `w.put()`, `w.ray()` and `w.inner()`.
- Rivers and lakes are `w.land.level()`, `depth()` and `current()`. They cost nothing until something is in them. `water.ts` is only puddles.
- A noise that can be heard says what made it: the last thing given to `w.noise()`, see `sounds.ts`. `src/sound.ts` plays it. New recordings are CC0 and get a line in `src/sounds/SOURCES.md`.
- In `src/sim`, use `rnd()`, never `Math.random()`.
- Tuning numbers go in `rules.ts` or `matter.ts`.
- Run `npm run format` before finishing. Keep comments short and plain.
