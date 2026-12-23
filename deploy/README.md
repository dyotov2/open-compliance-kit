# Your own copy of Probo

[Български](README.bg.md)

Probo is a free, open source program for keeping your security duties, evidence and documents in one place. This guide puts a copy in your own Railway account. Nobody from this project can see your data. You do not need a developer.

The program itself is in English, French or Dutch. The list of duties you import can be in Bulgarian.

## What you need

- A Railway account with a payment card. Railway is the hosting company
- About 20 minutes

You do not need a Supabase account. Probo needs a newer database than Supabase offers today, so the database runs in your Railway project too.

## What it costs

You pay Railway directly. This project takes nothing.

| Railway plan | Price a month | Included use | Sends email |
|---|---|---|---|
| Hobby | $5 | $5 | no |
| Pro | $20 | $20 | yes |

If you use more than the included amount, you pay the difference. We expect $5 to $10 a month on Hobby for a small company. That is our estimate, from the memory the parts used in our own test and Railway's price of $10 a month for each GB. Railway describes Hobby as a plan for personal projects and Pro as the plan for teams. Check the [current prices](https://docs.railway.com/reference/pricing), and set a spending limit in your Railway account.

## Install it

1. Press **Deploy on Railway** on the guide website and sign in.
2. In `CONFIRMED_EMAILS` type your own work email address. Leave everything else as it is.
3. Press **Deploy** and wait until every box is green. The first time can take 10 minutes.
4. Click the box **Probo**, then **Settings**, then **Networking**. Your address is there and ends in `.up.railway.app`.

## Do this straight away

**Create your account.** Open the address, choose **Create account** and use the same email address. Wait ten seconds, then sign in with your password. Do this as soon as the installation is ready, because until then anyone who finds the address could register with your email. If Probo says the account already exists and you did not create it, delete the Railway project and install again.

**Close public registration.** In Railway open **Probo**, then **Variables**. Set `PROBOD_AUTH_DISABLE_SIGNUP` to `true` and deploy the change.

**Save the secrets.** On the same page copy `PROBOD_ENCRYPTION_KEY`, `PROBOD_AUTH_PASSWORD_PEPPER` and `PROBOD_AUTH_COOKIE_SECRET` into your password manager. Without the first one some stored data cannot be read again. Without the second one nobody can sign in with their password.

**Turn on backups.** In Railway open **Postgres**, then **Backups**, and turn on the daily and weekly schedules. Do the same for **Probo**. On Hobby they are off until you do this.

## Add the duties from the Act

1. On the guide website download the Probo file, in Bulgarian or in English.
2. In Probo create your organisation and open **Governance**, then **Frameworks**.
3. Press **Import** and choose the file.

You now have a list of duties. Add your evidence to each one.

## Add a colleague

With no email server, invitations do not arrive by email. This way works without one.

1. Add the colleague's address to `CONFIRMED_EMAILS`, with a comma between addresses. Set `PROBOD_AUTH_DISABLE_SIGNUP` to `false` and deploy.
2. Ask the colleague to create an account at once.
3. Set `PROBOD_AUTH_DISABLE_SIGNUP` back to `true` and deploy.
4. In Probo open **Settings**, then **Users**, and add the colleague with the same address. In **More actions** press **Send activation mail**. No email arrives, but the invitation is created.
5. The colleague signs in and presses **Join**.

On the Pro plan you can connect an email server instead. Set `PROBOD_SMTP_ADDR`, `PROBOD_SMTP_USER`, `PROBOD_SMTP_PASSWORD`, `PROBOD_SMTP_TLS_REQUIRED` and `PROBOD_MAILER_SENDER_EMAIL`. A forgotten password can only be reset by email.

## Backups

Railway keeps daily copies for 6 days and weekly copies for 27 days. They can only be restored inside the same project, so deleting the project deletes them too. Uploaded files are in the **Bucket**, which has no backups. Keep the originals of your evidence somewhere else as well.

## Updates

Railway tells you when we publish a new version. Make a backup of **Postgres** first, then accept the update. Probo is not available for a few minutes. Do not leave updates waiting for months, because they also fix security problems.

## If it does not start

Click **Probo**, then **Deployments**, then the logs. Look for a line that starts with `SETUP PROBLEM`. It says what is wrong and what to do.

## What this does not cover

- Probo's AI features. They are off, and nothing is sent to an AI provider
- Company sign-in through Google, Microsoft or SAML
- Your own web address for Probo's public compliance page
- Support. This is a community project, and you run your own copy
- Legal advice. Having Probo does not mean you comply with the Act
