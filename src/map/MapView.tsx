import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import maplibregl, { type GeoJSONSource, type Map as GlMap } from 'maplibre-gl';
import { Protocol } from 'pmtiles';
import { ring, type LngLat } from '../lib/geo';
import { BUILDING_LAYERS, buildingTiles, buildStyle, IMAGERY_MAX_ZOOM, RING_M } from './style';
import { footprintArea } from '../lib/offers';
import { buildingsNear, type Place } from '../lib/results';

export type Building = LngLat & { id: string; name?: string; footprintM2?: number };

type Props = {
  target: LngLat; selected: Building[]; active: Building | null; card: ReactNode;
  offered: string[]; hinted: string | null; onNearby(list: Place[]): void;
  onGround(p: LngLat): void; onBuilding(b: Building): void; onActivate(id: string | null): void;
  onFail(): void;
};

const stateOf = (id: string) => ({ source: 'bld', sourceLayer: 'building', id });
const VIEW = { zoom: 17.6, pitch: 0 };   // straight down for the layout; how a building looks comes from street view in the card

export function MapView(props: Props) {
  const box = useRef<HTMLDivElement>(null);
  const cb = useRef(props); cb.current = props;          // handlers always see the latest props
  const [map, setMap] = useState<GlMap | null>(null);
  const parts = useRef<{ pin: maplibregl.Marker; popup: maplibregl.Popup; node: HTMLDivElement; drawn: Set<string> } | null>(null);

  useEffect(() => {
    let gone = false, m: GlMap | undefined;
    maplibregl.addProtocol('pmtiles', new Protocol().tile);
    buildingTiles().then(tiles => {
      if (gone) return;
      const start = cb.current.target;
      m = new maplibregl.Map({ container: box.current!, attributionControl: { compact: true }, center: start, maxPitch: 70, maxZoom: IMAGERY_MAX_ZOOM - 0.5, ...VIEW,   // never zoom past what the imagery can show sharply
        style: buildStyle(tiles, start) });
      m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
      const node = document.createElement('div');
      const popup = new maplibregl.Popup({ maxWidth: '340px', offset: 14, closeOnClick: false }).setDOMContent(node);
      popup.on('close', () => cb.current.onActivate(null));
      parts.current = { pin: new maplibregl.Marker({ color: '#ff5a36' }).setLngLat(start).addTo(m), popup, node, drawn: new Set() };

      const hit = (point: maplibregl.PointLike) => m!.queryRenderedFeatures(point, { layers: BUILDING_LAYERS })[0];
      m.on('click', e => {
        const f = hit(e.point), p = f?.properties;
        if (!f) return cb.current.onGround(e.lngLat);
        cb.current.onBuilding({ id: String(p.id), lng: e.lngLat.lng, lat: e.lngLat.lat, name: p['@name'] || undefined,
          footprintM2: footprintArea(f.geometry) ?? undefined });
      });
      let hover: string | null = null;
      m.on('mousemove', e => {
        const id = hit(e.point)?.properties.id ?? null;
        if (id === hover) return;
        if (hover) m!.setFeatureState(stateOf(hover), { hover: false });
        if (id) m!.setFeatureState(stateOf(id), { hover: true });
        hover = id;
        m!.getCanvas().style.cursor = id ? 'pointer' : '';
        // hovering a picked building opens its card, but never takes an open card away from what the person is looking at
        if (id && !cb.current.active && cb.current.selected.some(b => b.id === id)) cb.current.onActivate(id);
      });
      // Whenever the map settles, report the buildings around the pin, once per change.
      let told = '';
      m.on('idle', () => {
        const at = cb.current.target, list = buildingsNear(m!.querySourceFeatures('bld', { sourceLayer: 'building' }), at, RING_M);
        const key = `${at.lng},${at.lat},${list.length}`;
        if (key !== told) { told = key; cb.current.onNearby(list); }
      });
      m.once('load', () => { if (!gone) setMap(m!); });
    }).catch(e => { console.error(e); cb.current.onFail(); });
    return () => { gone = true; parts.current = null; m?.remove(); maplibregl.removeProtocol('pmtiles'); setMap(null); };
  }, []);

  const { target, selected, active, offered, hinted } = props;
  // Marks a building, unless the map has already been taken down (clean-up runs after the map is removed).
  const mark = (id: string, state: Record<string, boolean>) => { if (map && parts.current) map.setFeatureState(stateOf(id), state); };

  useEffect(() => {
    if (!map) return;
    parts.current!.pin.setLngLat(target);
    (map.getSource('ring') as GeoJSONSource).setData(ring(target, RING_M));
    map.flyTo({ center: target, zoom: VIEW.zoom });   // keeps whatever angle the person has turned to
  }, [map, target]);

  useEffect(() => {
    if (!map) return;
    const { drawn } = parts.current!, want = new Set(selected.map(b => b.id));
    for (const id of drawn) if (!want.has(id)) mark(id, { selected: false });
    for (const id of want) mark(id, { selected: true });
    parts.current!.drawn = want;
  }, [map, selected]);

  useEffect(() => {
    if (!map) return;
    for (const id of offered) mark(id, { offered: true });
    return () => { for (const id of offered) mark(id, { offered: false }); };
  }, [map, offered.join()]);

  useEffect(() => {
    if (!map || !hinted) return;
    mark(hinted, { hint: true });
    return () => { mark(hinted, { hint: false }); };
  }, [map, hinted]);

  useEffect(() => {
    if (!map) return;
    const { popup } = parts.current!;
    if (!active) return void popup.remove();
    popup.setLngLat(active);
    if (!map.getBounds().contains(active)) map.easeTo({ center: active });   // chosen from the list: bring it into view
    if (!popup.isOpen()) popup.addTo(map);   // addTo on an open popup closes it first, which would clear the active pick
  }, [map, active]);

  return <>
    <div ref={box} className="map" aria-label="3D map of the area" />
    {map && parts.current && createPortal(props.card, parts.current.node)}
  </>;
}
