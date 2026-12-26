// Tells words that shops glue together for a code (FREESHIP, TREATYOURSELF, HELLOYOU) from words
// that happen to be in capitals (WOMENSWEAR, WEEKEND, SOFAS).

const list = (words: string) => new Set(words.trim().split(/\s+/));

/** What codes are made of. A word counts as glued when it is two or more of these and nothing else. */
const PIECES = list(`
  a ace act add advent adventure again all always and any app apple autumn away baby back bag bake bank bar basket bath be bed bee beer
  best bestie big bike bird birthday bday bite bits black bling bliss bloom blue body bogo bonus book books boost boot boots
  bounce uk box boxing slow down seek find hunt peek brand bread break breakfast brew bright bring brunch bubbles bundle bunny burger buy buzz by cake
  call candy card care cart cash cat catch cashback chance cheeky cheer cheers cherry chill chips choc chocolate christmas city clean
  clear click club code coffee come comfy cook cookie cool cosy cozy crazy cream cut cute cyber dad daddy dance dash date
  day days deal deals delight deliver delivery denim dig dine dinner discount dish dive dog door double dough dream
  dreams dress drink drinks drop early easter easy eat eats egg eight elf eleven end energy enjoy epic escape eve
  evening everyone everything exclusive express extra eyes face fall fam family fan fancy fans fast fave feast feb feel
  fest festive few fiesta fifteen fifty film finally first fit five fiver fix fizz flash flavour flower flowers fly
  foodie food for forty forever four free freebie fresh friday friend friends fries from fruit full fun game games garden
  gentle get gift gifts gimme girl girls give glam glow go goal goals gold gone good goodbye goodies grab grand grateful
  great green grill grow guest gym hair half halloween happy harvest have heart heat hello help her here hey hi hide hike his
  hola holiday holidays home honey hooray hop hot hour hub hug hugs hundred hungry hurry ice in insider inside instant
  into invite it its jan jolly join joy jump june july just keep key kick kids kiss kit know land last late later launch
  laugh lazy leap learn less let lets light like listen little live load local long look lot lots love lover lovers
  lovely loyal loyalty luck lucky lunch luxe mad made magic mail make many march mate mates may me meal meals meet mega
  member members merry mid mini mine miss mix mom mommy mon monday money month moon more morning mother move much mum mummy
  music my mystery name nap need new next nice night nine ninety no noel not now nye of off offer office on one only
  oops open or order our out outdoor over paint party pass pay payday perfect perk perks pet pick picks picnic pie pink
  pizza plan plant plants play please plus podcast pop post power prep present pretty prime prize pro promo protein pumpkin
  puppy push quick rain read ready real red refer refill refresh relax rent rest review return returns reward rewards ride ring
  roast rock roll room run rush sale salad santa save saver savers savings say school score sea season second secret see
  self send september set seven seventy share she shine ship shipping shoe shoes shop shopper shopping show sign single sip
  site sit six sixty size skin sky sleep slice small smart smile smiles snack snacks snap snow snug so social sofa some
  soon sorry soul spa spark special spend spin splash spoil spooky sport spring squad star stars start stay steal step
  still stock stop store story straight stretch strong student students stuff style sub subs subscribe sugar suit summer sun
  sunday sunny sunshine super supper surprise sweet swim switch table take taking tan taste tasty tax tea teach teacher teachers team ten
  tenner tent term text thank thanks that the them then thirty this three thursday thx ticket tickets time tix to today together
  toast tonight too top topup toy trade train travel treat treats trial trick trip try tues tuesday turkey twelve twenty twice
  two under unlock up upgrade us use valentine van veg very vibes vip visit walk want warm wash watch water way we wear web
  wednesday week weekend welcome well wellness what while white wild win wine winner winter wish with wonder woof work world
  wow wrap wrapped xmas yay year years yes yoga you your yours yourself yum yummy zen zero zoom
`);

/** Everyday words that fall apart in the same way. */
const ONE_WORD = list(`
  payday weekend birthday giveaway newsletter checkout online instore offline sitewide storewide everything everyone
  everyday anytime today tonight midnight goodbye getaway getaways sunday monday friday someone somewhat anyone somehow outlet
  outdoor outdoors indoor indoors homeware homewares footwear menswear womenswear kidswear swimwear knitwear sportswear
  activewear nightwear outerwear underwear babywear skincare haircare bodycare handbag handbags backpack backpacks
  bestseller bestsellers bestselling takeaway takeaways lookbook makeup makeover workout workouts homepage website
  weekday weekdays weekends midweek overnight upcoming ongoing update updates upgrade upgrades login signup startup
  breakfast sunshine sunglasses suncream sunscreen snowboard skateboard keyboard dashboard handmade homemade readymade
  heatwave seaside seafood fastfood cookbook facebook notebook notebooks bookshop bookshelf workshop workshops backyard
  playtime bedtime lunchtime dinnertime springtime summertime wintertime teatime showtime lifetime fulltime halftime
  timeless wonderful beautiful colourful greatest softest latest forever whatever wherever whenever however moreover
  forest forget format former formal normal without within into onto upon also being begin again against season
  seasons shopping shipping shopper reading winning running learning cooking baking baker saving savings leather weather
  together another other mother father brother mothers fathers wedding weddings bedding bedroom bathroom homeland mailbox
  inbox outfit outfits playlist password postcard flashback football basketball netball raincoat waterproof showroom
  showrooms worldwide nationwide partner partners party thursday tuesday wednesday saturday yearbook toolbox setup popup
  topup pickup dropoff standout sellout blackout handpicked highstreet mainstream greenhouse firepit bonfire
  sweatshirt sweatpants tracksuit jumpsuit playsuit swimsuit headphones earphones smartphone smartwatch watches
  boxset boxsets giftset giftsets giftcard giftcards fulfil fulfilled person personal button cotton income outcome
  butter better letter winter hunter center dinner winners sinner forward toward towards hothouse carefree sugarfree
  duty-free glutenfree hassle-free backstage catwalk nonstop meantime storefront doorstep doorsteps welcome
  offers returns orders account accounts anniversary classic classics become because before below behind beside
  teapot teacup cupcake cupcakes cheesecake pancake pancakes milkshake hotdog hotdogs burgers doughnuts
  signin openings trainers trainer training container contains maintain mountain fountain certain captain curtain
  curtains obtain sustain standby fireworks network homework teamwork artwork framework patchwork housework
`);

