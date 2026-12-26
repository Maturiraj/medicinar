// @vitest-environment happy-dom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import PuttingRateCard from '@/components/medicinar/PuttingRateCard.js?lang.jsx';

afterEach(cleanup);
const napredak = [{ skripte_total_chapters: 10, skripte_viewed_chapters: 10, skripte_mastered_chapters: 10, vjezbe_accuracy: 100, simulator_best_score: 0 }];

it.each([
  ['zaključana', { isPro: false, progress: [] }],
  ['bez napretka', { isPro: true, progress: [] }],
  ['s napretkom', { isPro: true, progress: napredak }],
])('kartica %s zove se Spremnost za prijemni', (_, props) => {
  render(<PuttingRateCard studij={{ id: 'mef', fak_short: 'MEF' }} {...props} />);
  expect(screen.getByText(/Spremnost za prijemni/)).toBeTruthy();
});

it('kaže da postotak nije vjerojatnost upisa, a izračun je isti', () => {
  const view = render(<PuttingRateCard studij={{ id: 'mef', fak_short: 'MEF' }} isPro progress={napredak} />);
  expect(screen.getByText('Ovo je mjera napretka, ne vjerojatnost upisa.')).toBeTruthy();
  expect(view.container.textContent).toContain('70%');
});
