# Main world implementation plan

Build the complete journey in the default saved open world. Read AGENTS.md, DIRECTION.md, PLAN.md and WORLD.md. Integrate with the current generator in place. Preserve concurrent edits. No new scenes, handcrafted encounters, route-specific spawns, quest state or day gates.

## The loop

**See something, or meet somebody after something. Work out how with whoever and whatever is about. Haul it, and have it go wrong. Camp. See what came of it, and go on.**

This plan is about that loop: small things to do, your own and other people's, in a world that is good to be in. How the game ends is not decided, and nothing here decides it. The gate is only something to walk towards.

## Play contract

Set WORLD.gate to 1,800 m. Keep the infinite map, seeded bearing, 480 s day and existing clock rules. A direct walk to the gate takes about 11 minutes on level ground. Apply the same generation rules beyond the gate and in every direction.

The player sees smoke, meets people, recruits help, retrieves something awkward, uses it elsewhere, camps, packs and moves on. Each stop changes what the party can transport. Any stop can be skipped or revisited, alone or with others. Implement in this order.

**The trip is the puzzle.** A heavy thing, whoever is about, the ground in between and the time of day. Some trips are your own: a vehicle over there, a way across, the gate. Some are somebody else's, and you join in. A good mix of both.

- Make situations, not puzzles. A broken bridge is only a broken bridge, and a rope lies about for reasons of its own.
- What someone is after can be read at a glance. How to do it is never suggested.
- When it goes wrong, the trip goes on in another way. The load is where it fell, and still there tomorrow.
- Fun decides. Numbers below are where to start, and playing says where they end up. Accidents are welcome.
- Everything goes into the default world. No scene, room or region made for testing.

## 1. Generate useful things independently of people

In sites.ts, after spot measurement, derive immutable placement descriptors from site ID, seed, country and spots. Replace the vehicle/maker branch of residents.odd. Preserve basin contents, loose goods and keepers. Leave forms, ruins, trails and settlement scoring independent. Store tuning in rules.ts.

| Placement | Initial roll per site | Preference among physically valid spots |
|---|---|---|
| Vehicle | 75% large, 18% small | 1 + 2 × high + 2 × wet. Van/bike/hauler weights 5/3/2. Start at 10–40% fuel |
| Maker | 50% large, 16% small | 1 + 2 × covered + closed |
| Fuel tank | 50% large, 6% small, zero where fuel is absent | 1 + 2 × deep + 2 × wet |

Roll each row with independent hash salts. Sample by weight in stable spot order. Check actual footprint support, headroom and overlap with static geometry and prior placements. Preserve floor height and yaw through make.ts. Drop invalid placements. Never test route feasibility, pair a prize with tools, move residents or repair terrain.

Bucket descriptors by containing region. Materialize through regions.ts and World.sow only after intersecting sites finish. Keep round 31 slots 0–15 for wanderers. Use World.sow round 31 starting at slot 16 for placements sorted by site ID and row, capped at 112 single-entity slots. Guard both ranges against overflow. Keep indices independent of removals and live occupancy. Evict descriptors with sites. Never generate neighbors recursively.

## 2. Make needs and results visible

Use signals.ts for actual distant camp smoke and light. Hand off to live fires at region activation. Show the gate silhouette from high ground. Give fuel cans, tanks and maker intake the same visible material marking. Show vehicle fuel and maker capacity on focus. Suppress stale distant signals for moved or consumed objects.

In showing.ts and marks.ts expose the existing destination or missing resource when inspecting a person. On blocked travel, face the obstruction, then the destination before replanning. Show strain while dragging and lift when borne reaches one. Use existing gaze, poses and object models. No world markers or task text.

## 3. Camps that need things, and each other

Use wants.ts and planning.ts. A resident attending a low fire seeks dry kindling. An independent traveler driving a vehicle below 20% seeks fuel. Score these below immediate danger and above wandering. Search known objects only. Accept goods brought by anyone through normal perception. Stop seeking once supplied. A newly passable crossing must invalidate nearby blocked routes on the next planning cycle.

### A simple economy

No money, no prices, no shop and no hidden stock. **What a camp has is what lies within 6 m of its fire**, and anyone can see it, bring to it or steal from it.

- **Makes:** the one thing its country has plenty of, or else wood. Somebody goes out and comes back with a real one, until about six lie there.
- **Uses:** wood for the fire and food for everyone. Fuel if a maker or a vehicle stands near.
- **Lacks** whatever it uses and has fewer than two of. What its country has none of can only come from elsewhere.
- **Carriers:** a camp with four or more of something sends one or two people with it to a camp within 700 m that lacks it, on foot or in a vehicle if they have one. They come back with whatever lies most of there. You meet them on the way. They can be helped, given a lift, followed or robbed, and raiders do.
- **It shows.** Without wood the fire goes down and the smoke stops. After two days short of wood or food, one of them leaves each day and becomes a traveller. After two good days somebody moves in, up to as many as live there at most.
- **Settlements:** a new line in KEEPERS, 6 to 10 people round one fire in a covered spot near water, about one to a country that is not empty. The same rules as any camp, with more mouths. No new kind of mind.
- **Far away** it goes on in rough strokes in life.ts: goods and people move between records, a trip is one plan, and what you find when you come back follows from it. Nothing may cost more because the world is big.

