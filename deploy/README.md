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

If you use more than the included amount, you pay the difference. We expect $5 to $10 a month on Hobby for a small company. That is our estimate, from the memory the parts used in our own test and Railway's price of $10 a month for each GB. Railway describes Hobby as a plan for personal projects and Pro as the plan for teams. Check the [current prices](https://docs.railway.com/pricing/plans). In Railway open **Usage**, then **Set Usage Limits**, and set a **Custom email alert**. A **Hard limit** is different. When it is reached, Railway stops Probo. The lowest one is $10, so set it well above what you expect to pay.

## Install it

1. Sign in to Railway, open **Plans** and choose **Hobby** or **Pro**. A new account starts with a free trial. It stops after 30 days or when its $5 is used, and Probo stops with it.
2. On the guide website open **Duties**, go to the end of the page and press **Install Probo on Railway**.
3. In `OWNER_EMAIL` type your own work email address, and in `COMPANY_NAME` the name of your company. Leave everything else as it is.
4. Press **Deploy** and wait until every box is green. The first time can take 10 minutes.
5. Click the box **Probo**, then **Settings**, then **Networking**. Your address is there and ends in `.up.railway.app`.

## Do this straight away

**Sign in.** In Railway open **Probo**, then **Variables**, and copy `OWNER_PASSWORD`. Open your address and sign in with your email and this password. Your account is already there, and nobody else can register. Your address always opens the start page. It shows what is done and the one thing to do next.

**Save the secrets.** On the same page copy `OWNER_PASSWORD`, `PROBOD_ENCRYPTION_KEY`, `PROBOD_AUTH_PASSWORD_PEPPER` and `PROBOD_AUTH_COOKIE_SECRET` into your password manager. Do not change or delete the last three in Railway. Without the encryption key some stored data cannot be read again. Without the pepper nobody can sign in with their password.

**Turn on backups.** In Railway open **Postgres**, then **Backups**, and turn on the daily and weekly schedules. Do the same for **Probo**. On Hobby they are off until you do this. Do it before you connect Claude, so that you can go back if something goes wrong.

## Add the duties from the Act

On the start page choose the result you got from the check, then press **Add the duties**. The page adds them in the language you are reading it in.

If the button does not work, add them by hand. Download the Probo file from the guide website. In Probo open your company, then **Governance**, then **Frameworks**, press **Import** and choose the file.

## Work with Claude

Claude can ask you about your company and then write the risks, controls, tasks and draft policies into Probo. You need a Claude account. The setup is long, so the free plan may run out before the end. If it does, carry on later in the same conversation.

1. The start page shows the address to connect and the steps in Claude. Sign in to Probo when Claude asks, and allow the access.
2. Copy the first message from the start page and paste it into a new conversation.
3. Answer the questions. Claude shows you a plan and waits for your yes.
4. Come back to the start page to see what is done and what comes next.

**What Claude can do.** It sees and changes everything your own account can see and change in Probo. Our message tells it not to publish or delete anything, but that is an instruction and not a lock. Claude asks you before it uses a tool. Refuse if the name of the tool begins with `delete`, `remove`, `revoke`, `archive` or `publish`, and never choose **Always allow** for it. Do the same for tools that begin with `create` or `invite`, because they add people or change settings. For tools that begin with `add` or `link` you can choose **Always allow**, to save time.

If you want a lock on these tools, open your connectors in Claude, choose Probo and then **Tool permissions**, and set those tools to **Blocked**. There are more than 80 in a long list, so do this on a computer.

**What leaves Probo.** Your answers and the records Claude reads are sent to Anthropic, the company behind Claude. Do not give it passwords.

**To disconnect,** remove the connector in Claude. You find the address and the steps again under **How to connect Claude** on the start page.

**To stop Claude from connecting** for the whole company, open **Probo** in Railway, then **Variables**, add `PROBOD_OAUTH2_SERVER_CIMD_ALLOWED_CLIENT_IDS` with the value `none` and press **Deploy**. A connection made earlier stops within an hour. Without this setting Claude is the only AI tool that can connect in this way. A signed-in person can still make an access token for another tool in Probo. Each person sees and removes their own under **OAuth tokens** in the menu with their name.

## Add a colleague

1. In Railway open **Probo**, then **Variables**. Set `NEW_USER_EMAIL` to the colleague's address and `NEW_USER_PASSWORD` to a new password of at least 16 letters and digits. Your password manager can make one.
2. Press **Deploy** and wait until the box is green.
3. In Probo open **Settings**, then **Users**, and add the colleague with the same address. In **More actions** press **Send activation mail**. No email arrives, but the invitation is created.
4. Give the colleague the password in person or by phone. The colleague opens your address, signs in, follows **Open Probo** and presses **Join**.

For the next colleague, change both values and deploy again. The earlier accounts stay.

## Passwords

Probo has no page for changing a password, and it can send a reset link only with an email server. Until then the passwords stay the ones set in Railway, so keep them in a password manager. Changing the value in Railway later does not change the password of an existing account.

On the Pro plan you can connect an email server. Set `PROBOD_SMTP_ADDR`, `PROBOD_SMTP_USER`, `PROBOD_SMTP_PASSWORD`, `PROBOD_SMTP_TLS_REQUIRED` and `PROBOD_MAILER_SENDER_EMAIL`. We have not tested this part.

## Backups

Railway keeps daily copies for 6 days and weekly copies for 27 days. They can only be restored inside the same project, so deleting the project deletes them too. Uploaded files are in the **Bucket**, which has no backups. Keep the originals of your evidence somewhere else as well.

## Go back to an earlier state

1. If the trouble began with an update, open **Probo**, then **Deployments**. Press the three dots next to the deployment from before the update and choose **Rollback**. A few days after the update this option disappears. Then choose **Redeploy** in the same place. If you skip this step, the new version changes the restored data again.
2. Open **Postgres**, then **Backups**, find the copy by its date and press **Restore**.
3. Press **Deploy** at the top of the project.

Everything entered in Probo after that date is lost. Files in the **Bucket** stay as they are today.

## Updates

Railway shows a notice in your project when we publish a new version. Probo itself does not show it, so open the project once a month. Make a backup of **Postgres** first, then accept the update. Probo is not available for a few minutes. Do not leave updates waiting for months, because they also fix security problems.

This updates only **Probo**. When **Postgres** or **Chrome** needs a newer version, we will write what to change in the notes for the new version.

## If it does not start

Click **Probo**, then **Deployments**, then the logs. Look for a line that starts with `SETUP PROBLEM`. It says what is wrong and what to do.

**If you mistyped your email address** in `OWNER_EMAIL`, your account is under the mistyped address. Do not change `OWNER_EMAIL`. If you already have, put the mistyped address back. Sign in with the mistyped address and `OWNER_PASSWORD`. Then add your right address as described in **Add a colleague** and give it the role **Owner**.

## What this does not cover

- Probo's own AI features. They are off. Data goes to an AI provider only if you connect Claude yourself
- Company sign-in through Google, Microsoft or SAML
- Your own web address for Probo's public compliance page
- Support. This is a community project, and you run your own copy
- Legal advice. Having Probo does not mean you comply with the Act
