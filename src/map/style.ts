import type { StyleSpecification } from 'maplibre-gl';
import { PMTiles } from 'pmtiles';
import { ring, type LngLat } from '../lib/geo';

const FALLBACK_RELEASE = '2026-12-16.0';   // Overture release known to have building tiles
export const IMAGERY_MAX_ZOOM = 19;
export const RING_M = 500;
export const BUILDING_LAYERS = ['b-fill'];

const tilesUrl = (rel: string) => `https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/${rel}/buildings.pmtiles`;

/** Newest Overture release, falling back when its tiles are not uploaded yet. */
export async function buildingTiles() {
  try {
    const rel = (await (await fetch('https://stac.overturemaps.org/catalog.json')).json()).latest;
    await new PMTiles(tilesUrl(rel)).getHeader();
    return tilesUrl(rel);
  } catch { return tilesUrl(FALLBACK_RELEASE); }
}

export function buildStyle(tiles: string, start: LngLat): StyleSpecification {
  const flag = (k: string) => ['boolean', ['feature-state', k], false];
  const name = ['coalesce', ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']];
  const text = { 'text-color': '#fff', 'text-halo-color': 'rgba(16,32,43,.9)', 'text-halo-width': 1.5 };
  const marked = ['any', flag('selected'), flag('hover'), flag('hint'), flag('offered')];
  const colour = ['case', flag('selected'), '#ff5a36', ['any', flag('hover'), flag('hint')], '#ffd08a', flag('offered'), '#2bb3a3', '#ffffff'];
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      // shortcut: Esri imagery is fine for a prototype; a commercial launch needs an imagery licence.
      // maxzoom 19 is the sharpest level Esri serves around Hyderabad (level 20 answers "no data").
      sat: { type: 'raster', tileSize: 256, maxzoom: IMAGERY_MAX_ZOOM, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'] },
      osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      bld: { type: 'vector', url: 'pmtiles://' + tiles, promoteId: { building: 'id' }, attribution: 'Building outlines © Overture Maps Foundation' },
      ring: { type: 'geojson', data: ring(start, RING_M) },
    },
    layers: [
      { id: 'sat', type: 'raster', source: 'sat' },
      { id: 'ring', type: 'line', source: 'ring', paint: { 'line-color': '#fff', 'line-width': 2, 'line-dasharray': [2, 2] } },
      // The real buildings are the ones in the photograph. Outlines are invisible click targets that light up when
      // pointed at, picked or holding an offer; nothing is drawn over a building otherwise.
      { id: 'b-fill', type: 'fill', source: 'bld', 'source-layer': 'building', minzoom: 14,
        paint: { 'fill-color': colour, 'fill-opacity': ['case', marked, 0.32, 0] } },
      { id: 'b-line', type: 'line', source: 'bld', 'source-layer': 'building', minzoom: 14,
        paint: { 'line-color': colour, 'line-width': 2.5, 'line-opacity': ['case', marked, 1, 0] } },
      { id: 'roads', type: 'symbol', source: 'osm', 'source-layer': 'transportation_name', minzoom: 14, paint: text,
        layout: { 'symbol-placement': 'line', 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 12 } },
      { id: 'pois', type: 'symbol', source: 'osm', 'source-layer': 'poi', minzoom: 15, filter: ['<=', ['get', 'rank'], 25], paint: text,
        layout: { 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 11 } },
      { id: 'places', type: 'symbol', source: 'osm', 'source-layer': 'place', paint: text,
        layout: { 'text-field': name, 'text-font': ['Noto Sans Bold'], 'text-size': 14 } },
    ],
  } as unknown as StyleSpecification;   // expressions are built as plain arrays; MapLibre validates them at load
}
