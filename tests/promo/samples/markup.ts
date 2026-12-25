// The outer layers real senders wrap their emails in, so each sample can keep to what is its own.
// The shapes are the ones the big sending services, shop systems and mail programs produce.

/** A big brand's campaign. `rows` are the <tr>s of its 600px table. */
export const campaign = (preview: string, rows: string, footer: string): string => `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="x-apple-disable-message-reformatting" />
<title></title>
<style type="text/css">
body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
table,td{border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;}
img{border:0;line-height:100%;outline:none;text-decoration:none;}
a[x-apple-data-detectors]{color:inherit !important;text-decoration:none !important;}
@media only screen and (max-width:480px){.full{width:100% !important;}.hide{display:none !important;}.h1{font-size:28px !important;line-height:32px !important;}}
</style>
</head>
<body bgcolor="#f4f2ee" style="margin:0;padding:0;background-color:#f4f2ee;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f4f2ee;opacity:0;">${preview}${'&nbsp;&zwnj;'.repeat(60)}</div>
<table width="100%" border="0" cellspacing="0" cellpadding="0" role="presentation" bgcolor="#f4f2ee"><tr><td align="center">
<table class="full" width="600" border="0" cellspacing="0" cellpadding="0" role="presentation" bgcolor="#ffffff">
${rows}
</table>
<table class="full" width="600" border="0" cellspacing="0" cellpadding="0" role="presentation">
<tr><td style="padding:24px 32px 48px;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:17px;color:#6b6b6b;">${footer}</td></tr>
</table>
</td></tr></table>
<custom name="opencounter" type="tracking"></custom>
</body>
</html>`;

/** What the shop marketing services make. `blocks` come from words(), button() and picture(). */
export const drip = (preview: string, blocks: string, footer: string): string => `<!doctype html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<title></title>
<!--[if !mso]><!--><meta http-equiv="X-UA-Compatible" content="IE=edge"><!--<![endif]-->
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style type="text/css">#outlook a{padding:0}body{margin:0;padding:0;-webkit-text-size-adjust:100%}table,td{border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt}p{display:block;margin:13px 0}</style>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style type="text/css">@media only screen and (min-width:480px){.mj-column-per-100{width:100%!important;max-width:100%}.mj-column-per-50{width:50%!important;max-width:50%}}</style>
</head>
<body style="word-spacing:normal;background-color:#ffffff;">
<div style="display:none;font-size:1px;color:#ffffff;line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;">${preview}</div>
<div style="background-color:#ffffff;">
<!--[if mso | IE]><table align="center" border="0" cellpadding="0" cellspacing="0" style="width:600px;" width="600"><tr><td style="line-height:0px;font-size:0px;mso-line-height-rule:exactly;"><![endif]-->
<div style="margin:0px auto;max-width:600px;"><table align="center" border="0" cellpadding="0" cellspacing="0" role="presentation" style="width:100%;"><tbody><tr><td style="direction:ltr;font-size:0px;padding:20px 0;text-align:center;">
<div class="mj-column-per-100" style="font-size:0px;text-align:left;direction:ltr;display:inline-block;vertical-align:top;width:100%;"><table border="0" cellpadding="0" cellspacing="0" role="presentation" style="vertical-align:top;" width="100%"><tbody>
${blocks}
<tr><td align="center" style="font-size:0px;padding:36px 25px 10px;word-break:break-word;"><div style="font-family:Helvetica,Arial;font-size:12px;line-height:1.6;text-align:center;color:#8a8a8a;">${footer}</div></td></tr>
</tbody></table></div>
</td></tr></tbody></table></div>
<!--[if mso | IE]></td></tr></table><![endif]-->
</div>
</body>
</html>`;

export const words = (inside: string, size = 16): string =>
  `<tr><td align="center" style="font-size:0px;padding:10px 25px;word-break:break-word;"><div style="font-family:Helvetica,Arial;font-size:${size}px;line-height:1.5;text-align:center;color:#222222;">${inside}</div></td></tr>`;

export const button = (url: string, label: string): string =>
  `<tr><td align="center" vertical-align="middle" style="font-size:0px;padding:15px 25px;word-break:break-word;"><table border="0" cellpadding="0" cellspacing="0" role="presentation" style="border-collapse:separate;line-height:100%;"><tbody><tr><td align="center" bgcolor="#222222" role="presentation" style="border:none;border-radius:4px;cursor:auto;mso-padding-alt:14px 28px;background:#222222;" valign="middle"><a href="${url}" style="display:inline-block;background:#222222;color:#ffffff;font-family:Helvetica,Arial;font-size:15px;font-weight:bold;line-height:120%;margin:0;text-decoration:none;padding:14px 28px;" target="_blank">${label}</a></td></tr></tbody></table></td></tr>`;

