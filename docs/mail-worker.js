// Runs at Cloudflare. Passes every email for the site's own addresses on to the site.
//
// Two variables under Settings > Variables and Secrets:
//   SITE         https://one-inbox-chi.vercel.app
//   MAIL_SECRET  the same text as MAIL_SECRET in the site's settings (type: Secret)

export default {
  async email(message, env) {
    if (message.rawSize > 2_500_000) return message.setReject('This email is too big for this mailbox.');
    const raw = await new Response(message.raw).arrayBuffer();
    for (let attempt = 1; attempt <= 3; attempt++) {
      const status = await fetch(`${env.SITE}/api/mail`, {
        method: 'POST',
        headers: { authorization: `Bearer ${env.MAIL_SECRET}`, 'x-mail-to': message.to, 'content-type': 'message/rfc822' },
        body: raw,
      }).then((response) => response.status, () => 0);
      if (status === 200) return;
      if (status === 404) return message.setReject('There is no such address here.');
      if (status === 413) return message.setReject('This email is too big for this mailbox.');
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 2_000));
    }
    throw new Error('The site did not take this email.');
  },
};