### Someone else's load

Today nobody hauls anything of their own: `bring` in Want is only for robbers. Let it name a thing as well, by ID. Light goods are carried by carriers. What is too heavy for one is where you come in, and that is the main reason to join in with strangers.

- **Who:** about one inhabited camp in three, by its own hash salt. One of them starts beside the thing instead of at home. Nothing else is moved or made for it.
- **What:** something already generated 60 to 300 m from their home, too heavy for one, and of use there by rules that exist: a vehicle, a beam for the fire, a slab for a gap on their way to another camp, or a tank if a maker or vehicle is near. What they lack comes first. If there is no such thing, there is no such want. Never check that it can be brought home.
- **Alone** they take hold, strain, get it nowhere, let go, look at whoever is near, then towards home. Existing poses, gaze and hops. Then they rest, and try again.
- **Helping is taking hold.** Nothing to accept or refuse. Those with you join in as they do now. If you have hold of it you lead. If not they do, towards home. Any way that physically works counts: carried, towed, driven, floated, winched.
- **Done** when it rests within 5 m of their home, on that floor. Another of the same kind will do. They are pleased and trust whoever helped. What comes of the thing is up to the rules.
- **Given up** if it is destroyed, used up, or gone from where they last knew it to be.
- **Far away** nothing heavy is hauled. They stay about it, and it stays where it is.

Give fuel a remaining quantity in kg. Start cans at 12 and tanks at 110. Transfer into a vehicle at 12 kg per 40% capacity, clamped to available space. Preserve surplus. Add an intake at the rear center of each vehicle. E refuel only places fuel at the intake. In sim, transfer loose, ungripped, unlit fuel within 0.6 m of the intake, regardless of how it arrived. A maker consumes 2.4 kg per helper up to remaining capacity. Update mass, retain remainders and remove exhausted sources once. Resolve competing consumers by stable ID. Keep ignition and explosion rules. Add unattended contact cases to tests/mix.mjs.

## 4. Keep companions independent

Keep personal wants across join, orders and departure. Split arrival detection from movement scoring in wants.ts. Check arrival even while following. Explicit orders and safety take priority. While idle at camp, face the personal goal. At their destination, travelers finish active work, part and resume local behavior. Preserve trust.

### Finding the way

No map and no markers. Three things show it, and each is there for its own reason:

- **People go ahead.** When the party moves roughly towards somebody's own goal, or their home, they go a little ahead, wait where the way turns, and look back. When it moves away from it they lag. Orders, carrying and danger come first.
- **Locals know their country.** Whoever lives within 600 m knows which ways are shut there, by the same memory of ways everyone has. So following someone who lives here takes you round the broken deck, and being weak does not make them useless.
- **Feet wear paths.** Where people keep walking, the ground slowly shows it, in the look of the trails there are, and it fades when nobody comes. So a path leads to people, and carriers draw the way between two camps. Only the look changes, never the shape of the ground. Kept coarse, written down with the region, with a cap on how much.

Add a contextual “stay here” order through talk.ts → chains.ts → bonds.part for the selected group at a fire. While holding G, select the same live fire twice as the entire chain. Preview “stay here” before release. Preserve single-fire orders. Keep wood → fire delivery unchanged. Set home on the actual floor, release jobs and keep personal goals for departure after the normal sojourn. R can recruit trusted people again. Preserve existing distance and blackout separation.

## 5. Camp, pack and travel

Use the existing fire cluster as camp. Require shared floor access and a live heat source within 9 m. In jobs.ts assign one tender, one nighttime lookout and one cook. Remaining idle followers deposit gathered supplies, then rest facing the fire or each other. Keep fuel outside ignition range. Leave personal possessions and packed cargo alone. Cook by placing food near heat and retrieving it once done > COOKED. Use existing heat, hunger and trust rules. Cancel habits on danger, explicit work, departure or extinction. No automatic night skip.

Extend chains.ts with vehicle → ground to unload cargo onto that floor. Preserve single-target boarding and goods → vehicle loading. Move one accessible item per worker through hands.ts. Reserve item IDs and destination slots per active job. Release on completion, cancellation, separation or invalidation. Stop at capacity. Never unload passengers as goods.

Keep heavy cargo in cooperative grips or on a rope. Support controlled lowering, releasing and towing through carrying.ts and links.ts. Show occupied seats, unseated followers and cargo on vehicle inspection. Give selected riders first boarding priority before automatic boarding. Walking followers continue on foot. Preserve physical mass, water lift limits, traction and fuel use. No teleporting stragglers.