export const picture = (url: string, alt: string): string =>
  `<tr><td align="center" style="font-size:0px;padding:0;word-break:break-word;"><table border="0" cellpadding="0" cellspacing="0" role="presentation" style="border-collapse:collapse;border-spacing:0px;"><tbody><tr><td style="width:600px;"><img alt="${alt}" height="auto" src="${url}" style="border:0;display:block;outline:none;text-decoration:none;height:auto;width:100%;font-size:13px;" width="600"></td></tr></tbody></table></td></tr>`;

/** A newsletter service popular with small businesses. `boxes` come from flyerText(). */
export const flyer = (preview: string, boxes: string, footer: string): string => `<!doctype html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<!--[if gte mso 15]><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<meta charset="UTF-8"><meta http-equiv="X-UA-Compatible" content="IE=edge"><meta name="viewport" content="width=device-width, initial-scale=1">
<style type="text/css">
p{margin:10px 0;padding:0;}table{border-collapse:collapse;}h1,h2,h3{display:block;margin:0;padding:0;}
body,#bodyTable,#bodyCell{height:100%;margin:0;padding:0;width:100%;}
.mcnPreviewText{display:none !important;}
#templateBody .mcnTextContent{color:#202020;font-family:Helvetica;font-size:16px;line-height:150%;text-align:left;}
</style>
</head>
<body>
<span class="mcnPreviewText" style="display:none; font-size:0px; line-height:0px; max-height:0px; max-width:0px; opacity:0; overflow:hidden; visibility:hidden; mso-hide:all;">${preview}</span>
<center><table align="center" border="0" cellpadding="0" cellspacing="0" height="100%" width="100%" id="bodyTable"><tr><td align="center" valign="top" id="bodyCell">
<table border="0" cellpadding="0" cellspacing="0" width="100%" class="templateContainer"><tr><td valign="top" id="templateBody">
${boxes}
</td></tr><tr><td valign="top" id="templateFooter">
<table border="0" cellpadding="0" cellspacing="0" width="100%" class="mcnTextBlock"><tbody><tr><td valign="top" class="mcnTextContent" style="padding:18px;font-size:12px;text-align:center;color:#656565;">${footer}</td></tr></tbody></table>
</td></tr></table>
</td></tr></table></center>
</body>
</html>`;

export const flyerText = (inside: string): string =>
  `<table border="0" cellpadding="0" cellspacing="0" width="100%" class="mcnTextBlock" style="min-width:100%;"><tbody class="mcnTextBlockOuter"><tr><td valign="top" class="mcnTextBlockInner" style="padding-top:9px;"><table align="left" border="0" cellpadding="0" cellspacing="0" style="max-width:100%; min-width:100%;" width="100%" class="mcnTextContentContainer"><tbody><tr><td valign="top" class="mcnTextContent" style="padding:0px 18px 9px;">${inside}</td></tr></tbody></table></td></tr></tbody></table>`;

/** What an online shop system sends about an order. */
export const orderMail = (shop: string, order: string, body: string, footer: string): string => `<!DOCTYPE html>
<html lang="en">
<head>
<title>${shop}</title>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8">
<meta name="viewport" content="width=device-width">
<style>.button__cell{background:#1a1a1a}a,a:hover,a:active,a:visited{color:#1a1a1a}@media (max-width:600px){.container{width:94% !important}.main-action-cell{float:none !important}}</style>
</head>
<body style="margin: 0;">
<table class="body" style="height: 100% !important; width: 100% !important; border-spacing: 0; border-collapse: collapse;"><tr><td style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif;">
<table class="header row" style="width: 100%; border-spacing: 0; border-collapse: collapse; margin: 40px 0 20px;"><tr><td class="header__cell"><center>
<table class="container" style="width: 560px; text-align: left; border-spacing: 0; border-collapse: collapse; margin: 0 auto;"><tr><td>
<table class="row" style="width: 100%;"><tr>
<td class="shop-name__cell"><h1 class="shop-name__text" style="font-weight: normal; font-size: 30px; color: #333; margin: 0;"><a href="https://shop.example" style="font-size: 30px; color: #333; text-decoration: none;">${shop}</a></h1></td>
<td class="order-number__cell" style="text-transform: uppercase; font-size: 14px; color: #999;" align="right"><span class="order-number__text" style="font-size: 16px;">${order}</span></td>
</tr></table></td></tr></table></center></td></tr></table>
<table class="row content" style="width: 100%; border-spacing: 0; border-collapse: collapse;"><tr><td class="content__cell" style="padding-bottom: 40px;"><center>
<table class="container" style="width: 560px; text-align: left; margin: 0 auto;"><tr><td>
${body}
</td></tr></table></center></td></tr></table>
<table class="row footer" style="width: 100%; border-top: 1px solid #e5e5e5;"><tr><td class="footer__cell" style="padding: 35px 0;"><center><table class="container" style="width: 560px; text-align: left; margin: 0 auto;"><tr><td><p class="disclaimer__subtext" style="color: #999; line-height: 150%; font-size: 14px; margin: 0;">${footer}</p></td></tr></table></center></td></tr></table>
</td></tr></table>
</body>
</html>`;

