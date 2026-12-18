// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BuildingCard } from './BuildingCard';
import type { Offer } from '../lib/offers';

const building = { id: 'b1', lng: 78.3731, lat: 17.4588, footprintM2: 200 };
const flat: Offer = { id: 'o1', kind: 'rent', buildingId: 'b1', lng: 78.3731, lat: 17.4588, title: '2 BHK flat', price: 28000, floor: 3,
  bedrooms: 2, deposit: 56000, areaSqFt: 1100, details: 'East facing, lift, covered parking.', photos: ['a.jpg', 'b.jpg', 'c.jpg'],
  video: 'https://youtu.be/dQw4w9WgXcQ', contact: 'Owner: 90000 00000', example: false };
const upstairs: Offer = { ...flat, id: 'o2', title: '3 BHK flat', price: 41000, floor: 4, bedrooms: 3, photos: ['d.jpg'], video: undefined };
const card = (over: object = {}) => <BuildingCard building={building} title="Building 1" category="rent" offers={[flat]} plan={[]} onPlan={() => null} onRemove={() => {}} {...over} />;
afterEach(cleanup);

test('a vacancy shows its rent, facts, contact, pictures to step through, and a video that plays on request', () => {
  render(card());
  expect(screen.getByText('2 BHK flat')).toBeTruthy();
  expect(screen.getByText('₹28,000 a month')).toBeTruthy();
  expect(screen.getByText('Floor 3')).toBeTruthy();
  expect(screen.getByText('2 bedrooms')).toBeTruthy();
  expect(screen.getByText('1,100 sq ft')).toBeTruthy();
  expect(screen.getByText('Deposit ₹56,000')).toBeTruthy();
  expect(screen.getByText('Owner: 90000 00000')).toBeTruthy();
  expect(screen.getByText('Picture 1 of 3')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Next picture' }));
  expect(screen.getByText('Picture 2 of 3')).toBeTruthy();
  expect(document.querySelector('iframe.film')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Watch the video' }));
  expect(document.querySelector('iframe.film')!.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  expect(screen.queryByText(/Example/)).toBeNull();
});

test('a building with several vacancies lists them, and choosing one shows its details', () => {
  render(card({ offers: [flat, upstairs] }));
  expect(screen.getByText('2 vacancies in this building')).toBeTruthy();
  const first = screen.getByRole('button', { name: /Vacancy 1.*Floor 3.*₹28,000/ }), second = screen.getByRole('button', { name: /Vacancy 2.*Floor 4.*₹41,000/ });
  const details = () => document.querySelector('.offer')!.textContent;
  expect(first.getAttribute('aria-pressed')).toBe('true');
  expect(details()).toContain('₹28,000 a month');
  fireEvent.click(second);
  expect(second.getAttribute('aria-pressed')).toBe('true');
  expect(details()).toContain('₹41,000 a month');
  expect(details()).toContain('3 bedrooms');
  expect(details()).not.toContain('₹28,000 a month');
});

test('for sale shows the price, the plot in square yards, and the example label when it is made up', () => {
  const plot: Offer = { id: 's1', kind: 'sale', buildingId: 'b1', lng: 78.3731, lat: 17.4588, title: 'Independent house', price: 12500000,
    plotSqYd: 200, areaSqFt: 1800, details: 'East facing.', photos: ['a.jpg'], example: true };
  render(card({ category: 'sale', offers: [plot] }));
  expect(screen.getByText('Example, not a real offer')).toBeTruthy();
  expect(screen.getByText('₹1.25 crore')).toBeTruthy();
  expect(screen.getByText('200 sq yd plot')).toBeTruthy();
});

test('this is a viewer: nothing can be posted or taken down, and an empty building says so', () => {
  const onRemove = vi.fn();
  render(card({ offers: [], onRemove }));
  expect(screen.getByText('Nothing to rent in this building right now.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /post|take this offer down|example/i })).toBeNull();
  expect(screen.queryByText(/nearby/i)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Remove from my picks' }));
  expect(onRemove).toHaveBeenCalledOnce();
});

test('the card opens with Google Street View at the building, and it can be made bigger and smaller', () => {
  render(card());
  const view = () => screen.getByTitle('Street view of this place');
  expect(view().getAttribute('src')).toBe('https://maps.google.com/maps?q=&layer=c&cbll=17.4588,78.3731&cbp=11,0,0,0,0&output=svembed');
  expect(view().parentElement!.classList.contains('big')).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Make street view bigger' }));
  expect(view().parentElement!.classList.contains('big')).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Make street view smaller' }));
  expect(view().parentElement!.classList.contains('big')).toBe(false);
});
