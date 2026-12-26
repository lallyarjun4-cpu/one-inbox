// The words the code finder goes by. Each list can be added to without touching the code.

const list = (words: string) => new Set(words.trim().split(/\s+/));

/** The word "code" and the ways shops glue it to another word. */
export const CODE_WORDS = list(`
  code codes promocode promocodes vouchercode vouchercodes couponcode couponcodes discountcode discountcodes
  promo-code voucher-code coupon-code discount-code offer-code codeword code-word ecode e-code
  gutscheincode rabattcode aktionscode kortingscode rabattkod rabatkode codice código codigo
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
  driver delivery-pin proof identity id session support engineer reorder class classroom survey prescription patient exam
  quiz test team group game event play player join meter staff survey feedback visitor guest resident tenant venue charging charger scooter release departure boarding locator pnr swimming
  staff-id employee cost-centre project job-number client vendor supplier merchant pickup-point parcel-locker
`);

/** The same, in two words: "sign in code", "one time code". */
export const OTHER_KINDS_IN_TWO =
  /\b(?:sign|log|check|dial|pick|one|two|2|key|re)[ -](?:in|up|time|factor|step|safe|order)(?: (?:security|verification|use|access))?$/;

/** Said before a code: "use SAVE20", "quote AB12". */
export const USE_WORDS = list(`
  use using enter entering apply applying quote quoting type typing add adding with via mention mentioning input
  redeem redeeming say saying show showing try insert paste text present used entered pop put key punch plug drop copy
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

/**
 * Never a code, not even in capitals right after "use code": "use code BELOW", "USE CODE NOW".
 * The rest of NEVER_A_CODE can be one when the email says so: "use code MORE at checkout".
 */
export const GRAMMAR = list(`
  a about above after again all also always am an and any anything are as at automatically available away back be because
  before being below between both but by can can't cannot could did do does doesn't don't during each either enter every
  except expire expired expires expiry fill following for from full get gets getting got had has have he her here here's
  hidden his how however hurry i i'll i'm if immediately in inside instead instore in-store into invalid is isn't it
  it's its just last later left less many may me might minimum mon must my necessary need needed needs never no none nor
  not nothing now number of off on once one online only onto or other our out over own per please prior provided quoted
  read received remains required requires reveal revealed right sent shall she should showing shown so some still such
  sun than that that's the their them then there these they they're this those through throughout till times to today
  together tomorrow tonight too under unique unless until up upon us used using valid very via was wasn't we we'll we're
  we've were what what's when whenever where whether which while who whose why will with within without won't works would
  yet you you'd you'll you're you've your yours yourself code codes checkout check box field button click tap copy copied
  paste pasted apply applied enter entered activate activated ends ending expiring excludes excluding exclusions
  excluded not applicable word words number numbers
`);

/** Ways to prove who you are to get a discount. "20% off with UNIDAYS" is not a code. */
export const SCHEMES = list(`
  unidays studentbeans student-beans totum nus isic blc bluelightcard edenred perkbox nectar clubcard avios nhs
`);

/** Kinds of code that are for paying less now and then: "use booking code WINTER20 for 20% off". */
export const SOFT_KINDS = list(`
  access booking reservation reference ref media source catalogue catalog campaign key order priority invitation invite
  trade phone customer
`);

/** Said in front of the name or number of a thing: "SKU LAMP20", "Team: BLUE20", "Your plan HOME20". */
export const LABELS = list(`
  sku ref reference item style model article art part product order invoice booking tracking account customer member
  membership number no nr id serial batch lot size colour color tel phone vat company registered postcode zip seat gate
  flight room platform username user login password team teams group class course module exam unit plan tariff package pot
  branch network wifi wi-fi till reg iban swift bic policy claim case ticket survey staff library card locker alarm meter
  coach race event game release version build file folder project channel by at to in on from the our this meet introducing
  playing user-id screen-name handle nickname pin passcode agent driver vehicle registration plate licence license hall
  building stand table bay unit address road street avenue near visit called named brand range collection box kit set
`);
