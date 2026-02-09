# Turbo Trial 3D

A lightweight browser-based 3D car game with multiple levels and challenge goals.

## Features
- 3 handcrafted levels with unique layouts
- Time-limit challenge for each level
- Star collection objectives before finish unlocks
- Obstacles that slow/bounce the car on impact
- Drift mode (`Space`) for higher top speed and sharper turns

## Run locally
Because the game uses ES modules, serve the folder with a local web server:

```bash
python3 -m http.server 4173
```

Then open `http://localhost:4173`.

## Controls
- `W` / `ArrowUp`: Accelerate
- `S` / `ArrowDown`: Brake / reverse
- `A` / `ArrowLeft`: Steer left
- `D` / `ArrowRight`: Steer right
- `Space`: Drift mode
- `R`: Reset current level
