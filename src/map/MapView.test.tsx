// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';

// A stand-in for MapLibre that keeps the one behaviour under test: Popup.addTo on an open popup
// removes it first, and remove() fires 'close' (maplibre-gl 5.x, src/ui/popup.ts).
const made = vi.hoisted(() => ({ maps: [] as any[], popups: [] as any[] }));
vi.mock('maplibre-gl', () => {
  class Events {
    handlers: Record<string, ((e?: unknown) => void)[]> = {};
    on(t: string, f: (e?: unknown) => void) { (this.handlers[t] ??= []).push(f); return this; }
    once(t: string, f: (e?: unknown) => void) { return this.on(t, f); }
    fire(t: string, e?: unknown) { for (const f of this.handlers[t] ?? []) f(e); }
  }
  class Map extends Events {
    constructor() { super(); made.maps.push(this); }
    addControl() { return this; }
    getSource() { return { setData() {} }; }
    getCanvas() { return { style: {}, addEventListener() {} }; }
    gone = false;
    flyTo() {} remove() { this.gone = true; }
    setFeatureState() { if (this.gone) throw new Error('map was removed'); }
    under: unknown[] = [];
    queryRenderedFeatures() { return this.under; }
    querySourceFeatures() { return []; }
    getBounds() { return { contains: () => true }; }
    easeTo() {}
  }
  class Popup extends Events {
    map: unknown = null; at: unknown = null;
    constructor() { super(); made.popups.push(this); }
    setDOMContent() { return this; }
    setLngLat(p: unknown) { this.at = p; return this; }
    isOpen() { return !!this.map; }
    addTo(m: unknown) { if (this.map) this.remove(); this.map = m; return this; }
    remove() { if (this.map) { this.map = null; this.fire('close'); } return this; }
  }
  class Marker { setLngLat() { return this; } addTo() { return this; } }
  class NavigationControl {}
  return { default: { Map, Popup, Marker, NavigationControl, addProtocol() {}, removeProtocol() {} } };
});
vi.mock('pmtiles', () => ({ Protocol: class { tile() {} } }));
vi.mock('./style', () => ({ buildingTiles: async () => 'tiles', buildStyle: () => ({}), BUILDING_LAYERS: [], IMAGERY_MAX_ZOOM: 19, RING_M: 500 }));

import { MapView, type Building } from './MapView';

const a: Building = { id: 'a', lng: 78.37, lat: 17.45 }, b: Building = { id: 'b', lng: 78.38, lat: 17.46 };
afterEach(() => { cleanup(); made.maps.length = made.popups.length = 0; });

async function mount(active: Building | null, onActivate = vi.fn()) {
  const props = { target: a, selected: [a, b], card: null, offered: [], hinted: null, onNearby() {}, onGround() {}, onBuilding() {}, onActivate, onFail() {} };
  const view = render(<MapView {...props} active={active} />);
  await act(async () => {});                       // building tiles resolve, map is created
  await act(async () => made.maps[0].fire('load'));
  return { view, map: made.maps[0], popup: made.popups[0], onActivate, show: (x: Building | null) => view.rerender(<MapView {...props} active={x} />) };
}

test('switching the card from one picked building to another keeps it open on the new building', async () => {
  const { popup, onActivate, show } = await mount(a);
  expect(popup.isOpen()).toBe(true);
  show(b);
  expect(popup.isOpen()).toBe(true);
  expect(popup.at).toEqual(b);
  expect(onActivate).not.toHaveBeenCalledWith(null);
});

test('clearing the active building closes the card, and closing the card clears the active building', async () => {
  const { popup, onActivate, show } = await mount(a);
  popup.remove();                                  // the user presses the close button
  expect(onActivate).toHaveBeenCalledWith(null);
  show(b);
  show(null);
  expect(popup.isOpen()).toBe(false);
});

test('hovering a picked building opens its card only when no card is open', async () => {
  const open = await mount(a);
  open.map.under = [{ properties: { id: 'b' } }];
  open.map.fire('mousemove', { point: [10, 10] });
  expect(open.onActivate).not.toHaveBeenCalled();
  cleanup(); made.maps.length = made.popups.length = 0;
  const closed = await mount(null);
  closed.map.under = [{ properties: { id: 'b' } }];
  closed.map.fire('mousemove', { point: [10, 10] });
  expect(closed.onActivate).toHaveBeenCalledWith('b');
});

test('leaving the map screen while buildings are marked does not break the page', async () => {
  const { view } = await mount(a);
  view.rerender(<MapView target={a} selected={[a]} active={a} card={null} offered={['a', 'b']} hinted="b" onNearby={() => {}} onGround={() => {}} onBuilding={() => {}} onActivate={() => {}} onFail={() => {}} />);
  expect(() => view.unmount()).not.toThrow();
});
