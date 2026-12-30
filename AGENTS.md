# Working on this game

A small physics game in TypeScript. `src/sim` is the game and runs without a
screen. The rest of `src` draws it and reads input.

- The best code is the least that is easy to follow. Delete before you add.
- Write the concrete thing. No layers for what might be needed later.
- One home for each rule, one owner for each piece of state.
- When something is replaced, the old one goes in the same commit.
- Rules look at what a thing is made of, never at its name or who used it.
- You and everyone else act through the same functions.
- Nothing may cost more because the world is big: only ask what is near.
- In `src/sim`, use `rnd()`, so the same seed gives the same game.
- Numbers to tune go in `rules.ts` or `matter.ts`.
- Test only what you would not notice by playing. Play it to check the rest.
- Ask before adding a system, a dependency or a new kind of state.
- No plans, reports or progress files.

Before you finish: `npm run format`, then `npm test`.
