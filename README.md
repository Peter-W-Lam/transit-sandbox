# Transit Sandbox

A browser sandbox game about fixing a car-choked city by designing its public transit.

## Run it

```bash
npm install
npm run dev
```

## Structure

- `src/city/`: city data (blocks, road segments, bus routes, stops). Plain data, no drawing code.
- `src/simulation/`: pure functions from city data to traffic and commuter choices.
- `src/rendering/`: canvas drawing and player input.
- `src/main.ts`: entry point.
