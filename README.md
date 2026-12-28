# Prototype

Travel a generated world on foot or in whatever you find. Light a fire, win over whoever turns up, and send them to do things. Fire, water, weight and noise affect everything.

```
npm install
npm run dev
```

- http://localhost:5173 is the open world. Add `?seed=7` for a different one.
- http://localhost:5173/?scene=room is a small test room with the same rules.

## Controls

| | On foot | In a vehicle |
|---|---|---|
| WASD | move | drive |
| Space | jump | burst upwards |
| Shift | run | |
| Right mouse / C | careful | |
| Left mouse | throw or shove. Works on anyone you can lift | |
| E | take, load, get in, take hold of what is too heavy | get out |
| F | use what you hold or face, tie and untie rope | |
| Q | put down, let go | |
| R | call the one you look at. Hold: everyone near | |
| G | send one where you look. Hold: more | tell whoever drives where to go |
| T | show thoughts | show thoughts |

## More

- [DIRECTION.md](DIRECTION.md): what the game is
- [PLAN.md](PLAN.md): how we get there, in stages
- [AGENTS.md](AGENTS.md): how to work on the code
