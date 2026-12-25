import { LiveApp } from '../components/LiveApp.tsx';
import { SetupPage } from '../components/SetupPage.tsx';
import { Welcome } from '../components/Welcome.tsx';
import { readProblem } from '../lib/client/problems.ts';
import { currentUser, setupStatus } from '../lib/server/pages.ts';

type Search = Partial<Record<'problem' | 'added' | 'from', string | string[]>>;

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const setup = await setupStatus();
  if (!setup.ready) return <SetupPage status={setup} />;
  const { problem, added, from } = await searchParams;
  const why = readProblem(typeof problem === 'string' ? problem : null);
  if (!(await currentUser())) return <Welcome problem={why} />;
  return <LiveApp problem={why} added={typeof added === 'string' ? { id: added, fromDiscord: from === 'discord' } : null} />;
}
