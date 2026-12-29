# Plan

How to get from the prototype to [DIRECTION.md](DIRECTION.md). Each stage ends in something playable, and changes only the code it needs.

## The loop

See something, go and get it with whoever you have, haul it out, camp. Then someone wants something further on.

Each day: something catches your eye, you get in, across or up it, and at the fire you decide what is worth carrying on with. There is always a longer way round.

Your own goal stays the thing on the horizon. What others want pulls you off course, and the more of you there are, the more directions it pulls in.

## How everything gets to interact

Three short lists, and rules that only look at the lists:

- **Properties:** what a thing is. Weight, size, burns, floats, edible, breaks, soaks, conducts noise.
- **Actions:** what can be done to anything with the right properties.
- **Wants:** why someone would do it. Warm, fed, safe, curious, loyal, cross.

A new property works with every action. A new action can be used by everyone. A new want gives every object another use. Adding to a list multiplies; adding a special case only adds one.

## How the world is made

What it was for, and what lives off it, is in [DIRECTION.md](DIRECTION.md#what-it-was-for). This is how the seed gets there. The lines, the ground and where places stand come in [stage 5](#5-land-and-wants), together with the wants. What runs in them, and who lives off it, comes later.

**Build it whole, then break it.** First a system that would have worked, then its age: snapped, tilted, buried, flooded. The breaks are where things happen, and what broke is what lies about there.

1. **Lines** go on for kilometres and carry one of four things: heat, water, earth or scrap. Pipes, channels, cables. Each is a function of the place, as rivers are. Rivers run across your way, so these mostly run along it.
2. **Ground** comes in large patches: slabs, giant steps, open snow. Open is a kind of its own, and there is most of it.
3. **Places** go where the first two give a reason. A pump is where a pipe meets a river.
4. **Trails** join places that are near each other.
5. **Actors** go where there is what they need.

**The world is the map.** You look up and can tell where to go, and people find their way by the same things you see. No map screen, no markers.

**The shape of the ground never changes while you play.** Structures break, move and open, water rises and falls, and snow lies. That is written down with the region, on top of what the seed says.

**Every actor is a line in one table:** what it needs, what it changes, and what it leaves behind.

| Actor | Needs | Changes | Leaves |
|---|---|---|---|
| village | heat, water | grows food, burns wood, treads snow down | smoke, paths, stumps |
| cleaner | something rusty | takes the rust off | a pipe that shines, and flakes under it |
| stacker | loose things | puts them in a heap | bare ground, and a heap |
| fuel drinker | fuel | empties whatever holds it | dry vehicles |

These are examples, to show the shape of it. A new one is a new line, and the seed finds it somewhere to live. Some good spots stay empty, for you and for whatever we think of later.

### State and actors

**A place is some state, and some actors who want it otherwise.** The seed only sets out those two. It never makes the outcome.

- **State is on the thing**, as heat and wet are: rust, snow, what is stacked, what is growing. It drifts by itself. Rust comes with wet and time.
- **An actor wants a state, not a task.** The cleaner wants no rust within its reach. So it needs no list of pipes, works on anything that rusts, your van included, and stops when there is none.
- **They pull against each other**, and against the drift. What you find is where that has settled. Two who want opposite things never finish, and that is worth watching.
- **It looks after itself.** Put any actor beside any state and the place comes to make sense. Take one away and it drifts back. Nobody has to keep the two in step, the seed included.
- **It has been going on for ages before you come.** When a region is made, its state is worked out from who lives within reach, by the same rates, so the pipe beside a cleaner is already clean. After that it is written down like everything else, and catches up when you return.
- **You are an actor too.** Rust a pipe, bring a cleaner somewhere new, or steal what they stack, and the rest follows.

**A role stays the same everywhere.** A cleaner is a cleaner in every world. Where it is, what it has to make do with and who is in its way is what differs.

## Strength

The only bar anyone has. Everything that can go wrong takes from the same one, so everything is weighed against everything else. Wet, off balance and loaded down are things you see on the body, not more bars. A vehicle still shows its fuel and burst.

In shares of an ordinary person's full strength:

| Takes | Today | | Gives | Today | Stage 5 |
|---|---|---|---|---|---|
| a night with no fire | 0.70 | | daylight | stops at three quarters | **stops at half** |
| up to the neck in water | 0.48 a minute | | a fire | full in 50 seconds | slower, if camp is over too soon |
| swimming | 0.3 a minute more | | raw food | 0.25 | the same |
| head under | 2.1 a minute | | cooked food | 0.6 | the same |
| a blow from someone your size | 0.13 | | burnt food | 0.05 | the same |
| a charging brute | 0.38 | | | | |
| a bad landing | by how hard | | | | |

- **What that does:** a night is 150 seconds. With no fire, full strength just lasts it, and half lasts under two minutes. So a day without food or a fire makes the next dusk matter.
- **The same for everyone** (built). You lose to the cold what anyone else does.
- **Three quarters for now.** At half, 25 of 30 people were out cold on the second night: nobody had wood, or went for any. First they have to see to it before dark, as a job (stage 3) or a want (stage 5). Then set `rest` in `rules.ts` to half and count again.
- **Half is half of their own.** The big have more, the small less.
- **Hunger moves with it** (built). People look for food under 0.4, or everybody would be hungry all day.
- **At nothing** you pass out, wake nearby at half, and your crew has scattered. That stays.
- **To check:** simulated days with nobody playing. Most people should get through the night, and nobody should spend the day only looking for food.

## What is in the way

| Today | Problem | Change | Stage |
|---|---|---|---|
| Actions ask for `kind === 'wood'`, `'food'`, `'fuel'` | Every new object needs code in many places | Ask for properties: burns, edible, fuels | 1 |
| A want is over in one step | Nobody can be after anything that takes a day | Wants kept as steps, near and far | 5 |
| Far away people only see to themselves | They never join others, get caught or come after you | More plans in `life.ts` | 5, 11 |
| `w.nav` also means "we are in the room" | Rules behave differently per scene | Rules never ask which scene it is | 9 |
| One ground height per spot, and water, dropping and footing all use it | Nothing can lie, flow or be found on an upper floor or under a roof | Ask "what is under this point?" instead | 9 |
| Outside, a crew finds its way in a simple form | It will not do for floors, shafts and gaps | The same path finding on a patch of ground around whoever asks | 9 |
| A place's shape is in `places.ts` and its contents in `residents.ts` | Hard to add many, impossible to combine | One table of pieces, each with its shape, prize and contents | 9 |
| Food is only what the seed put there, or what a dead monster leaves | Nobody can stay anywhere for long | It grows, where it is warm and wet | 10 |
| Places are on a grid of their own, one kind drawn at random | Nothing is where it is for a reason | Lines first, then places where they meet or break | 5 |
| Only heat and wet change on a thing by themselves | Nobody can look after anything, or let it go | More states that drift, with rates that also work far away | 9, 10 |
| How high water stands comes from the seed alone | Nothing can be drained or flooded | What was pumped is written down with the region | 9 |

## Stages

### 1. Company (built)

Guards, brutes and mimics moved to the one brain in stage 2. The horizon and route finding in the open were brought forward from stage 3, in a simple form.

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

### 2. Heavy things (built)

Left over: held, loaded and seated are now one mechanism, in `hands.ts`. Hands on something heavy and rope are the other, in `links.ts`. So two, not one. There are no doors to hold yet, and nobody ties a rope or takes a vehicle unless you send them.

- Links. Then carrying together: the weight is shared, and one falling makes it everybody's problem.
- **Rope**, tied between any two things, or a thing and the ground. Tow, haul up, lower down, hold a door, trip someone, tie up a goblin. It burns and it snaps.
- Riding and driving for all. Three vehicles that differ only in numbers: the van, something small and quick, something slow that hauls.
- Beams and slabs: long, heavy, good for crossing gaps.

*Done when* three people can get a dead van out of a ditch, in a way nobody planned.

### Water (built)

**Rivers and lakes** with a level and a current. Things float or sink by weight and size. Wet people are cold people. Fords, rafts, bridges and ropes all come from that.

### 3. A crew without the bother (built)

In 24 simulated camps of six people, 7 had trouble: over wood and food left lying about, dropped wood, and the fire.

**A job** is: do this, to that, over there, needing this many. Each crew has one list. People claim jobs from it, so two never go for the same thing. Everything below only adds jobs to the list, so any of it can be swapped or tuned.

- **Copying** is the default. It stops when you walk off or start something else.

| You | They |
|---|---|
| take hold of something heavy | join in until there are enough |
| gather wood, or anything else | gather the same thing |
| go careful, or run | do the same |
| get in a vehicle | get in |
| go for someone | the bold join, the rest hang back |

- **Pointing** is for a second job. They come back by themselves when it is done.
- **Calling** cancels whatever they were at and brings them back.
- **Habits** fill the gaps. With nothing to do, the tidy feed the fire and the nervous watch the dark.

Three keys, one for each thing you deal with: your hands, your people, and over there. All are built.

| Key | Tap | Hold |
|---|---|---|
| **E** hands | empty: take what you face. Full: put it to what you face, or down | the other thing: light, eat, open, untie |
| **R** people | come here: the one you look at, or everyone if you look at nobody | see what everyone with you is after (built). Changes nothing |
| **G** there | everyone with you goes | talk: click this, then there |

- **Someone you call by name goes first** (built). They look at you, and the next G is theirs. Otherwise it is the nearest who can manage it.
- **You have to look straight at someone** to call only them, so that a tap in a crowd calls the crowd (built).
- **A tap never uses up what you hold on its own** (built). Reaching for a log just too far away must not light the one in your hands. Mopping and filling go on for as long as E is held.

**This, then there** (built, `talk.ts` and `chains.ts`). One sentence for you and for them, and what comes of it is up to the two things.

- **Hold G to talk.** The camera draws back and there is a pointer. They stop and look at you, and nobody begins before you let go, so there is no hurry. Click this, then there, and so on. Right click takes back the last. What fits what they have is marked, with one word.
- **You talk to a group you can see:** everyone with you, or, if you click one of them, those at something already. Whoever is lit goes. The wheel makes it fewer, and that is the only way to split them. No order ever chooses for you.
- **Together:** one takes it and the rest go along, or all lend a hand if it is heavy. If the one who has it is knocked out, another takes over.
- **A ring:** click the first thing again, or another like it. Each then goes round by themselves, with any other of its kind, until they are called.
- **What cannot be done is skipped.** In a ring they wait for more.
- **In the corner** each group stands apart, over what it is at.
- **Left out:** patrols, people as the thing to take, and orders that last through being put away.

**Trouble is always caused, never rolled.** At work, only something serious breaks a job. Around the fire, smaller grudges come out. The cause is physical and could have been seen: dropped, soaked, tripped by a beam. Aim for trouble at one camp in four, and now and then on the road.

*Done when* you can move a beam, gather wood and pass a guard with six people, without giving anyone an order twice, or reading the bar at the bottom.

### 4. Showing it (built)

Left over: nobody has played it for twenty minutes yet. `!` is only for danger, not for noticing a fire or a friend. Someone behind a hill or a wall cannot be seen by holding R.

Stillness, then one clear beat. The body says what kind of thing someone is up to, and holding R says exactly what.

- **One held pose for each feeling** (`POSES` in `puppet.ts`): cold is hunched and shivers, scared leans away, cross is squared up, stuck tilts its head, idle slouches. Upright means busy. How strongly depends on who they are. You get cold like anyone else.
- **A dead stop before a big reaction**, for everyone but you: a guard that sees you, a fright, going for someone, catching fire. It is real time, a fifth of a second for the rash and up to 0.8 for the careful (`beat` in `rules.ts`). A guard is about 1.5 m further off a second and a half after it sees you than it was without.

- **Four marks:** `!` danger, `?` stuck, `…` waiting, and a small model of the thing they want. The model says what, the body how they feel about it.
- **The model comes by itself only for their own ideas**, strangers included, and not again for the same thing within 40 seconds. Not when they copy you or were sent.
- A mark comes when something changes, lasts about a second and goes. Never a row of them.
- **Holding R** shows what everyone with you is after, for as long as it is held: what it is for, so the fire and not the log. Nothing over someone means they are free.
- **An order answers back** (built). Before G: who would go, and how many are missing. After it: the target lights up and they hop. A call runs out over the ground as far as it is heard, and someone called by name stays marked until the next G.
- **People are cubes in the corner** (built), you included, as full as they are strong, with what they are at below them. Past ten, those with nothing to show are one pile with a number.
- **What can be used shows it as you walk up** (built): a dot, then its key. A refusal says why, and it is always physical. Whoever cannot be sent is faded, with the reason below them.
- **On screen all the time:** those cubes and nothing else. Keys show over what they would work on, the time of day and your vehicle while R is held.
- **The game never explains itself.** No messages about who likes you, who left or why, and no count of places found. Showing thoughts (T) is for development only.

*Done when* you can tell what each of six people is up to with T off.

### 5. Land and wants

> Being worked on, by [WORLD.md](WORLD.md). It replaces the giant pipe, the pumps, the small places and the trails between them that are described here.

One stage, because each needs the other: a want needs somewhere to go and a way to get there, and a landscape needs a reason to cross it.

#### The land

- **One giant pipe** (built, `pipe.ts`), wide as a street, all the way to the horizon and over every river on the way. It lies level while the land goes up and down, so it is buried in one place and high up in the next. The top is a road, until it is broken: some gaps take a slab, some a beam, and some are too wide for either. What bridges a gap over a river lies beside it.
- **Ground in large patches** (built): mostly open and nearly flat, with hills, giant steps and a few mountains apart from each other. No mountain stands on the pipe.
- **Trails** (built, `trails.ts`): a faint worn line, firm, never steep, clear of trees and off the river banks. They go from river to river and up onto the pipe, where it crosses.
- **Places go where there is a reason** (built, `places.ts`): a pump with a tall stack where the pipe goes over a river, often with a machine that makes little ones. Something big on the highest ground, about one in 900 m. Small places mostly beside the pipe and on river banks, few in the open.
- **Other lines**, channels and cables, are not there yet. What runs in them is stage 9.
- **People go from place to place** along trails, and only work out the details up close. A want keeps where it is going, never the way there, so nothing goes wrong when a way is blocked.

In a trial over 340 to 390 m, everyone who followed the trail arrived, 4 walkers and 6 vehicles. Aimed straight at the same places, all 4 walkers did, and 3 of 4 vehicles.

#### The wants

About two in three strangers are after something 150 to 600 m away. The rest only want small things: food, warmth, a good spot.

| Want | Done when |
|---|---|
| **own** a certain vehicle, beam or slab | it is at their home |
| **hoard** one kind of thing | five are at their home |
| **reach** a landmark | they are standing at it |
| **find** a certain person | they are within 3 m |
| **get even** with someone | they have knocked them down |

- **Kept as steps from the start**, worked out backwards from the end, and worked out again when one fails. To get a van home: fuel, then a rope, then help.
- **One to four go together**, or as many as the load needs.
- **Some are met on the way**, already hauling. Until you have met them they are made part of the way between two real places, so a big world costs nothing.
- **How it shows:** they stop, turn to it, stare, hop twice, look at you and look back. Go the right way and they run ahead and wait. Go the wrong way and they lag.
- **Help them** and they trust you fully, and do things they fear when sent. Each day without getting closer costs trust, until they leave. Within 60 m of it they go anyway.
- **Strength** changes here as well, so that food and fire are worth wanting. See [Strength](#strength).

#### Hands

- **Little ones belong to a place, people belong to the journey.** A machine makes little ones, several at once, and they join whoever is there straight away. They are weak and the cold gets them soon, so most are left behind, and further on there is another machine. People are few and met on the way.
- **A machine wants fuel.** Bringing it some brings out more hands, up to as many as it has in it. What it needs lies over awkward ground.
- **You say what and where, they work out how.** Send them to a slab, then point at where it goes.
- **Carrying together:** there is a least number, and more hands go faster. Never slow enough to annoy.
- A gap matters only when it is in the way of bringing something heavy home. Mending a bridge is not a goal of its own.

#### In this order

What it is all for: a landscape with reasons in it, and people in it who want things. Each slice is played in the lab before the next, and none is polished past that.

1. One trip in the lab (built): **reach** a landmark on foot, over a river with a broken bridge.
2. Hands: a machine, carrying together, and laying something over a gap. One step on the way to 5, not a stage of its own.
3. Land with a reason (built): large forms, one giant pipe with breaks in it, trails that follow from those, far fewer towers.
4. Trips in the open world: wants that last through nights, being put away and saving, and can be read from outside.
5. Bring it home: **own**, by carrying, dragging, towing, driving or getting help, in no fixed order. Some are met on the way, already hauling.
6. **Find**, **hoard** and **get even**, then strength.

*Done when* in twenty minutes you can tell what three strangers are after, and change course for at least one, and you can say why a place stands where it does.

### 6. Sound (built)

Left over: the takes were picked by measuring them, so someone still has to listen, and set how loud each is (`SETS` in `sound.ts`). Vehicles have no engine, and calls, roars and alarms are silent, for they would be voices. You hear the steps of others, but nobody looks up at them.

- **Recordings only.** Nothing generated, no music, no voices. Your own buttons click softly when they do something (`BUTTONS` in `sound.ts`), and only you hear that. Creatures are heard by their weight, feet and collisions.
- **A set for each material:** wood, metal, stone, earth, cloth, water. Loops for fire and wind. Four to six takes of each hit, never the same one twice in a row.
- **The simulation plays them.** Harder is louder, heavier is deeper, and heavier than a crate is louder too. Sound carries as far as `w.noise()` does: if you hear it clearly, so does a guard.
- **CC0 only**, with a list of where each file came from: [SOURCES.md](src/sounds/SOURCES.md).

*Done when* you can tell a crate from a slab landing with your eyes shut.

### 7. Toys

> Being built with [JOURNEY.md](JOURNEY.md), together with climbing a rope and putting wheels on.

A thing only gets in if it was left over from the buildings or machines, strangers can use it too, and it touches at least three rules.

| Thing | What it does | What comes of it |
|---|---|---|
| **drum** | rolls, floats, holds liquid | a raft, a fuel store, something to send downhill |
| **tarpaulin** | catches air, burns, soaks | slows a fall, smothers a fire, drifts on a river |
| **lifter**, off a dead van | holds up about 300 kg | a slab can be moved, a wreck floats, whatever is on it tips |
| **lamp** | light without heat | calms those who fear the dark, draws strangers, gives you away |
| **siren** | loud until switched off | lures brutes, empties a camp, scares your own crew |
| **winch** | a rope that shortens | hauls a van out alone, drags a guard, snaps the rope |

Only the tarpaulin (drag in the air) and the winch need new physics.

*Done when* each has been used in a way that is not in the table 

 - In the default world, not in a scene of their own.

### 8. Weather

The world is very cold, and warmth is what everyone gathers round. Snow is ordinary. Rain comes where it is milder.

- **Snow** lies, and gets deeper. It slows whoever wades through it, hides small things, and holds tracks that anyone can follow. Heat melts it, and then everything is wet.
- **Rain** wets everything under it, puts out fires, fills whatever holds water, raises rivers and makes the ground slippery.
- **Both make cold colder and seeing harder.** A roof keeps them off, for you as for a fire. So everyone wants the same roof.
- **Shelter** comes with it: under a roof the night takes less out of you, so where you camp matters.
- **You see it coming** across the land, in time to do something about it.
- It comes from the seed and the hour alone, so it costs nothing where nobody is.

*Done when* you changed your plans because of the sky, and met someone under a roof who had done the same.

### 9. Places that still run

Structures are big enough to go into, with floors, shafts and gaps, and the thing on the horizon can be seen from every high place. Climb and boost come with them.

What makes one worth going to is **something still running in it**. Nobody knows what it was for. It does one thing, for ever, to anything that gets in its way. It is never a lock with a key: people find a use for it.

| It | What it always does | What comes of it |
|---|---|---|
| **hot pipe** | is hot | a camp with no light to give you away, dry clothes, a slow meal, melted snow, a bath |
| **lift** | goes up and down, and stalls under too much weight | a way up for a van, a brute arriving where you are, jammed with a beam it stays |
| **pump** | takes water from one place to another | a drained hall, a flooded one, a river too low to float on, a wreck laid bare |
| **crane** | picks up the heaviest loose thing in reach, and stacks it | a heap to climb, a van out of a ditch, your van on the heap, with you in it |

Where they stand is there since [stage 5](#5-land-and-wants): the lines, and where they broke. This stage makes them run. The first states that drift come here too, with one actor to try them on: rust, and the robot that cleans it off.

In this order, the easiest first. The pipe needs only heat, which is there. The lift needs floors that move, the pump needs water that can change its level, and the crane is a rope and an arm.

*Done when* you keep leaving your route because of something you saw, each has been used in a way that is not in the table, and a cleaner set down by a rusty pipe has it clean without anything else being told.

### 10. Villages

> The start of it is in [JOURNEY.md](JOURNEY.md): settlements, what camps make and lack, and people carrying goods between them.

People who stay. Ten to twenty of them, where something still runs that keeps them warm. That is why there is a village there and not somewhere else.

- **A village is a crew without a leader.** The same list of jobs as in stage 3, filled by what the place needs: wood, water, food, the fire. You see them at it before you meet them.
- **Robots have theirs too.** The same kind of crew, round a job that has drifted: what they do, what they are missing, and what they use instead.
- **It keeps itself.** Food grows where it is warm and wet, so heat and water feed people. Take either away and they feel it.
- **They take you as they find you.** Warm yourself at their fire and nobody minds. Help, and they like you. Take their food and they remember. No money, no shop, nobody handing out tasks.
- **People come and go.** Someone with a project sets out from here, and may ask you along. Someone from your crew may stay. A stranger you helped may turn out to live here.
- **When it goes wrong, it goes wrong for real.** The pipe goes cold, the pump floods the hall, a brute moves in. Then they do what they can, or pack up and walk, and you may meet all of them on the way.
- **Each is its own**, by who lives there and what runs there. Nobody writes them.

*Done when* you come back to a village and it has changed without you, and you can see why.

### 11. Lives

- **Projects** of many steps, over days.
- **Leaders** are not a kind of person. Their project needs more hands than they have, so getting people is one of its steps. They light fires, win people over and travel with a crew. They may ask you.
- Knocked out, killed, and carrying on as someone else.
- Those left behind keep going by the hour: camp, wander, join others, get caught, come after you.
- Meeting them again, with their memory of you.

*Done when* you run into someone you abandoned and can see that they remember, and you meet a crew that is not yours, on its way somewhere.

### 12. Creatures and comforts

To be worked out after playing the stages before it.

- **Creatures by what they want**, so that it is something you are using. Each is a line in the table of [actors](#how-the-world-is-made). To start from: something small that drinks fuel, a slow herd that is warm to sleep beside, a machine that tidies loose things onto a heap somewhere.
- **Small comforts:** a hot bath, a cooked meal, a high place with a view, somewhere dry and soft to lie. People want them as they want food. Whoever shared one is less cross, and likes who they shared it with. No bar for it.

*Done when* you went out of your way for something that was only nice.

### 13. Challenges

To be worked out after playing the stages before it. A generated challenge is:

- **a prize:** a vehicle, someone in trouble, or something big and useful, visible from outside. What people want supplies many of them
- **one to three obstacles:** too high, too heavy, too narrow, across water, guarded, or a door that has to be held
- **loose stuff nearby**, not picked to be the answer

Some pieces are made by hand, and the generator combines them. Most should come about by themselves, where lines, ground and actors overlap: a warm pipe with a brute on it, a crane that piles its scrap on the only easy road.

*Done when* the same challenge has been beaten three different ways, one of them a way we did not expect, and some are walked away from.

### Put off

They add variety, but no reason to do anything: regions that feel different, a test for spacing, and buttons and seesaws that feel weight.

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
| switch on, off | 7 | lamp, siren, winch, lifter |
| climb, boost | 9 | ledges, stacks, vehicles, each other |

Buttons for the player: E, R and G as in stage 3. Q puts down, and the left button throws or shoves.

## Tricks

When someone finds a way round a challenge, ask one thing: does it follow from the rules?

- **Yes:** keep it, however silly or strong. Never add a special case to stop it.
- **It is dull and always best:** give the other ways more to offer, or change a rule for everything.
- **It crashes, or things pass through each other by mistake:** that is a bug. Fix it.

## How we know it is working

- **Mix test:** every action on every kind of thing, in short random runs. Nothing breaks, and it prints pairs that do nothing. Those are gaps to fill or accept.
- **Story test:** run a few days without a player. Count chains where one rule set off another, and time spent idle. From stage 3, also how many camps have trouble, and why. In five runs of today's camp, people spent 63 to 97% of the day just wandering.
- **World test**, from stage 5, over many seeds. From high ground there are two or three things to see, one of them moving or with smoke. There is always a way round. Most of it is empty.
- **Ecology test**, from stage 9. Put each actor by itself beside each state, and let it run. It settles, and into the same as the seed says it should. Everything an actor needs is made by something, and everything that piles up is taken away by something.
- **Playing it:** after each stage, about twenty minutes. If there is nothing to tell a friend, fix that before the next stage.

## Not decided

- How far the thing on the horizon is, and what happens when you reach it.
- Which shapes the ground and the lines come in, beyond boxy and enormous.
- Which actors there are. The four monsters are placeholders, and the table above is only examples.
- Whether daylight should give back strength at all, in a world this cold, or only stop taking it.
- Later, for people who are not us: pausing, volume, choosing keys, finding a vehicle or a friend you left behind. The night cannot be skipped.
