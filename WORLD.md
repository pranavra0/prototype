# The world

A proposal for how the whole open world is made. If agreed, it replaces the land and the wants of stage 5 in [PLAN.md](PLAN.md), and most of stages 9, 10 and 13. What the game is stays in [DIRECTION.md](DIRECTION.md).

## The core

**Build it whole. Break it. Let things move in where it suits them.**

Nobody places a dungeon, an ambush or a camp. The seed makes huge structures and ruins them. Then the game looks at what is left: this spot has a roof, that one overlooks the only way through, that hall has one way in. Everything that lives here likes certain spots, and takes them. What you find is what comes of that.

- Raiders like to look down on a narrow way. So there is an ambush, and it is where you would have put one.
- People like a roof and a wall at their back. So there is a light under the broken deck.
- A beast likes a deep place with one way in. So that hall is a dungeon.
- Nobody likes the bare middle of a wall. So it is empty, and it is only a wall, going on for a kilometre.

Nothing is checked. A way may not go through. The seed never asks whether you could get there, and what lies about is never picked to help.

## Five steps, five lists

Each step only looks at what the one before it made. Each is a list, and adding a line to one works with everything on the others.

### 1. Countries: a few big decisions

The land comes in countries about a kilometre across, with ragged edges. Each rolls a few things, once, and everything in it follows from them:

- two or three **forms**, no more
- one kind of **ruin**
- one thing there is **plenty** of, and one there is none of
- **how full** it is. Many are nearly empty

So one is leaning walls, flooded, with raiders. The next is stacked decks under snow, and nobody. You can tell from a ridge that it is somewhere else. Rolling everything everywhere gives porridge.

### 2. Forms: what was built

Each is a shape with character, made by hand as a small recipe, from tens of metres to kilometres. They run on through each other and through the hills, and nothing makes room for anything.

| Form | What it is to someone small |
|---|---|
| **wall** | a horizon. Ledges, openings, a road along the top |
| **decks** | floors above floors, with holes. The ground is in the shade |
| **shaft** | a hole you can see down, with a stair or ledges round it |
| **stair** | steps too big for anybody, going up out of sight |
| **span** | a road in the air: bridge, pipe or channel |
| **hall** | indoors, and enormous. Dark, with pillars |
| **stacks** | towers close together, joined high up |
| **frame** | beams and nothing else. Never finished |

**Paths come with them.** Every form has edges, ledges and openings that someone could walk on, and you see them from afar. They look as if they lead somewhere, because once they did.

**Some are rare.** A few turn up once in ten kilometres, and one of those is worth telling somebody about.

### 3. Ruin: what happened to it

**Snapped, tilted, sunk, buried.** Whatever breaks off lies below where it was, as rubble that can be climbed and as beams and slabs that can be carried. So a gap tends to have something near it that might do, or might not.

### 4. Spots: what is left

The game reads the shape and finds the spots in it. A spot is a few measurements and nothing more:

| It is | Measured by |
|---|---|
| **covered** | something overhead |
| **high** | how much can be seen from it |
| **narrow** | how little room there is to go round it |
| **deep** | how far in from the open |
| **closed** | how many ways in |
| **warm, wet, rich** | heat, water, or plenty of something near it |

It never knows what form it is on. So a new form needs nothing else to be lived in, and a spot that you or a falling beam made counts as well.

### 5. Who moves in

Everyone who lives here is a line: the spots they like, what they do with one, and how it shows from afar.

| Who | Likes | Does | Seen from afar |
|---|---|---|---|
| **nobody** | most of it | | dark and still |
| **camp** | covered, warm | keeps a fire, takes you in or does not | a light, smoke |
| **raiders** | narrow and high | wait, take what you carry, bring it home | nothing, if you are not looking |
| **guards** | closed, rich | keep everyone out | a lamp going back and forth |
| **beast** | deep | sleeps, hunts at dusk, comes back | bones, and quiet |
| **little ones** | small and rich | take things that lie about | things that move |
| **machine** | where it was built | one thing, for ever | the biggest thing that moves |
| **traveller** | the next spot | goes to somewhere you can see | someone far off on a ridge |

