// The words the code finder goes by. Each list can be added to without touching the code.

const list = (words: string) => new Set(words.trim().split(/\s+/));

/** The word "code" and the ways shops glue it to another word. */
export const CODE_WORDS = list(`
  code codes promocode promocodes vouchercode vouchercodes couponcode couponcodes discountcode discountcodes
  promo-code voucher-code coupon-code discount-code offer-code codeword code-word
`);

/** Things that are themselves a code: "voucher: SAVE20", "coupon SAVE20". */
export const SLIP_WORDS = list(`
  voucher vouchers coupon coupons promo promos e-voucher evoucher e-vouchers
`);

/** "discount code": whatever these are, they are for paying less. */
export const PROMO_KINDS = list(`
  promo promotion promotional discount voucher coupon offer gift card saving savings saver sale reward rewards loyalty
  checkout shopping bonus redemption birthday welcome student freebie delivery shipping money-off cashback presale
  pre-sale e-gift e-voucher evoucher subscriber insider off % thank-you exclusive vip members' reader readers' deal
`);

/** "security code", "postcode", "dress code": never for paying less. */
export const OTHER_KINDS = list(`
  security verification verify verifying authentication authenticator authorisation authorization auth confirmation
  access login log-in signin sign-in passcode password one-time onetime single-sign-on otp 2fa mfa two-factor
  2-factor two-step 2-step multi-factor pin sms recovery backup back-up reset activation activate registration
  pairing device meeting conference dial-in dialin webinar room door gate entry entrance building alarm lock keypad
  key-safe locker wifi wi-fi network parking postal post zip zip+4 area country dialling dialing calling phone sort
  swift bic bank iban tax vat paye ni currency product item style sku stock article part model catalogue catalog
  colour color size batch lot serial bar qr order booking reservation reference ref tracking parcel shipment
  collection pick-up pickup return returns refund customer account licence license policy claim case ticket course
  module school job vacancy error fault status response source html embed dress morse genetic penal highway cheat
  flight seat check-in checkin ean isbn upc mcc sic iso key keyless garage lift porter reader's-digest unit
  allergen recycling plant hex css python javascript legacy barcode referrer transaction invoice payment receipt
  driver delivery-pin proof identity id session support engineer reorder
`);

/** The same, in two words: "sign in code", "one time code". */
export const OTHER_KINDS_IN_TWO =
  /\b(?:sign|log|check|dial|pick|one|two|2|key|re)[ -](?:in|up|time|factor|step|safe|order)(?: (?:security|verification|use|access))?$/;

/** Said before a code: "use SAVE20", "quote AB12". */
export const USE_WORDS = list(`
  use using enter entering apply applying quote quoting type typing add adding with via mention mentioning input
  redeem redeeming say saying show showing try insert paste text present used entered pop put key punch plug drop
`);

/** Where a code is typed or shown. */
export const TILL_WORDS = list(`
  checkout check-out till tills basket bag cart counter desk register bar
`);

