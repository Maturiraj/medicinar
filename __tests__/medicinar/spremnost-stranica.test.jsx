// @vitest-environment happy-dom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import MedicinarDashboard from '@/app/medicinar/[studijId]/page.js?lang.jsx';

vi.mock('next/navigation', () => { const r = { replace: vi.fn(), push: vi.fn() }; return { useRouter: () => r, useParams: () => ({ studijId: 'mef' }) }; });
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({
  auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'ucenik@example.com' } } } }) },
  from: () => { const u = { select: () => u, eq: () => u, maybeSingle: async () => ({ data: { id: 'mef', naziv: 'Medicina', fak_short: 'MEF', color: '#f00', predmeti: [] } }) }; return u; },
}) }));
vi.mock('@/lib/supabase/pricing', () => ({ getUserPlan: async () => 'pro' }));
vi.mock('@/lib/prijemni/medicinarMode', () => ({ addTarget: vi.fn(), getUserTargets: async () => [{ studij_id: 'mef' }], getPredmetProgress: async () => [], getLeaderboardStats: async () => null, getLatestBriefing: async () => null }));
vi.mock('@/components/medicinar/PuttingRateCard', () => ({ default: () => <i>kartica spremnosti</i> }));
vi.mock('@/components/medicinar/PredmetProgressCard', () => ({ default: () => null }));
vi.mock('@/components/medicinar/WeaknessHeatmap', () => ({ default: () => null }));
vi.mock('@/components/medicinar/LeaderboardWidget', () => ({ default: () => null }));
vi.mock('@/components/medicinar/AIBriefingCard', () => ({ default: () => null }));
vi.mock('@/components/medicinar/SimulatorLauncher', () => ({ default: () => null }));
vi.mock('@/components/medicinar/MedicinarTour', () => ({ default: () => null }));
vi.mock('@/components/medicinar/MedicinarSkeleton', () => ({ default: () => null }));
vi.mock('@/components/ui/SkeletonNav', () => ({ default: () => null }));
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

it.each([[undefined, 0], ['false', 0], ['true', 1]])('uz zastavicu %s učenik vidi kartica: %i', async (vrijednost, broj) => {
  vi.stubEnv('NEXT_PUBLIC_MEDICINAR_SPREMNOST_ENABLED', vrijednost);
  render(<MedicinarDashboard />);
  await screen.findByRole('heading', { name: 'Medicina' });
  expect(screen.queryAllByText('kartica spremnosti')).toHaveLength(broj);
});
