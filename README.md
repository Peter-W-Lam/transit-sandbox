# Transit Sandbox

A browser sandbox game about fixing a car-choked city by designing its public transit.

## Run it

```bash
npm install
npm run dev
```

Drag or two-finger scroll to pan. Pinch, or scroll while holding Cmd or Ctrl, to zoom. Press Space to pause.

Run `npm test` for the tests and `npm run build` to type-check and build.

## Structure

- `src/city/`: city data (blocks, road segments, commuters, bus routes). Plain data, no drawing code.
- `src/simulation/`: pure functions from city data to traffic and commuter choices.
- `src/game/`: everything that changes during play. Changing a route here reruns the simulation.
- `src/rendering/`: the camera, the map, and the layers drawn on top of it.
- `src/tools/`: what clicking on the map does.
- `src/ui/`: panels and buttons.
- `src/main.ts`: connects all of these.
