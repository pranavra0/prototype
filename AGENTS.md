# Working on this repo

Read [DIRECTION.md](DIRECTION.md) before changing how the game plays, and [PLAN.md](PLAN.md) before adding a system. Don't add ideas nobody asked for.

## Testing

Keep it short. While working, run only what covers your change:

- `npm run typecheck`
- `node tests/rules.mjs 0 6`: one sixth of the rule checks (0 to 5)
- `node tests/chaos.mjs 1 0.3 room`: random trouble for 0.3 game minutes (`room` or `outside`)
- `node tests/scale.mjs far`: what the world costs (`journey`, `smooth`, `far` or `crowd`). Run nothing else meanwhile
- `node tests/fingerprint.mjs`: run before and after a refactor. The numbers must match.

Run `npm test` once, when you're done. It takes about a minute and a half and must pass. Fixed a bug? Add a small check to `tests/rules.mjs`.

If it changes what's on screen, look at it in the browser too.

## Code

- `src/sim` is the game and runs without a screen. The rest of `src` is drawing, input and camera.
- Both scenes share one simulation. Never copy rules for a scene.
- Entities are bags of parts (`parts.ts`). Rules check for parts, not names. Only what makes each monster itself may be special.
- Prefer a new line in `matter.ts`, `actions.ts` or `make.ts` over a special case.
- The player and people act through `start()` and `shove()`.
- Remove things with `World.remove()`. Take them out of hands or a vehicle with `drop()`, `leave()` or `World.detach()`.
- Two things pulling on each other go through `links.ts`. A new vehicle is a line in `VEHICLES` in `rules.ts`.
- Nothing may cost more because the world is big. Ask `w.near()` or `w.with()`, never go through everybody.
- Only what is near you is real. The rest is records (`records.ts`), and a new part that can change has to be written and read there. Never hold on to an entity that may be put away: keep its id.
- Changed how the world is made, or what a record looks like? Raise `VERSION` in `save.ts`. Old worlds then start over.
- Physics counts from `w.base`, not from the middle of the world. Go through `w.put()`, `w.ray()` and `w.inner()`.
- In `src/sim`, use `rnd()`, never `Math.random()`.
- Tuning numbers go in `rules.ts` or `matter.ts`.
- Run `npm run format` before finishing. Keep comments short and plain.
