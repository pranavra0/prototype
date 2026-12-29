# Prototype

Travel a generated world on foot or in whatever you find. Light a fire, win over whoever turns up, and send them to do things. Fire, water, weight and noise affect everything.

```
npm install
npm run dev
```

- http://localhost:5173 is the open world. Add `?seed=7` for a different one.
- http://localhost:5173/?scene=room is a small test room with the same rules.
- http://localhost:5173/?scene=river starts you by a river with company and one of everything. Nothing there is kept, so reload to begin again.

## Controls

| | On foot | In a vehicle |
|---|---|---|
| WASD | move | drive |
| Space | jump | burst upwards, if it floats |
| Shift | run | |
| Right mouse / C | careful. Over water, dips the bucket you hold | |
| Left mouse | throw or shove. Works on anyone you can lift | |
| E | take, load, get in, take hold of what is too heavy, climb a rope that hangs, put a wheel on | get out |
| Hold E | use what you hold or face: light, eat, give, fill, throw water, tie and untie rope, switch on and off, pull a wheel off | |
| Q | put down, let go | |
| R | call the one you look straight at, or everyone near if you look at nobody | |
| Hold R | see what everyone near is after, the time of day and where your vehicle is. Nothing over their head: they are free | the same |
| G | send as many as it needs where you look: the one you just called first, then the nearest. Hold: everyone | tell whoever drives where to go |
| T | show thoughts, in development only | the same |

Those with you also do as you do: lift what you lift, gather what you gather, go careful or run. It stops when you walk off, turn to something else, or call them.

## More

- [DIRECTION.md](DIRECTION.md): what the game is
- [PLAN.md](PLAN.md): how we get there, in stages
- [AGENTS.md](AGENTS.md): how to work on the code
