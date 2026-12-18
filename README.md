# Plan Your Day

A web app for planning a day. Pick the kinds of thing you want to do, find places for them around where
you are, and each one takes a time slot in your day. The day is kept possible: plans cannot overlap, and
there is always time to travel from one place to the next.

This is a proof of concept. Places are real; what a business would supply (vacancies, films and show
times, offers, menus, events, rooms, prices, pictures) is example data, labelled as such on screen.
Payments are examples and no money moves.

## Categories

Property, Movies, Shopping, Food, Events, Activities, Stays. You can also add plans of your own, and ask
a key-word helper to suggest a whole day.

## Run

```
npm install
npm run dev        # open the printed localhost address
npm test           # unit and component tests
npm run build      # type-check and production build
```

`node scripts/shops-snapshot.mjs` rebuilds the place files in `public/data/` for Hyderabad.

## Stack

React, TypeScript, Vite, MapLibre GL JS, PMTiles, Vitest with Testing Library. No backend.

## Data and credits

| What | Source |
|---|---|
| Places (shops, food, venues, activities, stays) and building outlines | © Overture Maps Foundation |
| Satellite imagery | Esri World Imagery (needs a licence before commercial use) |
| Street map, labels, fonts | OpenFreeMap, © OpenMapTiles, data from OpenStreetMap |
| Place search | Nominatim (OpenStreetMap) |
| Cinemas | OpenStreetMap via Overpass, with Photon as a fallback |
| Street view | Google Street View, embedded |