**A want is about a spot:** have it, keep it, get there, or bring something back to it. That is all the wants there have to be at first.

**They do it without you.** Spots change hands. Raiders drive a camp out, the camp walks, the beast moves into what is empty. It goes on in rough strokes far away and for real near you, as it does already.

## Why you go and look

- **Three sizes, always.** Something enormous far off shows the way. Something middling hides what is behind it. Something small is right here. Structures cross at angles, so walking past one shows the next.
- **Several things pull at once**, in different directions, and some more than others. Never a row of them along a road.
- **What moves or gives light is seen from furthest**, because there is so little of it.
- **Big and quiet is the ordinary state.** Alive does not mean busy. It means that when you see a light, somebody lit it.

## How we balance it

By looking at whole worlds, not at a scene made for it. One command makes many worlds, lives some days in each, and says:

- how much you can see from where you stand, and how many ways it pulls
- how far it is from one thing worth a look to the next
- how much can be reached on foot, with a beam or a rope, or not at all. **Told, never put right**
- who lives where, what changed hands, and what nobody ever used
- how different two countries are

It also draws each world from above, and lists the oddest things that happened, with the seed and the place, so that you can go and stand there. The numbers it turns on are all in one table: how full, how broken, how rare, how far apart.

## Room for more

| New | Is | And then |
|---|---|---|
| form | a recipe in 2 | it is ruined, read and lived in by all there is |
| kind of ruin | a line in 3 | it happens to every form |
| someone | a line in 5 | finds itself somewhere to live in every country |
| loose thing | a line in `make.ts` | is lying about, for everyone to use |
| weather | changes what is warm, wet or covered | and so who is where |

A robot that stacks stones is one line in 5, one day. Nothing waits for it.

## What it takes

**Stays:** the hills, rivers and lakes, the physics, carrying, ropes, vehicles, people, monsters, fires, saving, and life far away.

**Goes:** the giant pipe down the middle, the pumps, the grid of small places, and the trail that joins them up. The river scene and the lab go once the world does their job. The room is only there for tests.

**The hard part is floors above floors.** The ground has one height for each spot, and dropping things, finding a way and putting someone somewhere all go by it. Whoever is put away is put back on the bare ground, so nobody could live on a deck. All of that has to ask "what is under this point?" instead. It comes first, or nobody can live in what we build.

**Distance.** The thing on the horizon is 1.8 km away, about 25 minutes on foot if nothing keeps you. See [JOURNEY.md](JOURNEY.md).

**In what order:** floors, then all five steps at once and everywhere, with short lists. Six forms, four kinds of ruin, the spots, and everyone in the table but the machine. Then only longer lists, and the numbers.

## Where this comes from

- **Mosa Lina:** levels and tools are made by hand, put together at random and never checked. So: recipes with character, and no promises. [Its maker on it](https://afterjourneysend.substack.com/p/mosa-lina-2023-ramifications-of-radical)
- **Breath of the Wild:** towers with events in between felt guided and too linear. What worked was things of different size and pull, some hiding others. [Notes on the talk](https://gist.github.com/idbrii/e39fe96279aa1670319bfa521d907399)
- **Rain World:** creatures are there for themselves, not as obstacles. Even so, its makers ended up marking which rooms suit which creature. Here the shape does that. [Interview](https://gamedeveloper.com/design/crafting-the-complex-chaotic-ecosystem-of-i-rain-world-i-), [more](https://unity.com/blog/exploring-procedural-design-rain-world)
- **S.T.A.L.K.E.R.:** groups choose places, places have room for so many, and it goes on in rough strokes out of sight. [How it works](https://robe127.github.io/stalker-anomaly-modding-guide/systems/smart-terrains/)
- **Porridge:** a thousand mixtures of everything all taste the same. Fewer and bigger decisions, that go together, with some of them rare. [Oatmeal spice](https://www.boristhebrave.com/2026/07/05/oatmeal-spice/)
- **BLAME!:** long silence, then a spark. The size of it tells the story. [Essay](https://zahr.substack.com/p/blame-the-dying-earth-masterpiece)
