import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'What One Inbox keeps' };

export default function Privacy() {
  return (
    <main className="page">
      <h1>What this site keeps, and who can see it</h1>

      <h2>What it keeps</h2>
      <ul>
        <li>Your Discord name and number, so it knows who you are.</li>
        <li>The address of each mailbox you connect, and a key from Microsoft that lets it read that mailbox. The keys are stored locked.</li>
        <li>
          If you get an address from this site: the emails sent to it, whole, with their attachments. They are stored locked.
          The newest 300 are kept, fewer when they are big, until the address closes after six months.
        </li>
        <li>
          For each email in your inbox: who sent it, the subject, the first few lines, when it came, whether you have read it,
          and any promo codes in it.
        </li>
      </ul>
      <p>It never sees your Microsoft or Discord password. The full text of an Outlook email and its attachments are fetched from Outlook when you open it, and are not kept.</p>

      <h2>What it does in your mailbox</h2>
      <p>
        It reads your inbox: when you open the site, when you press a button in Discord, and once a day by itself. It marks
        emails as read, archives them, moves them to Deleted Items and sends replies, but only when you press the button for it.
        Sorting something into Promos changes nothing in Outlook.
      </p>

      <h2>Who can see it</h2>
      <ul>
        <li>Other members can’t see your mail or your codes. If you share a code on Discord, everybody in that channel sees that one code, and that you shared it.</li>
        <li>In Discord, “Grab promo codes”, “Past promos” and “My inbox” show their answers only to you. Those answers do pass through Discord: your codes, and who your newest emails are from and what they are about. Never what an email says.</li>
        <li>
          Whoever runs this site has the keys to it, and could get at what is stored here. Only connect your mail, or use an address from here, if you trust them.
        </li>
        <li>Nothing is sold, and there are no adverts and no tracking.</li>
      </ul>

      <h2>How to get out</h2>
      <p>
        On the Accounts page you can disconnect one mailbox, or delete everything. Both happen at once. “Log out everywhere” also
        stops the daily reading until you come back. So does leaving the Discord server, within two days. If you don’t use the
        site or the buttons in Discord for 90 days, everything about you is deleted by itself, unless you have an open address
        from this site: then that happens once it has closed. A closed address is never given to anybody else, so the site keeps a
        list of them, with a scrambled number that doesn’t say who had them. You can also take the access away
        at Microsoft: log in at{' '}
        <a href="https://account.microsoft.com/">account.microsoft.com</a> and look under Privacy for the apps that can use your account.
      </p>

      <p>
        <a href="/">Back to One Inbox</a>
      </p>
    </main>
  );
}
