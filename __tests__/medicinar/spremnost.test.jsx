// @vitest-environment happy-dom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import MedicinarReadWidget from '@/components/medicinar/MedicinarReadWidget.js?lang.jsx';
import PuttingRateCard from '@/components/medicinar/PuttingRateCard.js?lang.jsx';

afterEach(() => { cleanup(); vi.unstubAllEnvs(); });
const napredak = [{ skripte_total_chapters: 10, skripte_viewed_chapters: 10, skripte_mastered_chapters: 10, vjezbe_accuracy: 100, simulator_best_score: 0 }];

it.each([
  ['zaključana', { isPro: false, progress: [] }],
  ['bez napretka', { isPro: true, progress: [] }],
  ['s napretkom', { isPro: true, progress: napredak }],
])('kartica %s zove se Spremnost za prijemni', (_, props) => {
  render(<PuttingRateCard studij={{ id: 'mef', fak_short: 'MEF' }} {...props} />);
  expect(screen.getAllByText(/Spremnost za prijemni/).length).toBeGreaterThan(0);
});

it('kaže da postotak nije vjerojatnost upisa, a izračun je isti', () => {
  const view = render(<PuttingRateCard studij={{ id: 'mef', fak_short: 'MEF' }} isPro progress={napredak} />);
  expect(screen.getByText('Ovo je mjera napretka, ne vjerojatnost upisa.')).toBeTruthy();
  expect(view.container.textContent).toContain('70%');
});

it.each([[null, null], [0, '0%'], [62, '62%']])('uz uključenu zastavicu i postotak %s roditelj vidi %s', (putting_rate, prikaz) => {
  vi.stubEnv('NEXT_PUBLIC_MEDICINAR_SPREMNOST_ENABLED', 'true');
  const data = { child: { name: 'Učenik', plan: 'pro' }, targets: [{ putting_rate, studij: { naziv: 'Medicina', fak_short: 'MEF', predmeti: [] } }], progress: [], sim_attempts: [], days_inactive: null };
  const view = render(<MedicinarReadWidget data={data} linkId="1" />);
  if (prikaz) expect(view.container.textContent).toContain(`Spremnost za prijemni${prikaz}`);
  else expect(view.container.textContent).not.toMatch(/Spremnost|Još nema podataka/);
  expect(view.container.textContent).not.toContain('Šansa upisa');
});

it.each([undefined, '', 'false', '1', 'TRUE'])('roditelj je ne vidi uz zastavicu %s', (vrijednost) => {
  vi.stubEnv('NEXT_PUBLIC_MEDICINAR_SPREMNOST_ENABLED', vrijednost);
  const data = { child: { name: 'Učenik', plan: 'pro' }, targets: [{ putting_rate: 62, studij: { naziv: 'Medicina', fak_short: 'MEF', predmeti: [] } }], progress: [], sim_attempts: [], days_inactive: null };
  const view = render(<MedicinarReadWidget data={data} linkId="1" />);
  expect(view.container.textContent).toContain('Medicina');
  expect(view.container.textContent).not.toMatch(/Spremnost|62%|Šansa/);
});
