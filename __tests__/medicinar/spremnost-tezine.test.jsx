// @vitest-environment happy-dom
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import PuttingRateCard from '@/components/medicinar/PuttingRateCard.js?lang.jsx';

afterEach(cleanup);
const predmet = (simulator_best_score) => ({ skripte_total_chapters: 10, skripte_viewed_chapters: 8, skripte_mastered_chapters: 8, vjezbe_accuracy: 80, simulator_best_score });
const tekst = (progress) => render(<PuttingRateCard studij={{ id: 'mef' }} isPro progress={progress} />).container.textContent;

it('bez rezultata simulatora težine se raspoređuju na postojeće dijelove', () => {
  const t = tekst([predmet(null)]);
  expect(t).toContain('80%');
  expect(t).not.toContain('simulatora');
});

it('uz rezultat simulatora on nosi 30 %', () => {
  const t = tekst([predmet(20)]);
  expect(t).toContain('62%');
  expect(t).toContain('te rezultata simulatora');
});
