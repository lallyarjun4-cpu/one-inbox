import { afterEach, beforeEach, expect, test } from 'vitest';
import type { Shown } from '../fake-discord/index.ts';
import { db } from '../../lib/server/db.ts';
import { ago, buttons, day, laterOn, promo, startBotWorld, text, words, type BotWorld } from './bot-world.ts';

let it: BotWorld;
beforeEach(async () => {
  it = await startBotWorld();
});
afterEach(() => it.world.close());

test('Grab gives every new code with what it is, and only to who pressed', async () => {
  const before = it.everybodySees();
  const grabbed = await it.press('Grab promo codes');
  await it.world.settled();
  expect(grabbed.onlyFor).toBe(it.person);
  expect(text(grabbed)).toContain('2 new promo codes');
  expect(text(grabbed)).toMatch(/Northway Outdoor: 20% off everything/i);
  expect(text(grabbed)).toContain(`NORTH-20 last day ${words(day(4))}, sent [`);
  expect(text(grabbed)).toMatch(/Copper Kettle: 15% off your next order/i);
  expect(text(grabbed)).toContain('BREW15');
  expect(it.everybodySees()).toBe(before); // the it.panel is still the it.panel
  expect(it.everybodySees()).not.toMatch(/NORTH|BREW|Priya|Northway/);
});

test('a second Grab has nothing new and says so, and the seen ones are under Past promos', async () => {
  await it.press('Grab promo codes');
  await it.world.settled();
  const again = await it.press('Grab promo codes');
  await it.world.settled();
  expect(text(again)).toContain('No new promo codes.');
  expect(text(again)).not.toMatch(/NORTH-20|BREW15/);

  const past = await it.press('Past promos');
  expect(past.onlyFor).toBe(it.person);
  expect(text(past)).toMatch(/Northway Outdoor: 20% off everything/i);
  expect(text(past)).toContain(`NORTH-20 sent [${ago(5).toISOString().slice(0, 16)}], works until ${words(day(4))}`);
  expect(text(past)).toContain(`BREW15 sent [${ago(30).toISOString().slice(0, 16)}]`);
  // From the "nothing new" message too, and then that message changes instead of a new one coming.
  const count = it.world.discord.channel.length;
  const changed = await it.press('Past promos', again);
  expect(changed).toBe(again);
  expect(text(changed)).toContain('BREW15');
  expect(it.world.discord.channel).toHaveLength(count);
});

test('the next Grab gives only what came in since', async () => {
  await it.press('Grab promo codes');
  await it.world.settled();
  it.world.microsoft.deliver('sam@outlook.example', promo('Fern & Fig', 'GREEN10', '10% off house plants', ago(0)));
  it.world.microsoft.deliver('sam@outlook.example', promo('Copper Kettle', 'BREW15', '15% off your next order', ago(0)));
  await laterOn();
  const next = await it.press('Grab promo codes');
  await it.world.settled();
  expect(text(next)).toContain('1 new promo code');
  expect(text(next)).toMatch(/Fern & Fig: 10% off house plants/i);
  expect(text(next)).toContain('GREEN10');
  expect(text(next)).not.toMatch(/NORTH-20|BREW15/); // the same code in a newer email is not a new code
});

test('codes on a page nobody looked at stay new', async () => {
  for (let i = 1; i <= 9; i++) it.world.microsoft.deliver('sam@outlook.example', promo(`Shop number ${i}`, `SAVEBIG${i}`, `${i + 20}% off everything`, ago(40 + i)));
  const first = await it.press('Grab promo codes');
  await it.world.settled();
  expect(text(first)).toContain('11 new promo codes, page 1 of 2');
  expect(buttons(first)).toEqual(['Previous', 'Next']);
  const codes = (shown: Shown) => text(shown).match(/^\S+(?= (?:last day|sent))/gm)!;
  const one = codes(first);
  expect(one).toHaveLength(7);

  // They stop here. The other four are still new the next time.
  const rest = await it.press('Grab promo codes');
  await it.world.settled();
  expect(codes(rest)).toHaveLength(4);
  expect(codes(rest).filter((code) => one.includes(code))).toEqual([]);

  // Back in the first message the pages are still what they were.
  await it.press('Next', first);
  await it.world.settled();
  expect(codes(first).sort()).toEqual(codes(rest).sort());
  await it.press('Previous', first);
  expect(codes(first)).toEqual(one);
  expect(text(await it.press('Grab promo codes'))).toContain('No new promo codes.');
});

test('a code that had already run out goes straight to Past promos, and is new again when the shop sends it again', async () => {
  it.world.microsoft.deliver('sam@outlook.example', promo('Harbour Shoes', 'STEP30', '30% off boots', ago(24 * 20), `Ends ${words(day(-15))}.`));
  const grabbed = await it.press('Grab promo codes');
  await it.world.settled();
  expect(text(grabbed)).not.toContain('STEP30');
  expect(text(await it.press('Past promos'))).toMatch(new RegExp(`STEP30 sent \\[.{16}\\], ran out ${words(day(-15))}`));

  // As if they had been shown it while it still worked.
  await db.query(`insert into one_inbox.codes_seen select user_id, $1, $2, now() - interval '18 days' from one_inbox.codes_seen limit 1`, [
    await offerId('STEP30'),
    day(-15).toISOString().slice(0, 10),
  ]);
  it.world.microsoft.deliver('sam@outlook.example', promo('Harbour Shoes', 'STEP30', '30% off boots', ago(0), `Ends ${words(day(6))}.`));
  await laterOn();
  const again = await it.press('Grab promo codes');
  expect(text(again)).toContain('1 new promo code');
  expect(text(again)).toContain('STEP30');
});

async function offerId(code: string): Promise<string> {
  const today = new Date().toISOString().slice(0, 10);
  const { body } = await it.sam.get(`/api/offers?show=past&today=${today}`);
  return body.items.find((offer: { code: string }) => offer.code === code).id;
}

test('somebody else gets only theirs', async () => {
  const robin = await it.world.member('robin');
  await robin.addMailbox('robin@outlook.example');
  await it.press('Grab promo codes');
  const theirs = await it.press('Grab promo codes', it.panel, robin.person!);
  await it.world.settled();
  expect(theirs.onlyFor).toBe(robin.person);
  expect(text(theirs)).toContain('READ5');
  expect(text(theirs)).not.toMatch(/NORTH-20|Northway/);
  expect(text(await it.press('Past promos', it.panel, robin.person!))).not.toMatch(/NORTH-20|Northway/);
  expect(text(await it.press('My inbox', it.panel, robin.person!))).not.toMatch(/Priya|Dinner/);
});
