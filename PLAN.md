# Plan

How to get from the prototype to [DIRECTION.md](DIRECTION.md). Each stage ends in something playable, and changes only the code it needs.

## How everything gets to interact

Three short lists, and rules that only look at the lists:

- **Properties:** what a thing is. Weight, size, burns, floats, edible, breaks, soaks, conducts noise.
- **Actions:** what can be done to anything with the right properties.
- **Wants:** why someone would do it. Warm, fed, safe, curious, loyal, cross.

A new property works with every action. A new action can be used by everyone. A new want gives every object another use. Adding to a list multiplies; adding a special case only adds one.

## What is in the way

| Today | Problem | Change | Stage |
|---|---|---|---|
| People choose from `wants.ts`. Monsters run their own state machines in `monsters.ts` and skip `start()` | A goblin cannot follow, take an order or use most actions | One brain for everyone. A kind of creature is a body plus how strong each want is | 1 |
| Actions ask for `kind === 'wood'`, `'food'`, `'fuel'` | Every new object needs code in many places | Ask for properties: burns, edible, fuels | 1 |
| `w.van` is the only vehicle, and only `w.me` can get in | No other vehicles, no passengers | Vehicles are parts. Anyone can ride or drive | 2 |
| Held, loaded, towed and seated are four separate mechanisms | Carrying together and ropes would make six | One kind of link between two things, in one file | 2 |
| One ground height per spot, and water, dropping and footing all use it | Nothing can lie, flow or be found on an upper floor or under a roof | Ask "what is under this point?" instead | 3 |
| Path finding only works in the room. Outside, people steer by feel | A crew gets stuck on rivers and buildings | The same path finding on a patch of ground around whoever asks | 3 |
| `w.nav` also means "we are in the room" | Rules behave differently per scene | Rules never ask which scene it is | 3 |
| A place's shape is in `places.ts` and its contents in `residents.ts` | Hard to add many, impossible to combine | One table of pieces, each with its shape, prize and contents | 4 |
| Far away people only see to themselves | They never join others, get caught or come after you | More plans in `life.ts` | 5 |

## Stages

### 1. Company (built)

Left over: guards, brutes and mimics still run on habit in `monsters.ts`, so they can be lured and carried but not won over. Moving them to the one brain comes first in stage 2. The horizon and route finding in the open were brought forward from stage 3, in a simple form.

You start alone, on foot, on high ground, with the thing on the horizon in view and a few logs. No van, no camp, no friends.

- Fire is noticed from as far as its size allows. Those who notice decide whether to come, by temper and wants.
- Generated people: name, body, temper, obedience, likes, fears.
- Winning them over: food, warmth, getting them out of trouble.
- **Call** and **send**, including staying put.
- **Picking up and throwing the living.** Taking hold of something asks what it weighs, not whether it is alive. They may wriggle, and they remember how you treated them. Thrown at something, they start on it when they land.
- A crowd of thirty small ones has to run smoothly.
- One brain. Goblins move over first, so the first crew can already be mixed. Then the others.

*Done when* you can light a fire, meet a stranger, win them over and send them for wood, and two strangers do it noticeably differently.

### The ground it stands on (built)

- The world is made around you a region at a time and put away behind you. What you never touched is made again from the seed, and only what changed is written down.
- People far away go on living in rough strokes. How many there are does not matter.
- The world is kept in the browser.
- It costs the same after ten kilometres, and works the same a thousand kilometres out. `tests/scale.mjs` holds the numbers.

### 2. Heavy things

- Links. Then carrying together: the weight is shared, and one falling makes it everybody's problem.
- **Rope**, tied between any two things, or a thing and the ground. Tow, haul up, lower down, hold a door, trip someone, tie up a goblin. It burns and it snaps.
- Riding and driving for all. Three vehicles that differ only in numbers: the van, something small and quick, something slow that hauls.
- Beams and slabs: long, heavy, good for crossing gaps.

*Done when* three people can get a dead van out of a ditch, in a way nobody planned.

### 3. Country

- **Rivers and lakes** with a level and a current. Things float or sink by weight and size. Wet people are cold people. Fords, rafts, bridges and ropes all come from that.
- Regions that feel different: open plain, gorge, forest, flooded ground, ruins.
- Structures big enough to go into, with floors, shafts and gaps.
- The thing on the horizon, visible from every high place.
- Spacing by rule, not luck. A test stands on hundreds of spots and checks what can be seen and how far the next thing is.

*Done when* you keep leaving your route because of something you saw.

### 4. Challenges

A generated challenge is:

- **a prize:** a vehicle, someone in trouble, or something big and useful, visible from outside
- **one to three obstacles:** too high, too heavy, too narrow, across water, guarded, or a door that has to be held
- **loose stuff nearby**, not picked to be the answer

Some pieces are made by hand, and the generator combines them. Buttons, doors and seesaws only feel weight, so a person, a crate or a sleeping brute all work.

*Done when* the same challenge has been beaten three different ways, one of them a way we did not expect, and some are walked away from.

### 5. Lives

- Knocked out, killed, and carrying on as someone else.
- Those left behind keep going by the hour: camp, wander, join others, get caught, come after you.
- Meeting them again, with their memory of you.

*Done when* you run into someone you abandoned, and they have something to say about it.

## Actions to add

Few, and each useful on many things.

| Action | Stage | Works on |
|---|---|---|
| call, send | 1 | everyone |
| pick up, throw | 1 | already there for objects. Now anyone light enough too |
| give | 1 | anything held, to anyone |
| lift together | 2 | anything too heavy for one, people included |
| tie, untie | 2 | any two things |
| ride, drive | 2 | any vehicle, by anyone |
| climb, boost | 3 | ledges, stacks, vehicles, each other |

Buttons for the player: call and send are new. The rest go on E and F, which already pick what fits.

## Tricks

When someone finds a way round a challenge, ask one thing: does it follow from the rules?

- **Yes:** keep it, however silly or strong. Never add a special case to stop it.
- **It is dull and always best:** give the other ways more to offer, or change a rule for everything.
- **It crashes, or things pass through each other by mistake:** that is a bug. Fix it.

## How we know it is working

- **Mix test:** every action on every kind of thing, in short random runs. Nothing breaks, and it prints pairs that do nothing. Those are gaps to fill or accept.
- **Story test:** run a few days without a player. Count chains where one rule set off another, and time spent idle. In five runs of today's camp, people spent 63 to 97% of the day just wandering.
- **Playing it:** after each stage, about twenty minutes. If there is nothing to tell a friend, fix that before the next stage.

## Not decided

- How far the thing on the horizon is, and what happens when you reach it.
- What the structures and regions look like, beyond boxy and enormous.
- Which creatures there are. The four monsters are placeholders.
