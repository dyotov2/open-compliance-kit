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
2. In `OWNER_EMAIL` type your own work email address, and in `COMPANY_NAME` the name of your company. Leave everything else as it is.
3. Press **Deploy** and wait until every box is green. The first time can take 10 minutes.
4. Click the box **Probo**, then **Settings**, then **Networking**. Your address is there and ends in `.up.railway.app`.

## Do this straight away

**Sign in.** In Railway open **Probo**, then **Variables**, and copy `OWNER_PASSWORD`. Open your address and sign in with your email and this password. Your account is already there, and nobody else can register.

**Save the secrets.** On the same page copy `OWNER_PASSWORD`, `PROBOD_ENCRYPTION_KEY`, `PROBOD_AUTH_PASSWORD_PEPPER` and `PROBOD_AUTH_COOKIE_SECRET` into your password manager. Without the encryption key some stored data cannot be read again. Without the pepper nobody can sign in with their password.

**Turn on backups.** In Railway open **Postgres**, then **Backups**, and turn on the daily and weekly schedules. Do the same for **Probo**. On Hobby they are off until you do this.

## Add the duties from the Act

1. On the guide website download the Probo file, in Bulgarian or in English.
2. In Probo open your company, then **Governance**, then **Frameworks**.
3. Press **Import** and choose the file.

You now have a list of duties. Add your evidence to each one.

## Add a colleague

1. In Railway open **Probo**, then **Variables**. Set `NEW_USER_EMAIL` to the colleague's address and `NEW_USER_PASSWORD` to a new password of at least 16 letters and digits. Your password manager can make one.
2. Press **Deploy** and wait until the box is green.
3. In Probo open **Settings**, then **Users**, and add the colleague with the same address. In **More actions** press **Send activation mail**. No email arrives, but the invitation is created.
4. Give the colleague the password in person or by phone. The colleague signs in and presses **Join**.

For the next colleague, change both values and deploy again. The earlier accounts stay.

## Passwords

Probo has no page for changing a password, and it can send a reset link only with an email server. Until then the passwords stay the ones set in Railway, so keep them in a password manager. Changing the value in Railway later does not change the password of an existing account.

On the Pro plan you can connect an email server. Set `PROBOD_SMTP_ADDR`, `PROBOD_SMTP_USER`, `PROBOD_SMTP_PASSWORD`, `PROBOD_SMTP_TLS_REQUIRED` and `PROBOD_MAILER_SENDER_EMAIL`. We have not tested this part.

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
