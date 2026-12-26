# Set up One Inbox

The website is already online. It still needs four values that only you can fetch: two from Discord and two from Microsoft. This page takes you through it.

1. [Make the Discord app](#step-1-make-the-discord-app) (about 10 minutes)
2. [Make the Microsoft app](#step-2-make-the-microsoft-app) (30 to 45 minutes, the hard part)
3. [Put the four values in Vercel](#step-3-put-the-four-values-in-vercel) (10 minutes)
4. [Switch it on](#step-4-switch-it-on) (5 minutes)
5. [Try it](#step-5-try-it) (5 minutes)

The times are estimates.

## Email addresses from the bot

The bot can make each member a brand new email address, on a web address (a domain) that you own. This works **without the Microsoft app**: with this and step 1 done, the site opens. Microsoft is only needed for people to add their own Outlook.

Use a domain you don't use for anything else. If somebody misuses an address, mail from everything on that domain can end up in spam.

1. Buy a domain at <https://domains.cloudflare.com>. Bought there, nothing needs moving.
2. At Cloudflare open the domain, then **Email**, then **Email Routing**, and switch it on. Let it add the records it asks for.
3. Under **Email Workers** (or **Workers & Pages**) make a new worker called `one-inbox-mail`. Replace its code with [mail-worker.js](mail-worker.js) and press **Deploy**.
4. In the worker's **Settings**, under **Variables and Secrets**, add `SITE` (your site's address, starting with https:// and without a slash at the end) and `MAIL_SECRET` (type Secret, at least 32 random characters).
5. Back in **Email Routing**, under **Routing rules**, edit the **Catch-all address**: action **Send to a Worker**, worker `one-inbox-mail`, and switch it on.
6. At Vercel fill in `MAIL_DOMAIN` (the domain, such as example.com) and `MAIL_SECRET` (the same text as in the worker). Redeploy.
7. In Discord, type `/setup` again in your channel. The new message has **Get an email**. Delete the old message.
8. Press it, and send an email to your new address from anywhere. It should be under **My inbox** within a minute.

**The rules.** One address for each member, for six months. It only receives. A closed address is never given to anybody else. At most 100 can be open at once, and each keeps its newest 300 emails or about 4 MB, so a free database doesn't fill up. Emails over 2.5 MB are refused.

**If somebody misuses theirs**, type `/email`, pick the member and set `allowed` to False. Only you can do that.

## Before you start

**You need:**

- The Discord account that manages your server.
- An Outlook, Hotmail or Live account you will keep. The Microsoft app will belong to it.
- A real credit or debit card. Microsoft uses it to check who you are. It refuses prepaid and virtual cards.
- Your login for Vercel, the company that runs the website.

**What it costs.** Nothing, on the free plans. Vercel's free plan is only for non-commercial use. If anybody earns money from your server or this site, you need Vercel's paid plan.

**On an iPhone.** These pages are made for big screens. If a button is missing, open Safari's page menu, tap **Request Desktop Website** and turn the phone sideways. A laptop makes step 2 easier.

**Open your site first.** You should see "Let's get this site ready". Leave it open in a tab. Under "Two addresses to paste" it has the two addresses you need, each with a **Copy** button.

**Make a private note** with these four lines, and fill it in as you go:

```
DISCORD_BOT_TOKEN
DISCORD_CLIENT_SECRET
MICROSOFT_CLIENT_ID
MICROSOFT_CLIENT_SECRET
```

Never paste these values in a chat, not even to somebody who is helping you. Don't put them on GitHub either. Delete the note when everything works.

**If a name has changed.** Names in **bold** are buttons and menus as they were in December 2026. Microsoft's, Supabase's and most of Discord's come from their own documents or code. Vercel's could only be checked second-hand. Look for the closest match, and use the "You should see" lines to check you are in the right place.

## Step 1. Make the Discord app

The app is your bot: the thing that posts the buttons in your server.

1. Open <https://discord.com/developers/applications> and log in with the account that manages your server.
2. Press **New Application**. Type `One Inbox` as the name, accept the terms and press **Create**.

   You should see the settings of your new app.

3. Open <https://discord.com/developers/applications/select/bot> and choose One Inbox if it asks. This is the app's **Bot** page. Press **Reset Token** and confirm. Discord may ask for your password or a login code.

   You should see a long line of letters and numbers. It is the bot's password, and it is shown only once. Copy it into your note at `DISCORD_BOT_TOKEN`.

4. Leave every switch on that page as it is. The bot needs none of the ones under **Privileged Gateway Intents**.
5. Open <https://discord.com/developers/applications/select/oauth2>. This is the **OAuth2** page, Discord's name for logging in. Find **Client Secret**. If there is a button to copy it, press that. If not, press the button to reset it, confirm, and copy the new one. Put it in your note at `DISCORD_CLIENT_SECRET`.
6. On the same page find **Redirects** and press the button to add one. Paste the Discord address from your site's page. It looks like this, with your own site in it:

   ```
   https://<your site>/api/auth/discord/callback
   ```

7. Press **Save Changes**. It often appears at the bottom of the screen.

   You should still see the address under **Redirects** after you reload the page. If it is gone, it wasn't saved.

## Step 2. Make the Microsoft app

Microsoft only lets apps it knows read Outlook mail. So you register yours, using a free Azure account. Azure is Microsoft's service for app makers.

### 2a. Get the free Azure account

1. Open <https://azure.microsoft.com/free/>. Choose the free account, not pay as you go.
2. Sign in with the Outlook account you will keep.
3. Fill in your name, phone number, country and address. Use the country and address your bank has for your card. Press **Next** to move on.
4. Add your card. Your bank may open its own window to check it is you.

   You may see a small payment waiting on your card. It is a check, and normally disappears by itself.

You should see a message that your account is ready.

Microsoft doesn't charge you unless you choose pay as you go yourself. After 30 days the free trial ends and it asks you to upgrade. You don't need to: nothing here uses a paid service. Microsoft's documents say your directory stays. A directory is your own area at Microsoft, and your app lives in it.

### 2b. Register the app

1. Open <https://entra.microsoft.com> and sign in with the same account. Microsoft may ask you to set up a second check, such as a code from an app on your phone. Microsoft requires it here, so go through with it.
2. In the menu choose **Entra ID**, then **App registrations**, then **New registration**.
3. **Name**: type `One Inbox`. Your members see this name when they add their email.
4. **Supported account types**: open the list and choose **Any Entra ID Tenant + Personal Microsoft accounts**. Take care here. The other choices shut some of your members out.
5. If it asks for a redirect address, leave that empty for now.
6. Press **Register**.

You should see the app's **Overview** page. Copy the **Application (client) ID** into your note at `MICROSOFT_CLIENT_ID`. Other codes on that page look just like it, so check the label.

### 2c. Give Microsoft your site's address

After somebody signs in, Microsoft sends them back to your site. It only does that for an address it knows.

1. In the app's menu, under **Manage**, choose **Authentication**.
2. On the **Redirect URI configuration** tab press **Add Redirect URI**, then choose **Web**.
3. In the **Redirect URI** box, paste the Microsoft address from your site's page. It looks like this:

   ```
   https://<your site>/api/auth/microsoft/callback
   ```

4. Leave the rest alone and press **Configure**.

You should see your address in the list on that tab.

### 2d. Make the app's password

Microsoft calls it a client secret.

1. In the app's menu choose **Certificates & secrets**, then **Client secrets**, then **New client secret**.
2. Type `Website` as the description.
3. For when it expires, choose 24 months. That is the longest there is. Microsoft suggests less than 12, because a stolen one then stops working sooner. The longer one means you do this less often.
4. Press **Add**.
5. Straight away, copy what is under **Value** into your note at `MICROSOFT_CLIENT_SECRET`. Not the **Secret ID** next to it.

   The Value is shown only once. If you left the page without it, make another secret and delete the first.

6. Put a reminder in your calendar for a month before it expires: "Renew the One Inbox secret". [How to renew it](#keeping-it-running) is further down.

### 2e. Say what the app may do

1. In the app's menu choose **API permissions**, then **Add a permission**, then **Microsoft Graph**, then **Delegated permissions**. Delegated means: only for somebody who has signed in and agreed.
2. Under **Select permissions** tick these six. Some have a near-twin ending in `.Shared`, so check the exact name.

   | Tick | Why the site needs it |
   |---|---|
   | `openid`, `profile`, `email` | To know which mailbox was added |
   | `offline_access` | To stay connected without asking for a sign-in each time |
   | `Mail.ReadWrite` | To read emails, mark them as read, archive them and move them to Deleted Items |
   | `Mail.Send` | To send the replies people write |

3. Press **Add permissions**.

You should see seven names under **Configured permissions**: those six and `User.Read`, which Microsoft adds by itself. Leave the **Grant admin consent** button alone.

## Step 3. Put the four values in Vercel

1. Open <https://vercel.com/dashboard>, log in and open the project of your site.
2. Open **Environment Variables**, Vercel's name for settings. If it isn't in the menu, look under **Settings**.

   You should see a list of names. The four from your note are there already, waiting for a value.

3. Find `DISCORD_BOT_TOKEN`. Press the three dots next to it and choose to edit it. Paste the value from your note and press **Save**. Don't add spaces or quotation marks.
4. Do the same for the other three. Leave all the other names alone.
5. The site only uses new values after a restart. Open **Deployments**, press the three dots next to the top one and choose **Redeploy**. Press **Redeploy** again to confirm.

You should see a new line at the top of the list. Wait a few minutes, until it says it is ready.

## Step 4. Switch it on

1. Open your site again, or press **Check again** on its page.

   You should see "Works" under every setting, and "Looks right" under the two from Microsoft. If one has a warning, the page says what is wrong. Put it right as in step 3, and redeploy.

   For the two Microsoft values it can only tell whether they look right. Step 5 is the real test.

2. Further down, under "The Discord bot", press **Connect to Discord**.

   You should see the button change to "Done".

3. Press **Add the bot**. Discord opens. Choose your server and agree. You need to be allowed to manage that server.

   You should see One Inbox in your server's member list.

4. In Discord, go to the channel where the buttons should be. Type `/setup`, choose the command from One Inbox and send it. Use the same Discord account as in step 1.

You should see a message from the bot with five buttons: **Grab promo codes**, **Past promos**, **My inbox**, **Add email** and **Website**. From now on everybody in your server can log in.

To move the buttons, type `/setup` in another channel and delete the old message.

## Step 5. Try it

1. Under the bot's message press **Add email**. Only you can see the answer.
2. Press **Sign in with Microsoft**. The first time, your browser asks you to log in to Discord. That makes sure your mail only goes to you.
3. Sign in to your Outlook account on Microsoft's page. Microsoft lists what the site is asking for.

   It may say **Unverified** near the name. That is expected: Microsoft only checks makers who register with it as a business, and the maker is you.

4. Press **Accept**. Some screens say **Yes**.

   You should see your site, saying that your mailbox is connected.

5. Go back to Discord and press **Grab promo codes**.

You should see your new promo codes, or a line saying there are none yet. Older emails take a few minutes to read, so press it again later.

Now delete your private note. Every value in it can be made again.

Personal Outlook, Hotmail and Live accounts work straight away. Many work and school accounts don't, until their IT admin agrees. That is Microsoft's own default rule.

## Keeping it running

| What | When it runs out | What to do |
|---|---|---|
| Microsoft client secret | On the date you chose, 24 months at most | Renew it a month early, as below |
| Discord bot token and client secret | We found no end date in Discord's documents. The old one stops when you press reset | Nothing |
| Your Microsoft directory | When nobody uses it. Microsoft doesn't say how long it waits | Sign in at <https://entra.microsoft.com> once a month |
| The free Supabase database | It is paused after about a week of hardly any use. The site's daily check should prevent that | If Supabase sends a warning, open your site and your Supabase project |

**Renewing the Microsoft secret.** When it has run out, new mail stops coming in and nobody can add a mailbox. Nothing in Outlook changes.

1. Make a new secret, as in [step 2d](#2d-make-the-apps-password). An app like this can have two at most, so delete the oldest if Microsoft refuses.
2. Put its Value in Vercel at `MICROSOFT_CLIENT_SECRET` and redeploy, as in [step 3](#step-3-put-the-four-values-in-vercel).
3. When new mail comes in again, delete the old secret at Microsoft and set a new reminder.

Your members don't have to do anything, unless it was out for about 90 days. Then they sign in to their mailboxes again.

## Putting it online yourself

You only need this if you took this code and nobody has put it online for you. Do this first, then start at the top.

1. **Copy the code** to a GitHub account of your own. Vercel puts the main branch online.
2. **Make the database.** Open <https://supabase.com/dashboard>, sign up and make an organisation on the free plan. Then make a project:
   - Press **Generate a password** and keep it in your note.
   - For the region, choose your part of the world.
   - Press **Create new project** and give it a few minutes.
3. **Copy its address.** Press **Connect**, choose **Direct**, and under **Connection Method** choose **Transaction pooler**. Copy the address that starts with `postgresql://`. Put your password in the place of the words in square brackets. The brackets go too.

   You should have one line with `pooler.supabase.com:6543` in it, and no brackets or spaces.

4. **Make two random texts** of 64 letters and numbers, for example at <https://bitwarden.com/password-generator/> with the symbols switched off.
5. **Put it on Vercel.** Open <https://vercel.com>, sign up with GitHub and choose the free plan, **Hobby**. Press **Add New…**, then **Project**, and import the repository (the project's folder on GitHub).
6. Under **Environment Variables** add the settings below. Leave the four from Discord and Microsoft for later. Press **Deploy**.
7. **Find the address** under **Settings**, then **Domains**: the short one that ends in `.vercel.app`. Always use that one. Logging in doesn't work on the longer ones.

| Name | What goes in it |
|---|---|
| `DATABASE_URL` | The database address, with the password in it |
| `APP_SECRET` | The first random text, at least 32 characters. It locks the saved keys to the mailboxes. If you change it later, everybody has to sign in to their mailboxes again |
| `CRON_SECRET` | The second random text. It makes sure only Vercel can start the daily check |
| `DISCORD_BOT_TOKEN` | From step 1 |
| `DISCORD_CLIENT_SECRET` | From step 1 |
| `MICROSOFT_CLIENT_ID` | From step 2 |
| `MICROSOFT_CLIENT_SECRET` | From step 2 |
| `APP_URL` | Only when the site asks for it: its own address, starting with `https://` |

The site makes its own tables in the database.

## If something goes wrong

While you are setting up, the site's own page is the best place to look. It says what is wrong with each setting. It can't check the two addresses you pasted, or whether Microsoft accepts its two values.

### Discord

| What you see | What it means | What to do |
|---|---|---|
| Discord does not accept the token or the client secret | It was reset, or copied wrongly | Reset it at Discord (step 1), put the new one in Vercel and redeploy (step 3) |
| Discord's page says the redirect is invalid | Your site's address isn't saved at Discord, or differs by a letter | Add it again (step 1, number 6) and save |
| "Discord could not reach this site" | Your site doesn't open for strangers, or isn't ready yet | Open the site in a private window. If Vercel asks you to log in, use the short address, and look for **Deployment Protection** in the project's settings. Otherwise try again in a minute |
| `/setup` isn't in the list | The bot isn't in the server, or Discord hasn't noticed the command | Do step 4 again, numbers 2 and 3. Then close Discord and open it again |
| "Only the owner of this bot can do that" | You are using another Discord account than in step 1 | Switch to the account that made the app |
| "I'm not allowed to write in this channel" | The channel is closed to the bot | In the channel's permissions, let One Inbox view the channel and send messages. Type `/setup` again |
| "This inbox is only for members of our Discord server" | That Discord account isn't in your server | Join the server, or log in with the account that is |
| "That link was made for another Discord account" | The browser is logged in to a different account than the Discord app | Switch account at discord.com in that browser, then press **Add email** again |

### Microsoft

| What you see | What it means | What to do |
|---|---|---|
| `AADSTS50011`, the redirect URI does not match | Microsoft doesn't know your site's address | Copy the address from the message and add it (step 2c). Wait five minutes and try again |
| `AADSTS700016`, the application was not found | The client ID is wrong | Copy the **Application (client) ID** again (step 2b), put it in Vercel and redeploy |
| "The site's own keys … no longer work", or a mailbox says the client secret has run out or is wrong | The secret is wrong (Microsoft's code `AADSTS7000215`) or has expired (`AADSTS7000222`). Often it is the Secret ID instead of the Value | [Make a new secret](#keeping-it-running), put it in Vercel and redeploy |
| Microsoft says an admin has to approve, or the site says an IT department has to say yes | A work or school account. By Microsoft's default rules, people there can't let an app read their mail. Only their IT admin can | Send the IT admin the message below. If they say no, that mailbox can't be added |
| **Unverified** near the app's name | Microsoft hasn't checked who made the app. You did | Nothing. It is expected |
| "That mailbox is already connected to somebody else's inbox here" | Another member added it before | They disconnect it first, on the Accounts page |
| A mailbox asks you to sign in again | Microsoft no longer accepts the site's key to it. For example, the access was taken away, or not used for about 90 days | Press **Add email** in Discord and use the "Sign in again" button |
| `AADSTS5000225`, blocked due to inactivity | Microsoft closed your directory because nobody used it | [Ask Microsoft to open it](https://learn.microsoft.com/entra/fundamentals/inaccessible-tenant) within 20 days. After that it is deleted, and you start again at step 2b |

### The database

| What you see | What it means | What to do |
|---|---|---|
| The database is not answering | Supabase has probably paused it | Open the project at <https://supabase.com/dashboard>. Press **Resume project** and wait a few minutes. You have a year to do that, and nothing is lost |
| The database does not accept the password | The one in `DATABASE_URL` is wrong | At Supabase press **Connect**, then **Reset database password**. Put the new one in the address in Vercel and redeploy |

### What to send an IT admin

Put your **Application (client) ID** at the end of the link. That ID is safe to share. The secret is not.

> Please could you approve an app for my mailbox? It is called One Inbox and shows my Outlook mailboxes in one place. It asks for these delegated Microsoft Graph permissions: openid, profile, email, offline_access, User.Read, Mail.ReadWrite and Mail.Send. You can review it here:
> `https://login.microsoftonline.com/organizations/adminconsent?client_id=YOUR-CLIENT-ID`

Afterwards the admin may land on your site with a message that it took too long. They can close it: the approval is done at Microsoft.
