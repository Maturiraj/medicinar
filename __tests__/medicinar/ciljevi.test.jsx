// @vitest-environment happy-dom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import MedicinarDashboard from '@/app/medicinar/[studijId]/page.js?lang.jsx';

const m = vi.hoisted(() => ({ session: null, pristup: 'no-pro', targets: [], addTarget: vi.fn(), from: vi.fn(), router: { replace: vi.fn(), push: vi.fn() } }));
vi.mock('next/navigation', () => ({ useRouter: () => m.router, useParams: () => ({ studijId: 'mef_zg__medicina' }) }));
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({
  auth: { getSession: async () => ({ data: { session: m.session } }) },
  from: m.from,
}) }));
vi.mock('@/lib/prijemni/api', () => ({ getPrijemni: async () => ({ pristup: m.pristup, fakulteti: [{ studiji: [{ id: 'mef_zg__medicina', naziv: 'Medicina', fak_short: 'MEF', color: '#f00', predmeti: [] }] }] }) }));
vi.mock('@/lib/prijemni/medicinarMode', () => ({
  addTarget: m.addTarget, getUserTargets: async () => m.targets,
  getPredmetProgress: async () => [], getLeaderboardStats: async () => null, getLatestBriefing: async () => null,
}));
vi.mock('@/components/medicinar/PredmetProgressCard', () => ({ default: () => null }));
vi.mock('@/components/medicinar/WeaknessHeatmap', () => ({ default: () => null }));
vi.mock('@/components/medicinar/LeaderboardWidget', () => ({ default: () => null }));
vi.mock('@/components/medicinar/AIBriefingCard', () => ({ default: ({ isPro }) => <i>{`pro=${isPro}`}</i> }));
vi.mock('@/components/medicinar/PuttingRateCard', () => ({ default: () => null }));
vi.mock('@/components/medicinar/MedicinarTour', () => ({ default: () => null }));
vi.mock('@/components/medicinar/MedicinarSkeleton', () => ({ default: () => null }));
vi.mock('@/components/ui/SkeletonNav', () => ({ default: () => null }));

beforeEach(() => {
  m.session = { user: { id: 'u1', email: 'ucenik@example.com' } };
  m.targets = [];
  m.addTarget.mockReset(); m.from.mockClear(); m.router.replace.mockClear();
});
afterEach(cleanup);

it('otvaranje stranice ne mijenja ciljeve, klik ih mijenja', async () => {
  m.addTarget.mockResolvedValue(true);
  render(<MedicinarDashboard />);
  const gumb = await screen.findByRole('button', { name: 'Dodaj u svoje ciljeve' });
  expect(m.addTarget).not.toHaveBeenCalled();
  expect(m.from).not.toHaveBeenCalled();
  fireEvent.click(gumb);
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Dodaj u svoje ciljeve' })).toBeNull());
  expect(m.addTarget).toHaveBeenCalledExactlyOnceWith('mef_zg__medicina');
  expect(screen.getByText(/Tvoj cilj/)).toBeTruthy();
});

it('neuspjelo dodavanje kaže da nije spremljeno', async () => {
  m.addTarget.mockResolvedValue(false);
  render(<MedicinarDashboard />);
  fireEvent.click(await screen.findByRole('button', { name: 'Dodaj u svoje ciljeve' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Nije spremljeno');
  expect(screen.queryByText(/Tvoj cilj/)).toBeNull();
});

it('neprijavljenog učenika vodi na /prijava s povratkom, a nepostojeći simulator ne nudi', async () => {
  const view = render(<MedicinarDashboard />);
  await screen.findByText(/Simulator još pripremamo/);
  expect(view.container.innerHTML).not.toContain('/medicinar/simulator');
  cleanup();
  m.session = null;
  render(<MedicinarDashboard />);
  await waitFor(() => expect(m.router.replace).toHaveBeenCalledWith('/prijava?redirect=%2Fmedicinar%2Fmef_zg__medicina'));
});

it.each([['no-pro', false], ['standard', false], ['allowed', true]])('pristup %s s poslužitelja određuje Pro', async (pristup, pro) => {
  m.pristup = pristup;
  render(<MedicinarDashboard />);
  expect(await screen.findByText(`pro=${pro}`)).toBeTruthy();
});