/** Before a number these count or measure something: TOP10, SIZE12, AGE50, FROM20. */
const COUNTS = list(`
  top size age ages aged day step tip part level grade year page unit suite room route bus model mark gen gate zone week
  vol volume no nr lot floor under over from upto area channel formula class type series version web
  chapter season round act stage tier phase plot apt flat big est since drop episode heat lane team group order case
  policy ref line junction exit bay desk seat row block terminal platform kids u sale
`);

/** Said when somebody pays less or is thanked for buying: THANKS10 is a code even where nothing else says so. */
const SAVING_WORDS = list(`
  save saving savings saver welcome thanks thank thankyou treat treats treatyourself hello hey hi student students nhs
  vip vips extra get take free ship shipping freeship delivery new newbie first bday birthday loyal loyalty miss online app gimme grab
  missyou missed comeback gift gifts teacher teachers teach refer spend enjoy reward rewards bonus special lucky sorry oops
  offer deal deals discount promo code coupon voucher member members insider friend friends fam family blackfriday
  cyber sub subscriber signup join joined payday bye cart basket checkout review spring summer autumn winter
  xmas christmas easter valentine mum dad flash weekend friday
`);

/** What sales, days and shop pages are called: MEGASALE, BLACKFRIDAY, GIFTGUIDE. Codes too, but only when told so. */
const EVENT_ENDINGS =
  /(?:sales?|friday|monday|tuesday|wednesday|thursday|saturday|sunday|days?|nights?|weeks?|weekend|deals|offers|guide|ideas|arrivals|picks|edit|now|hours?|season|club|collection|drop|spring|summer|autumn|winter|sunshine|birthday|more|shop|store|post|phone|price|be)$/;

/** True for FREESHIP and TREATYOURSELF, false for WOMENSWEAR, SOFAS and anything with digits. */
export function isGlued(low: string): boolean {
  if (low.length < 5 || low.length > 24 || ONE_WORD.has(low) || PIECES.has(low) || !/^[a-z]+$/.test(low)) return false;
  return isMadeOfPieces(low);
}

export function isEventName(low: string): boolean {
  return EVENT_ENDINGS.test(low);
}

/** TOP10, SIZE20, AGE50: a number of something. */
export function isCount(low: string): boolean {
  const first = /^([a-z]+)[-_]?\d/.exec(low)?.[1];
  return !!first && COUNTS.has(first);
}

/** THANKS10, STUDENT15, SAVE20UK: the word says what it is for. */
export function isSavingWord(low: string): boolean {
  const words = low.match(/[a-z]+/g) ?? [];
  return !isCount(low) && /\d/.test(low) && !/(?:20)?(?:2[4-9]|3[1-4])$/.test(low) && words.some((word) => word.length > 1 && (SAVING_WORDS.has(word) || startsWithSaving(word)));
}

function startsWithSaving(word: string): boolean {
  return /^(?:save|welcome|thank|treat|extra|free|student|birthday|bday|gift|discount)/.test(word) && isGlued(word);
}

/** SAVE20, BDAY-7KQ2, XMAS_15, SAVE20UK: a word shops like, and a number with it. */
export function isWordAndNumber(low: string): boolean {
  const parts = low.match(/[a-z]+|\d+/g) ?? [];
  const words = parts.filter((part) => /[a-z]/.test(part));
  if (words.length === 0 || words.length === parts.length || low.length < 4 || isCount(low)) return false;
  if (words.some((word) => word.length > 2 && (PIECES.has(word) || ONE_WORD.has(word) || isGlued(word)))) return true;
  // GRANOLA20: any word at all with a round amount behind it
  return /^[a-z]{3,}[-_]?(?:5|10|15|20|25|30|33|35|40|45|50|55|60|65|70|75|80|90|100)(?:off|now|uk|us)?$/.test(low) || /\d+off/.test(low);
}

function isMadeOfPieces(low: string): boolean {
  // reach[i]: how few pieces make up the first i letters. Pieces of one letter are only good for "a".
  const reach = new Array<number>(low.length + 1).fill(Infinity);
  reach[0] = 0;
  for (let end = 1; end <= low.length; end++) {
    for (let start = Math.max(0, end - 10); start < end; start++) {
      const pieces = reach[start] ?? Infinity;
      if (pieces + 1 < (reach[end] ?? Infinity) && PIECES.has(low.slice(start, end))) reach[end] = pieces + 1;
    }
  }
  const pieces = reach[low.length] ?? Infinity;
  // "thankyou" is two, "treatyourself" is two. Many tiny pieces are chance: "to-be-or-it".
  return pieces >= 2 && pieces <= Math.max(2, Math.floor(low.length / 3));
}
