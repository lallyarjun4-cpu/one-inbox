'use client';

export default function Failed({ reset }: { reset(): void }) {
  return (
    <main className="page">
      <h1>Something went wrong</h1>
      <p>Your mail is safe in Outlook. Try again, and if it keeps happening, tell whoever runs this site.</p>
      <button type="button" className="button" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
