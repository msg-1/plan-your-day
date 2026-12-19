import { expect, test } from 'vitest';
import { findMe } from './whereami';

const device = (answer: { lng: number; lat: number } | { code: number }) => ({ getCurrentPosition(ok: (p: { coords: { longitude: number; latitude: number } }) => void, no: (e: { code: number }) => void) {
  'code' in answer ? no(answer) : ok({ coords: { longitude: answer.lng, latitude: answer.lat } }); } });
const hyderabad = async () => ({ lng: 78.4564, lat: 17.3841, city: 'Hyderabad' });
const nothing = async () => { throw new Error('offline'); };

test('the device’s own position is used when it gives one', async () => {
  expect(await findMe(device({ lng: 78.3489, lat: 17.4401 }), nothing)).toEqual({ lng: 78.3489, lat: 17.4401, label: 'your location', exact: true, note: '' });
});

test('when the device cannot say, the rough area is used and the reason is told', async () => {
  const blocked = await findMe(device({ code: 1 }), hyderabad);
  expect(blocked).toMatchObject({ lng: 78.4564, lat: 17.3841, label: 'Hyderabad, roughly', exact: false });
  expect(blocked.note).toBe('Location is blocked for this site. Allow it from the icon at the left of the address bar. Using your rough area, Hyderabad, for now.');
  expect((await findMe(device({ code: 2 }), hyderabad)).note).toMatch(/^This computer could not work out where it is\. On a Mac.*Location Services.*Using your rough area, Hyderabad, for now\.$/);
  expect((await findMe(device({ code: 3 }), hyderabad)).note).toMatch(/^Finding your location took too long\./);
  expect((await findMe(undefined, hyderabad)).note).toMatch(/^This browser cannot share a location\./);
});

test('when neither the device nor the rough area works, it says why and what to do', async () => {
  await expect(findMe(device({ code: 2 }), nothing)).rejects.toThrow(/Location Services.*Search for a place instead\.$/);
});
