// Family and friends. Nobody here checks their spelling.

import { daysAgo, long, next, nth, plus, SAT, SUN } from './dates.ts';
import { quoted, typed, type Write } from './html.ts';
import { ALEX, CALLUM, KIT, MUM } from './people.ts';

/** The walk everybody is talking about: a Saturday, never today or tomorrow. */
const walk = (now: Date) => next(now, SAT, 2);
/** Not the day before yesterday's plan any more by the time somebody reads it. */
const yesterday = (now: Date, time: string) => new Date(now.getTime() - daysAgo(now, 1, time) * 60_000);

export const callum: Write = (_, now) => {
  const subject = `Re: Sat ${nth(walk(now))}`;
  return {
    from: CALLUM, subject,
    html: typed(`
ok 9 at yours. ive got the flask, you're on rolls. NOT egg

has kit still got my waterproof?? the good blue one. think its in your hall cupboard behind the bikes. if its been under that wet tent since the lakes i will actualy cry

C`) + quoted(ALEX, CALLUM.name, yesterday(now, '21:12'), subject, `
9 is good, I'll do the rolls. Up Harrow Pike the quarry way and in the pub by 2.

And for the record the cool box was a group decision. You held the lid.`),
  };
};

export const mum: Write = (_, now) => ({
  from: MUM, subject: `Sunday the ${nth(next(now, SUN, 2))}`,
  html: typed(`
Alex love

Are you coming for your dinner on Sunday the ${nth(next(now, SUN, 2))}. I am doing a chicken and there is far too much of it for two. One o'clock, and I mean one.

Your dad says bring his long ladder back if you are. He says its not urgent but he has said it four times since breakfast.

My printer is doing the thing again so bring your glasses.

Love Mum xx

PS how do you spell Ifeoma, I am doing her card`),
});

export const kit: Write = (_, now) => ({
  from: KIT, subject: '30% off shoes if you want it',
  html: typed(`
I caved and bought the boots. They've sent me a code to pass on, and you're the only person I know whose shoes are held together with upholstery tape.

Harker and Tew, 30% off anything full price. The code is HTK-30-PL9 and it runs out on ${long(plus(now, 12))}. Only works the once, so tell me if you don't want it and I'll give it to Callum, who will buy slippers.

Also I owe you for milk

K`),
});

