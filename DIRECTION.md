# Direction

What this game is, so that every change can be checked against it.

## The game

You travel across a vast, made-up country in a clunky van that can heave itself into the air for about a second. You camp at night. It goes on for as long as you like. There is no big story.

- **Something is always on the horizon.** Towers and other landmarks pull you forward. Smaller things on the way pull you off your path.
- **The ground matters.** Footing, slopes, weight and balance make walking interesting by itself. This already feels good, so protect it.
- **Night changes things.** It is cold, a fire helps, and noise attracts what lives out there.
- **Danger is a place you choose to enter.** You can sneak through, fight, or go around. Guards, brutes, goblins and mimics live there.
- **The van is a bit rubbish.** It is loud, it drops things, and it only just flies.

## What makes it fun

1. **Everything interacts with everything.** Rules are about heat, water, weight, noise and balance, not about campfires, buckets and carts. Interesting moments come from rules meeting.
2. **Nothing is faked.** No scripted special cases. If it can happen to one thing, it can happen to anything made the same way.
3. **Everyone is somebody.** People and monsters have tempers, notice things, make plans and hold grudges. It shows in how they move.
4. **Few buttons, many outcomes.** A new idea should reuse the buttons that exist.
5. **It is physical and silly.** Weight, stumbling, dropping things, bumping into each other.

## Look

Boxes. Flat colours, one grid texture, no detail for its own sake. The van is a box too.

## Not this

- No overheating or other meters to babysit.
- No giant that comes every night, no scripted set pieces.
- No delivery game. The crates in the room are there to give people something to do.
- No second copy of the rules. Both scenes run the same simulation.

## Before adding something

- Which existing rules does it touch? If the answer is one or none, rethink it.
- Can people and monsters use it, or suffer from it, as well as you?
- Is it a new line in a table (`MATTER`, `ACTIONS`, `make.ts`), or a special case? Prefer the line.

## Where it stands

**Works:** the country, landmarks and small places, footing, the van, day and night, fire, water, four monsters, five people, and the room.

**Not there yet**, in the order I would suggest:

1. **A reason to reach the next tower.** Right now the game only counts them.
2. **Dangerous places worth the risk.** Guarded towers exist, but sneaking, fighting and going round need to feel like three real choices.
3. **More things that pull you off your path.** There are six kinds of small place.
4. **Repairing the van**, and putting it back together. Set aside for later on purpose.