export const orderLine = (what: string, detail: string, price: string): string =>
  `<tr class="order-list__item"><td class="order-list__item__cell"><table style="border-spacing: 0; border-collapse: collapse;"><tr><td><img src="https://cdn.shop.example/files/thumb_60x60.png" align="left" width="60" height="60" class="order-list__product-image" style="margin-right: 15px; border-radius: 8px;"></td><td class="order-list__product-description-cell" style="width: 100%;"><span class="order-list__item-title" style="font-size: 16px; font-weight: 600; color: #555;">${what}</span><br><span class="order-list__item-variant" style="font-size: 14px; color: #999;">${detail}</span></td><td class="order-list__price-cell" style="white-space: nowrap;"><p class="order-list__item-price" style="color: #555; font-weight: 600; margin: 0 0 0 15px;" align="right">${price}</p></td></tr></table></td></tr>`;

/** A plain service notice: codes, bills, reminders. */
export const notice = (name: string, body: string, footer: string): string => `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="color-scheme" content="light dark" />
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
<title></title>
<style type="text/css" rel="stylesheet" media="all">body{width:100% !important;height:100%;margin:0;-webkit-text-size-adjust:none}td{word-break:break-word}h1{margin-top:0;color:#333333;font-size:22px;font-weight:bold;text-align:left}p{margin:.4em 0 1.1875em;font-size:16px;line-height:1.625}</style>
</head>
<body style="background-color: #f2f4f6; font-family: 'Nunito Sans', Helvetica, Arial, sans-serif;" bgcolor="#f2f4f6">
<table class="email-wrapper" width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr><td align="center">
<table class="email-content" width="100%" cellpadding="0" cellspacing="0" role="presentation">
<tr><td class="email-masthead" style="text-align: center; padding: 25px 0;" align="center"><span class="email-masthead_name" style="color: #51545e; font-size: 16px; font-weight: bold;">${name}</span></td></tr>
<tr><td class="email-body" width="570" cellpadding="0" cellspacing="0"><table class="email-body_inner" align="center" width="570" cellpadding="0" cellspacing="0" role="presentation" style="width: 570px; margin: 0 auto; background-color: #ffffff;" bgcolor="#ffffff"><tr><td class="content-cell" style="padding: 45px;"><div class="f-fallback">
${body}
</div></td></tr></table></td></tr>
<tr><td><table class="email-footer" align="center" width="570" cellpadding="0" cellspacing="0" role="presentation" style="width: 570px; margin: 0 auto; text-align: center;"><tr><td class="content-cell" align="center" style="padding: 45px;"><p class="f-fallback sub align-center" style="font-size: 13px; line-height: 1.625; text-align: center; color: #a8aaaf;">${footer}</p></td></tr></table></td></tr>
</table></td></tr></table>
</body>
</html>`;

/** A plain text email after Outlook has turned it into HTML, which is how it reaches us. */
export const fromPlainText = (text: string): string => `<html><head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8"><meta name="Generator" content="Microsoft Exchange Server">
<!-- converted from text -->
<style><!-- .EmailQuote { margin-left: 1pt; padding-left: 4pt; border-left: #800000 2px solid; } --></style></head>
<body>
<font size="2"><span style="font-size:11pt;"><div class="PlainText">${text
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('  ', '&nbsp; ')
  .replace(/https?:\/\/(?:(?!&gt;)[^\s)])+/g, (link) => `<a href="${link}">${link}</a>`)
  .replaceAll('\n', '<br>\n')}</div></span></font>
</body>
</html>`;

/** Typed by a person in Outlook on the web. */
export const typedInOutlook = (body: string): string => `<html><head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8"><style type="text/css" style="display:none;"> P {margin-top:0;margin-bottom:0;} </style></head>
<body dir="ltr">
${body}
</body>
</html>`;

/** Typed by a person in Outlook for Windows, or in Word. */
export const typedInWord = (body: string): string => `<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns:m="http://schemas.microsoft.com/office/2004/12/omml" xmlns="http://www.w3.org/TR/REC-html40"><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"><meta name="Generator" content="Microsoft Word 15 (filtered medium)"><style><!--
/* Font Definitions */
@font-face
	{font-family:Calibri;
	panose-1:2 15 5 2 2 2 4 3 2 4;}
/* Style Definitions */
p.MsoNormal, li.MsoNormal, div.MsoNormal
	{margin:0cm;
	font-size:11.0pt;
	font-family:"Calibri",sans-serif;
	mso-fareast-language:EN-US;}
@page WordSection1
	{size:612.0pt 792.0pt;
	margin:72.0pt 72.0pt 72.0pt 72.0pt;}
div.WordSection1
	{page:WordSection1;}
--></style></head><body lang="EN-GB" link="#0563C1" vlink="#954F72" style="word-wrap:break-word"><div class="WordSection1">
${body}
</div></body></html>`;