/** Words that follow "code" without being one, however they are written: "code below", "CODE REQUIRED". */
export const NEVER_A_CODE = list(`
  a about above abroad account across activate activated active added after again against ahead all already also always am
  an and any anyone anything app applied applies apply applying are area aren't around as ask at attached auto automatic
  automatically available away back banner bar basket be because become been before being below best between beyond both
  box but button buy by call can can't cannot cart change check checkout choose claim claimed click close code codes
  collect column come comes coming complete conditions confirm contact continue copied copy could customer customers
  customized date day days deal deals delivered did didn't direct directly discount discounts display displayed do does
  doesn't don't done down drop during each earlier early either else email emailed emails end ending ends enter entered
  entering entry error even ever every exactly except excluding exclusions exclusive exclusively expire expired expires
  expiring expiry facebook faq field fill final find first follow following for forget form found from full further
  generate generated generator get gets getting given gives go goes going good got grab had happy has hasn't have haven't
  he help her here here's hers hidden highlighted his home hours how however hurry i i'll i'm if immediately in include
  included includes including information input inside instagram instead instore in-store into invalid is isn't issued it
  it's its itself join just keep kids know last later latest learn left less let let's like limit limited link linked
  links listed live location log login long look looks made make manually many may me members men mens mentioned
  menswear menu message might minimum minutes missing mon monday month more most must my name necessary need needed needn't
  needs never new next no none noon not nothing now number numbers of off offer offers on once one online only onto open
  optional or order orders other others our ours out over overleaf own page paid paste pay payment per personal phone
  please plus popup pop-up present press printed prior privacy promo promotion provided purchase purchases qualifying
  quick quote quoted read ready receive received redeem redeemed redeeming redemption remains remember repeat reply
  required requires reveal revealed right running same sat saturday save saved saves say scan screen screenshot scroll
  search section see select send sent service shall share she shop shopping should show showing shown shows sign
  simply single site so some soon spend start started starts still stop store stores subject sun sunday supplied
  support t&c t&cs take tap terms text than thank thanks that that's the their them then there there's these they
  they're this those through throughout thu thursday till time times to today together tomorrow tonight too total
  toward transfer tue tuesday twice two type under unique unless unlock unlocked unsubscribe until unused up update
  upon us use used useful user using valid value verified very via view visible visit voucher waiting want was wasn't
  we we'll we're we've website wed wednesday week were what what's when whenever where whether which while who whole
  whose why will win with within without women womens womenswear won't word words work worked working works worth would
  wrong yes yet you you'd you'll you're you've your yours yourself coupon coupons vouchers reveal activate
  accepted accessories apps back bank beauty blog browse careers clearance collection contents delivery details
  dresses explore girls boys baby gifts home-ware kitchen living men's new-in outlet returns sale shoes
  skincare tops trousers trending twitter women's youtube pinterest tiktok linkedin
`);

/** Fine as a code when it stands out: "use code TREAT", but not "USE CODE EXTRA SAVINGS". */
export const ORDINARY = list(`
  big black bonus both credit cyber exclusive extra fall flash free friday gift great half hello hi little loyal lucky
  luxury mega money news newsletter now party price prices reward rewards saving savings special spring stock summer
  super sweet treat vip weekend welcome winter autumn autumn/winter hello yes year years
  uk usa eu nhs vat faq faqs pdf gmt bst est pst rrp ltd plc inc llc tv pc diy asap rsvp fyi nb ps aka id pin qr sms
  otp eta ceo hr it pr ai ios android gps usb led lcd aa aaa xl xxl xs sm md lg bogof bogo gdpr ico covid
`);

/** Ways to pay and things to pick at a checkout: "use KLARNA at checkout" is not a promo code. */
export const WAYS_TO_PAY = list(`
  paypal klarna clearpay afterpay visa mastercard amex maestro affirm laybuy zip sezzle applepay googlepay gpay
  contactless cash cards card credit debit finance prime express collect points
`);

/** Pieces that shops build codes from. A word with one of these in it looks like a promo code. */
export const PROMO_BITS = new RegExp(
  `
  save|saving|off|welcome|hello|hiya|free|ship|deliver|post|thank|thanx|thx|treat|gift|vip|bday|birthday|party|spring|summer|
  autumn|winter|fall|snow|frost|xmas|christmas|festive|jolly|merry|noel|santa|elf|easter|bunny|egg|black|cyber|bfcm|friday|
  monday|sunday|weekend|sale|deal|offer|spend|extra|bonus|first|new|come ?back|return|miss|love|valentine|heart|mum|mom|dad|
  payday|flash|family|friend|fam|mate|student|teacher|lucky|luck|secret|early|bird|loyal|reward|member|club|ten|twenty|fifteen|
  thirty|fifty|fiver|tenner|half|double|bogo|two4|2for|3for|taste|try|stay|trip|escape|fly|book|read|listen|pod|sorry|oops|
  again|happy|yay|wow|yes|now|go|get|take|grab|enjoy|sun|sunny|glow|cosy|cozy|spooky|scary|treat|trick|boo|hallow|harvest|
  roam|hike|run|ride|play|yum|pizza|coffee|brew|cake|sweet|bloom|petal|garden|home|warm|cool|chill|fresh|clean|glam|style|
  app|email|insider|sub|signup|join|start|upgrade|pro|promo|code|voucher|coupon|pay|cash|percent|pct|quid|\\d+off|flat
  `.replace(/\s+/g, ''),
);
