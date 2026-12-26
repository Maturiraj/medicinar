// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mjere, napredakZaModel, sazetakSimulatora, simulatoriZaModel, ukupnoPredmeta } from '@/components/medicinar/napredak';
import LeaderboardWidget from '@/components/medicinar/LeaderboardWidget.js?lang.jsx';
import MedicinarReadWidget from '@/components/medicinar/MedicinarReadWidget.js?lang.jsx';
import PredmetProgressCard from '@/components/medicinar/PredmetProgressCard.js?lang.jsx';
import PuttingRateCard from '@/components/medicinar/PuttingRateCard.js?lang.jsx';

const statistika = vi.hoisted(() => ({ vrijednost: null }));
vi.mock('@/lib/prijemni/medicinarMode', () => ({ getLeaderboardStats: async () => statistika.vrijednost }));
vi.mock('@/components/prijemni/skeletons/ComponentSkeletons', () => ({ LeaderboardSkeleton: () => null }));
afterEach(cleanup);

// Redak kakav baza stvori prije prvog pokušaja: točnost je 0, a pokušaja nema.
const prazno = { predmet: 'biologija', skripte_total_chapters: 0, skripte_viewed_chapters: 0, skripte_mastered_chapters: 0, vjezbe_total_attempts: 0, vjezbe_correct: 0, vjezbe_accuracy: 0, simulator_best_score: null };
const nula = { ...prazno, skripte_total_chapters: 10, vjezbe_total_attempts: 4, simulator_best_score: 0 };
const stvarno = { ...nula, skripte_viewed_chapters: 5, skripte_mastered_chapters: 2, vjezbe_correct: 3, vjezbe_accuracy: 75, simulator_best_score: 61.4 };
const samoVjezbe = { ...prazno, vjezbe_total_attempts: 4, vjezbe_correct: 3, vjezbe_accuracy: 75 };
const samoSimulator = { ...prazno, simulator_best_score: 61.4 };

describe('mjere', () => {
  it('razlikuju nedostatak, nulu i vrijednost', () => {
    const nista = { gradivo: null, usvojeno: null, vjezbe: null, simulator: null };
    for (const p of [undefined, null, {}, prazno]) expect(mjere(p)).toEqual(nista);
    expect(mjere(nula)).toEqual({ gradivo: 0, usvojeno: 0, vjezbe: 0, simulator: 0 });
    expect(mjere(stvarno)).toEqual({ gradivo: 50, usvojeno: 20, vjezbe: 75, simulator: 61 });
  });

  it('točnost čita sa starim i novim oblikom odgovora', () => {
    const vjezbe = (p) => mjere(p).vjezbe;
    // Stari: uz broj pokušaja, 0 bez pokušaja nije rezultat.
    expect(vjezbe({ vjezbe_total_attempts: 0, vjezbe_accuracy: 0 })).toBeNull();
    expect(vjezbe({ vjezbe_total_attempts: null, vjezbe_accuracy: 0 })).toBeNull();
    expect(vjezbe({ vjezbe_total_attempts: 4, vjezbe_accuracy: 0 })).toBe(0);
    // Novi: samo postotak, null kad pokušaja nema.
    expect(vjezbe({ vjezbe_accuracy: null })).toBeNull();
    expect(vjezbe({ vjezbe_accuracy: 0 })).toBe(0);
    expect(vjezbe({ vjezbe_accuracy: 74.6 })).toBe(75);
    render(<PredmetProgressCard predmet="Biologija" data={{ predmet: 'biologija', vjezbe_accuracy: 75 }} />);
    expect(screen.queryByText(/undefined|točno/)).toBeNull();
  });

  it('ukupno računa samo iz zabilježenog', () => {
    expect(ukupnoPredmeta(prazno)).toBeNull();
    expect(ukupnoPredmeta(nula)).toBe(0);
    expect(ukupnoPredmeta(stvarno)).toBe(51);
    expect(ukupnoPredmeta(samoVjezbe)).toBe(75);
  });

  it('simulator bez upisanog rezultata nije 0 %', () => {
    expect(sazetakSimulatora([{ score_pct: null }])).toEqual({ broj: 0, najbolji: null, zadnji: null });
    expect(sazetakSimulatora([{ score_pct: 0 }])).toEqual({ broj: 1, najbolji: 0, zadnji: 0 });
    expect(sazetakSimulatora([{ score_pct: null }, { score_pct: 40 }, { score_pct: 70 }])).toEqual({ broj: 2, najbolji: 70, zadnji: 40 });
  });
});

