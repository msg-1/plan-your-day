import { expect, test } from 'vitest';
import { footprintArea, priceText, videoSource, type Offer } from './offers';

const at = { lng: 78.3731, lat: 17.4588 };
const offer = (over: Partial<Offer>): Offer => ({ id: 'o1', kind: 'rent', buildingId: 'b1', ...at, title: '2 BHK flat', price: 28000,
  details: '', photos: [], example: false, ...over } as Offer);

test('prices read the Indian way, with rent shown per month', () => {
  expect(priceText(offer({ price: 28000 }))).toBe('₹28,000 a month');
  expect(priceText(offer({ kind: 'sale', price: 9500000 }))).toBe('₹95 lakh');
  expect(priceText(offer({ kind: 'sale', price: 12500000 }))).toBe('₹1.25 crore');
  expect(priceText(offer({ kind: 'sale', price: 450000 }))).toBe('₹4,50,000');
});

test('video links become something that can play in the card, and anything else is refused', () => {
  expect(videoSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({ kind: 'embed', url: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ' });
  expect(videoSource('https://youtu.be/dQw4w9WgXcQ?t=4')).toEqual({ kind: 'embed', url: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ' });
  expect(videoSource('https://example.com/flat-tour.mp4')).toEqual({ kind: 'file', url: 'https://example.com/flat-tour.mp4' });
  expect(videoSource('/examples/tour.webm')).toEqual({ kind: 'file', url: '/examples/tour.webm' });
  expect(videoSource('javascript:alert(1)')).toBeNull();
  expect(videoSource('https://example.com/page')).toBeNull();
  expect(videoSource('')).toBeNull();
});

test('footprint area is measured in square metres from the outline, minus courtyards', () => {
  // 20 m east-west by 10 m north-south at this latitude
  const dLat = 10 / 111320, dLng = 20 / (111320 * Math.cos(17.4588 * Math.PI / 180));
  const box = [[78.37, 17.4588], [78.37 + dLng, 17.4588], [78.37 + dLng, 17.4588 + dLat], [78.37, 17.4588 + dLat], [78.37, 17.4588]];
  const hole = box.map(([x, y]) => [78.37 + (x - 78.37) / 2, 17.4588 + (y - 17.4588) / 2]);   // a quarter of the area
  expect(footprintArea({ type: 'Polygon', coordinates: [box] })).toBe(200);
  expect(footprintArea({ type: 'Polygon', coordinates: [box, hole] })).toBe(150);
  expect(footprintArea({ type: 'MultiPolygon', coordinates: [[box], [box]] })).toBe(400);
  expect(footprintArea({ type: 'Point', coordinates: [78.37, 17.45] })).toBeNull();
});
