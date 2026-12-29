# Prototype

Cross a valley on foot or in whatever you find, and get through the nights. Every camp has a sign on a pole and smoke over it, so look for those. Light a fire, win over whoever turns up, and send them to do things. Fire, water, weight and noise affect everything.

```
npm install
npm run dev
```

- http://localhost:5173 is the valley. Add `?seed=7` for a different one.
- http://localhost:5173/?scene=room is a small test room with the same rules.

Nights are cold, and only a fire gives all your strength back. Daylight stops at half. Out of the wind, so in a vehicle, under something or between two walls, it is half as cold. Sit still by a fire in peace and the night goes by faster. If you die, you wake at the last fire you sat by, without your company and what you carried.

## Controls

| | On foot | In a vehicle |
|---|---|---|
| WASD | move | drive |
| Space | jump | burst upwards, if it floats |
| Shift | run | |
| Right mouse / C | careful. Over water, dips the bucket you hold | |
| Left mouse | throw or shove. Works on anyone you can lift | |
| E | take, put down, let go, load, get in, take hold of what is too heavy, climb a rope that hangs, put a wheel on | get out |
| Hold E | use what you hold or face: light, eat, give, fill, throw water, tie and untie rope, switch on and off, pull a wheel off | |
| R | call the one you look straight at, or everyone near if you look at nobody | |
| Hold R | look about: what everyone near is after, the time of day, where your vehicle is, and the jobs you agreed to, over the places they are about if you can see those from here. Nothing over their head: they are free | the same |
| F | agree to what somebody asks, or not after all. Their flag on your back is only a reminder: it counts all the same without | |
| G | send as many as it needs where you look: the one you just called first, then the nearest. Hold: everyone | tell whoever drives where to go |
| T | show thoughts, in development only | the same |

Whoever hops at you wants something. In the bubble: crossed out is gone for good, an arrow down is here, an arrow to a sign is there, a spanner is mended. Each moon is a night out. After the = is what you get, and they stand next to it.

Those with you also do as you do: lift what you lift, gather what you gather, go careful or run. It stops when you walk off, turn to something else, or call them.

## More

- [PLAN.md](PLAN.md): what the game is becoming, and in what order
- [AGENTS.md](AGENTS.md): how to work on the code
