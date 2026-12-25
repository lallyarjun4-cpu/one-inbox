import { LiveApp } from '../components/LiveApp.tsx';
import { SetupPage } from '../components/SetupPage.tsx';
import { Welcome } from '../components/Welcome.tsx';
import { readProblem } from '../lib/client/problems.ts';
import { currentUser, setupStatus } from '../lib/server/pages.ts';

export default async function Page({ searchParams }: { searchParams: Promise<{ problem?: string | string[] }> }) {
  const setup = await setupStatus();
  if (!setup.ready) return <SetupPage status={setup} />;
  const { problem } = await searchParams;
  const why = readProblem(typeof problem === 'string' ? problem : null);
  return (await currentUser()) ? <LiveApp problem={why} /> : <Welcome problem={why} />;
}
