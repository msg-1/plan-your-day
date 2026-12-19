import { useEffect, useRef, useState } from 'react';
import maplibregl, { type GeoJSONSource, type Map as GlMap } from 'maplibre-gl';
import { ring, type LngLat } from '../lib/geo';

export type Point = LngLat & { id: string; label: string; tone: 'gold' | 'coral' | 'teal' };
type Props = { from: LngLat; km: number; points: Point[]; chosen: string | null; onChoose(id: string): void };
const COLOUR = { gold: '#d98a00', coral: '#f0492c', teal: '#0f9d8a' };

/** A street map with the person's spot, the distance they will travel as a circle, and a dot for each place found. */
export function RangeMap({ from, km, points, chosen, onChoose }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const pick = useRef(onChoose); pick.current = onChoose;
  const [map, setMap] = useState<GlMap | null>(null);
  const me = useRef<maplibregl.Marker | null>(null);

  useEffect(() => {
    const m = new maplibregl.Map({ container: box.current!, style: 'https://tiles.openfreemap.org/styles/liberty', center: from, zoom: 11, attributionControl: { compact: true } });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    me.current = new maplibregl.Marker({ color: '#f0492c' }).setLngLat(from).addTo(m);
    m.once('load', () => {
      m.addSource('range', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({ id: 'range-fill', type: 'fill', source: 'range', paint: { 'fill-color': '#f0492c', 'fill-opacity': 0.06 } });
      m.addLayer({ id: 'range', type: 'line', source: 'range', paint: { 'line-color': '#f0492c', 'line-width': 2, 'line-dasharray': [2, 2] } });
      m.addSource('points', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({ id: 'points', type: 'circle', source: 'points', paint: {
        'circle-color': ['get', 'colour'], 'circle-radius': ['case', ['get', 'on'], 11, ['==', ['get', 'tone'], 'gold'], 8, 6],
        'circle-stroke-color': ['case', ['get', 'on'], '#17232f', '#ffffff'], 'circle-stroke-width': ['case', ['get', 'on'], 3, 1.5] } });
      m.on('click', 'points', e => { const id = e.features?.[0]?.properties?.id; if (id) pick.current(id); });
      m.on('mouseenter', 'points', () => { m.getCanvas().style.cursor = 'pointer'; });
      m.on('mouseleave', 'points', () => { m.getCanvas().style.cursor = ''; });
      setMap(m);
    });
    return () => { me.current = null; m.remove(); setMap(null); };
  }, []);

  useEffect(() => {
    if (!map) return;
    me.current?.setLngLat(from);
    const edge = ring(from, km * 1000).geometry.coordinates;
    (map.getSource('range') as GeoJSONSource).setData({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [edge] } });
    const xs = edge.map(p => p[0]), ys = edge.map(p => p[1]);
    map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 40, duration: 700 });
  }, [map, from.lng, from.lat, km]);

  useEffect(() => {
    if (!map) return;
    (map.getSource('points') as GeoJSONSource).setData({ type: 'FeatureCollection', features: points.map(p => ({ type: 'Feature' as const,
      properties: { id: p.id, label: p.label, tone: p.tone, colour: COLOUR[p.tone], on: p.id === chosen }, geometry: { type: 'Point' as const, coordinates: [p.lng, p.lat] } })) });
  }, [map, points, chosen]);

  return <div ref={box} className="map" aria-label="Map of places near you" />;
}