describe('ulaz za model', () => {
  it('izostavlja nezabilježeno, a stvarnu nulu navodi', () => {
    expect(napredakZaModel([prazno])).toBe('Nema zabilježenog napretka.');
    expect(napredakZaModel([prazno, samoVjezbe])).toBe('- biologija: vježbe 75%');
    expect(napredakZaModel([nula])).toBe('- biologija: gradivo 0%, usvojeno 0%, vježbe 0%, najbolji simulator 0%');
    expect(simulatoriZaModel([{ score_pct: null, created_at: '2026-12-01' }])).toBe('Nema zabilježenih simulatora.');
    expect(simulatoriZaModel([{ score_pct: 0, created_at: '2026-12-01' }])).toContain('- 0%');
  });

  it('ruta ne šalje sirove vrijednosti', () => {
    const ruta = readFileSync('app/api/medicinar/briefing/generate/route.js', 'utf8');
    expect(ruta).toContain('${napredakZaModel(progress)}');
    expect(ruta).toContain('${simulatoriZaModel(attempts)}');
    expect(ruta).not.toMatch(/vjezbe_accuracy|simulator_best_score/);
  });
});

describe('prikaz', () => {
  it('kartica predmeta', () => {
    const tekst = (data) => { cleanup(); return render(<PredmetProgressCard predmet="Biologija" data={data} />).container.textContent; };
    for (const p of [undefined, prazno]) {
      expect(tekst(p)).toContain('Još nema podataka');
      expect(tekst(p)).not.toMatch(/0%|0\/100/);
    }
    expect(tekst(nula)).toContain('0/100');
    expect(tekst(nula)).not.toContain('Još nema podataka');
    expect(tekst(stvarno)).toContain('51/100');
    expect(tekst(samoSimulator)).toMatch(/Samo simulator.*Najbolji simulator61%/);
    expect(tekst(samoSimulator)).not.toContain('Napredak još nije zabilježen');
  });

  it('spremnost bez podataka nema postotak', () => {
    const tekst = (p) => { cleanup(); return render(<PuttingRateCard studij={{ id: 'mef', fak_short: 'MEF' }} isPro progress={[p]} />).container.textContent; };
    expect(tekst(prazno)).not.toContain('%');
    expect(tekst(nula)).toContain('5%');
    expect(tekst(stvarno)).toMatch(/\d\d%/);
  });

  it('roditeljski pregled', () => {
    const tekst = (progress, sim_attempts) => {
      cleanup();
      const data = { child: { name: 'Učenik', plan: 'pro' }, targets: [{ putting_rate: null, studij: { naziv: 'Medicina', fak_short: 'MEF', predmeti: ['Biologija'] } }], progress, sim_attempts, days_inactive: null };
      const { container } = render(<MedicinarReadWidget data={data} linkId="1" />);
      container.querySelectorAll('style').forEach((s) => s.remove());
      return container.textContent;
    };
    expect(tekst([prazno], [{ score_pct: null }])).toContain('BiologijaJoš nema podataka');
    expect(tekst([prazno], [{ score_pct: null }])).not.toContain('%');
    expect(tekst([nula], [{ score_pct: 0 }])).toMatch(/Biologija0%.*Best: 0%/);
    expect(tekst([stvarno], [])).toContain('Biologija51%');
    expect(tekst([samoSimulator], [])).toContain('Biologijanajbolji simulator 61%');
    expect(tekst([{ ...samoSimulator, simulator_best_score: 0 }], [])).toContain('Biologijanajbolji simulator 0%');
  });

  it('rang postoji samo uz stvarni rezultat', async () => {
    const granice = { total_attempts: 9, unique_users: 5, p90_score: 90, p75_score: 75, median_score: 50, p25_score: 25 };
    const prikazi = async (vrijednost, p) => { cleanup(); statistika.vrijednost = vrijednost; const v = render(<LeaderboardWidget studij={{ id: 'mef', fak_short: 'MEF' }} userProgress={[p]} />); await screen.findByText(/Leaderboard/); return v.container.textContent; };
    expect(await prikazi(granice, prazno)).toContain('Tvoj rang: još nema podataka');
    expect(await prikazi(granice, prazno)).not.toMatch(/Top \d+%Tvoj/);
    expect(await prikazi(granice, nula)).toContain('Top 90%Tvoj best score: 0%');
    expect(await prikazi(granice, stvarno)).toContain('Top 50%Tvoj best score: 61%');
    expect(await prikazi({ ...granice, p90_score: null }, stvarno)).not.toContain('Top 10%');
    expect(await prikazi(null, stvarno)).toContain('Još nema podataka');
  });
});