## 6. Things with more than one use

[Stage 7](PLAN.md#7-toys) moves here, with its rule: left over from the buildings or machines, strangers can use it too, and it touches at least three rules. They lie about by the same rules as everything else, never next to where they would help. Few of each, so that you never have them all.

- **The six in that table:** drum, tarpaulin, lifter, lamp, siren, winch. Each is a line in `make.ts` and `matter.ts`, plus whatever rule it needs. Hold E to switch one on or off.
- **Climbing a rope.** Tie it to something up there, or to a tree, and let it hang over the edge. Anyone with empty hands can go up or down it, slowly. Loads are hauled up after. It holds as much as ropes hold, it can burn or be untied under you, and a knock takes you off. The first up goes round, or is thrown up with the rope. A rope hanging there is a way for everybody: followers and strangers use it, and it is still there when you come back.
- **Wheels go on by hand.** Some vehicles lie there with a wheel missing, and wheels lie about or sit on other wrecks. A loose wheel held to an empty hub goes on, by a rule in sim that does not care who brought it, and it can be pulled off again. The hub has to be clear of the ground, so somebody lifts that corner, or a lifter, a winch or a beam does. With one missing, it drives as well as physics lets it. The same for the lifters of those that float, if it stays simple.
- **No durability.** Nothing wears out, no parts break off from use or a crash, and no meter says how whole a vehicle is.
- **They matter to camps too.** Anyone can want one, carry one off or put one to use.

### What lasts

What you leave is there for everybody. A slab over a gap or a rope down a cliff is a way, so camps that were cut off from each other start sending carriers over it, their paths wear in, and both do better for it. Nothing announces that. You see the smoke.

## 7. Persist

Serialize fuel, maker production, worn paths, wheels on and off, what is switched on, hanging ropes, camp numbers and what carriers are up to, personal goals, bonds, home floors and all mutable cargo and attachment state in records.ts. Restore links by ID after endpoints load. Rebuild transient reservations from valid jobs. Preserve distant travel through life.ts. Bump save.VERSION once against the merged baseline. Keep per-step work local through w.near, w.with and existing region budgets.

## Acceptance

Extend survey.mjs to report opportunities within 150 m either side of the spawn-to-gate line without influencing generation. Across seeds 1–24, aim for about 18 with people within 350 m of spawn, a vehicle, a maker and fuel along the corridor. It is a guide, not a gate: starting out into nothing is fine. Count people within 350 m radially from spawn and the other three within the corridor. Tune global distributions only. Keep unreachable prizes and empty stretches.

Play three default-map seeds for about 30 minutes each, heading for the gate but free to be drawn off. Demonstrate solo travel, recruiting and parting, group extraction, fuel delivery, towing, cooking, repacking, and vehicle abandonment across those runs. Record seed, elapsed time, detours and failures. Add each new unattended interaction to tests/mix.mjs. Verify save/reload and region eviction preserve people, cargo and partial fuel without duplication.

**The economy:** in the survey, over 12 days: how many camps, what each makes and lacks, trips made, goods that arrived, camps that grew, shrank or died out, and how many people are out on the road. Neither everyone thriving nor everyone starving. Goods come from somewhere and go somewhere, and never pile up without end.

**Playing it,** in the default world: help with somebody's load from start to finish, and walk away from another. Join two camps with a crossing and see carriers use it. Follow a local home. Use each of the six things in a way its table does not say. Climb a rope and haul something up after. Put a wheel on. Take one haul in one seed three times, alone with them, with a crew and with a vehicle, and tell how they differed.

**What was left behind:** a slab, a hanging rope, a dropped load and a worn path are as they were after the region is put away, and after saving and reloading.

Fix what looks broken, leaves people standing for no visible reason, or cannot be recovered from. Leave accidents in. If something here is not fun after an honest try, say so and why.

Follow AGENTS.md for focused checks. Compare journey, far and crowd scale runs against the pre-change baseline in isolation. Investigate regressions above 10%. Run npm run format, inspect the diff for unrelated edits, then npm test once. Deliver the implementation with play notes and measured results.

## Not in this plan

| Idea | Where it goes |
|---|---|
| An ending, or anything that marks reaching the gate | Not decided |
| Strength that weakens you before it runs out | Left as it is for now |
| Shelter: a roof that makes the night less cold | Later, in [stage 8](PLAN.md#8-weather) |
| Weather | [Stage 8](PLAN.md#8-weather) |
| Water levels that change, lifts, pumps, cranes | [Stage 9](PLAN.md#9-places-that-still-run) |
| Money, prices, shops | Not this game |
| Durability, crafting recipes, stocks you carry | Not this game |
| Maps | Not this game |
