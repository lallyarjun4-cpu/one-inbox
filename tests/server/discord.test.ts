import { afterEach, beforeEach, expect, test } from 'vitest';
import { db } from '../../lib/server/db.ts';
import { startWorld, type World } from './world.ts';

let world: World;

beforeEach(async () => {
  world = await startWorld();
});
afterEach(async () => {
  await world.close();
});

// Gives a logged-in person one promo code and one email, without the whole sync, so these tests only
// lean on the bot and on the finished offers and messages code.
async function seed(discordId: string): Promise<{ userId: string; accountId: string; offerId: string; messageId: string }> {
  const [user] = await db.query<{ id: string }>('select id from one_inbox.users where discord_id = $1', [discordId]);
  const userId = user!.id;
  const [account] = await db.query<{ id: string }>(
    `insert into one_inbox.accounts (user_id, ms_key, email, tokens) values ($1, $2, $3, 'x') returning id`,
    [userId, `k-${discordId}`, 'alex@outlook.example'],
  );
  const accountId = account!.id;
  const [message] = await db.query<{ id: string }>(
    `insert into one_inbox.messages
       (user_id, account_id, outlook_id, from_name, from_address, subject, preview, received_at, is_read,
        has_attachments, box, store, store_key, search, round)
     values ($1, $2, 'o1', 'Northway Outdoor', 'news@northway.example', '20% off everything',
       'Use NORTH20', now(), false, false, 'inbox', 'Northway Outdoor', 'northway.example', 'northway north20', 1)
     returning id`,
    [userId, accountId],
  );
  const messageId = message!.id;
  await db.query(
    `insert into one_inbox.offers
       (message_id, user_id, account_id, store, store_key, code, code_key, headline, expires_on, received_at)
     values ($1, $2, $3, 'Northway Outdoor', 'northway.example', 'NORTH20', 'NORTH20', '20% off everything',
       current_date + 3, now())`,
    [messageId, userId, accountId],
  );
  const offerId = Buffer.from('northway.example\nNORTH20').toString('base64url');
  return { userId, accountId, offerId, messageId };
}

test('a bad signature is turned away, a ping is answered', async () => {
  const wrong = world.discord.signed({ type: 1 }, { wrong: true });
  const bad = await world.browser().send('POST', '/api/discord', { headers: { origin: '', ...wrong.headers }, body: wrong.body });
  expect(bad.status).toBe(401);
  const pong = await world.press(world.discord.signed({ type: 1 }));
  expect(pong.type).toBe(1);
});

test('/setup posts the panel for an owner, and is refused for anybody else', async () => {
  await db.query('update one_inbox.site set server_id = null, channel_id = null');

  const outsider = world.discord.addPerson({ username: 'nin' });
  const refused = await world.press(world.discord.command(outsider, 'setup'));
  expect(refused.onlyForThem).toBe(true);
  expect(refused.data.content).toMatch(/only the person/i);
  expect(world.discord.posts).toHaveLength(0);

  const done = await world.press(world.discord.command(world.discord.owner, 'setup'));
  expect(done.data.content).toMatch(/all set/i);
  expect(world.discord.posts).toHaveLength(1);
  expect(world.discord.posts[0]!.message.content).toMatch(/One Inbox/);
  const [row] = await db.query<{ channel_id: string | null }>('select channel_id from one_inbox.site');
  expect(row!.channel_id).toBe(world.discord.channelId);
});

test('My codes shows the person their own code, and asks others to log in first', async () => {
  const sam = await world.member('sam');
  await seed(sam.person!.id);

  const mine = await world.press(world.discord.press(sam.person!, 'codes:0'));
  expect(mine.onlyForThem).toBe(true);
  expect(mine.data.content).toMatch(/NORTH20/);

  const stranger = world.discord.addPerson({ username: 'newbie' });
  const asked = await world.press(world.discord.press(stranger, 'codes:0'));
  expect(asked.data.content).toMatch(/log in/i);
  expect(JSON.stringify(asked.data.components)).toMatch(/One Inbox/);
});

test('My inbox shows the person their newest email', async () => {
  const sam = await world.member('sam');
  await seed(sam.person!.id);
  const inbox = await world.press(world.discord.press(sam.person!, 'inbox:0'));
  expect(inbox.onlyForThem).toBe(true);
  expect(inbox.data.content).toMatch(/Northway Outdoor/);
  expect(inbox.data.content).toMatch(/20% off everything/);
});

test('sharing a code posts it in the channel, once', async () => {
  const sam = await world.member('sam');
  const { offerId } = await seed(sam.person!.id);

  const shared = await sam.post<{ shared: boolean; code: string }>(`/api/offers/${offerId}/share`);
  expect(shared.status).toBe(200);
  expect(shared.body.shared).toBe(true);
  const posted = world.discord.posts.filter((p) => (p.message.content ?? "").includes("NORTH20"));
  expect(posted).toHaveLength(1);
  expect(posted[0]!.message.content).not.toMatch(/sam/); // the sharer's Discord id never goes out

  // A second share of the same code doesn't post it again.
  await sam.post(`/api/offers/${offerId}/share`);
  expect(world.discord.posts.filter((p) => (p.message.content ?? "").includes("NORTH20"))).toHaveLength(1);
});
