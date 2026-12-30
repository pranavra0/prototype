# Working on this repo

Read [PLAN.md](PLAN.md) before changing how the game plays or adding a system. Don't add ideas nobody asked for.

## Testing

This is a game, and it is tested by playing it. Tests are only for what goes wrong without anyone noticing: lost saves, people who vanish, things held by nobody, impossible land, slowness. Anything you would notice by playing gets no test. To check how something plays, run it in the browser or write a script outside the repo, and throw it away.

While working, run only what covers your change:

- `npm run typecheck`
- `node tests/world.mjs 0 4`: one quarter of the checks that the world stays whole (0 to 3)
- `node tests/chaos.mjs 1 0.3 room`: random trouble for 0.3 game minutes (`room` or `outside`)
- `node tests/mix.mjs` (or a share, `0 4`): puts every kind of thing with water and fire, nobody acting, and prints what comes of it
- `node tests/survey.mjs 6 12 1 [folder]`: six valleys from seed 1, after twelve days: what you see from where, how the camps got on, how they join up, and a picture of each from above. Not a test, read it. Turn the numbers in `VALLEY`, `WORLD`, `TOWNS` and `ASKS` in `rules.ts`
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
- A wish in `wants.ts` says what it is for (`about`), and that is what shows over their head. What they are out for in the long run is in `journeys.ts`. How they feel is worked out in `showing.ts`.
- What a crew does together is a job on its list (`jobs.ts`). Add a job there, and how it is done in `wants.ts`.
- What you tell them goes through `talk.ts`, and how they do it, step by step, through `chains.ts`. Whoever is told goes: never choose for the player.
- Remove things with `World.remove()`. Take them out of hands or a vehicle with `drop()`, `leave()` or `World.detach()`.
- Two things pulling on each other go through `links.ts`. A new vehicle is a line in `VEHICLES` in `rules.ts`, a new tyre one in `TYRES`.
- Vehicles float (`driving.ts`) or roll (`wheels.ts`). On wheels, only force through the tyres moves it: never set its speed.
- Nothing may cost more because the world is big. Ask `w.near()` or `w.with()`, never go through everybody.
- Only what is near you is real. The rest is records (`records.ts`), and a new part that can change has to be written and read there. Never hold on to an entity that may be put away: keep its id.
- The valley is rolled once from the seed, before you start (`valley.ts`, `places.ts`): the rim, river, gorge, his place, the camps and the ways between, which must join up without his bridge. What stands in it is chosen in `fill.ts`, numbers in `VALLEY` and `WORLD`. Ways in `land.web` marked `his` go over his bridge or to his door: only you take those.
- A night out is `camping.ts`: out of the wind, resting, and waking at the last fire. Anything solid keeps the wind off, whoever put it there.
- Changed how the world is made, or what a record looks like? Raise `VERSION` in `save.ts`. Old worlds then start over.
- Physics counts from `w.base`, not from the middle of the world. Go through `w.put()`, `w.ray()` and `w.inner()`.
- What was built is a form (`forms.ts`), ruined (`ruin.ts`), loses whatever nothing holds up any more (`held.ts`), then read for spots (`spots.ts`) that whoever belongs there gets to live on (`keepers.ts`). Each knows nothing of the others: add a line to one, never a case for two. Nothing is checked or put right so that it can be reached.
- There are floors above floors. A place up on one has `on`, its height. Ask `stand()`, `floorAt()` or `under()` in `decks.ts` what is there, not `land.y()`.
- What can be switched on is `gear` (`gear.ts`, numbers in `GEAR`). A winch is a rope that is one too. A new one is a line in `make.ts`, `matter.ts` and `GEAR.found`.
- A hub without a wheel takes any loose wheel that gets to it (`hubs.ts`). A rope that hangs can be climbed (`climbing.ts`). Neither asks who.
- Who belongs together is a side (`sides.ts`), and `agent.side` says which. What a camp has is what lies there. Never give it a stock or a price: carriers walk there with it (`carriers.ts`, `trekking()` in `journeys.ts`, `life.ts` out of sight).
- What a camp asks for is a line in the table in `asks.ts`, and whether that is done a question about the world in `answers.ts`. There are no quest states: it counts whoever did it, however, and agreed to or not. What they give (`prizes.ts`) is a real thing that lies there, by id.
- What has happened is a fact (`news.ts`), made of events. A side's `mood` only changes when somebody who knows brings it home, by the table in `NEWS`. Never let a side know anything another way.
- He (`him.ts`) follows the same rules as anybody. Who holds a place is whoever is there. What he does goes for any side with somebody greedy at its head: ask `greedy()`, never for his id.
- What can be blown out of a building has `falls` in `forms.ts`. Only the middle of his bridge does.
- Bubbles (`src/bubbles.ts`, what goes in them in `src/icons.ts`) are the only thing drawn over a head. Nothing in `src/sim` knows about them, or about flags and keys.
- A way over a gap is found where something lies or hangs (`crossings.ts`), and feet wear paths (`worn.ts`). Both are coarse and kept with the world.
- Rivers and lakes are `w.land.level()`, `depth()` and `current()`. They cost nothing until something is in them. `water.ts` is only puddles.
- A noise that can be heard says what made it: the last thing given to `w.noise()`, see `sounds.ts`. `src/sound.ts` plays it. New recordings are CC0 and get a line in `src/sounds/SOURCES.md`.
- In `src/sim`, use `rnd()`, never `Math.random()`.
- Tuning numbers go in `rules.ts` or `matter.ts`.
- Run `npm run format` before finishing. Keep comments short and plain.
