# Railway template definition

For the person who publishes the template. Companies only need the [guide](README.md).

Every value below can be copied as it is, including the address of this public repository.

## Why the database is on Railway and not on Supabase

Probo v0.383.0 needs Postgres 18. Supabase offers Postgres 15 and 17. On Supabase's own Postgres 17 image Probo stops during its first start, at migration `20261006T092010Z`. `start.sh` therefore refuses anything older than 18 with a clear message.

The template uses Railway's Postgres 18 inside the company's own project, so there is no connection string to paste. The Supabase rules in `start.sh` (certificate check, closed data API, port 6543 refused) are ready for the day Supabase offers Postgres 18. Then only `DATABASE_URL` has to change.

## The parts

| Name | Source | Volume | Public address | Healthcheck path |
|---|---|---|---|---|
| Postgres | Railway's own Postgres template, image `ghcr.io/railwayapp-templates/postgres-ssl:18` | `/var/lib/postgresql/data` | none | none |
| Bucket | Railway bucket | none | none | none |
| Chrome | image `chromedp/headless-shell:160.0.8195.45` | none | none | none |
| Probo | `https://github.com/dyotov2/open-compliance-kit`, no Root Directory, because the start page is built from the whole repository | `/data` | yes, port 8080 | `/.well-known/openid-configuration` |

Names matter, because the variables below refer to them. Under **Settings** set the restart policy of Postgres, Chrome and Probo to **Always**. With Railway's default a database outage of some minutes leaves Probo stopped until someone deploys again.

Chrome must never get a public address. Anyone who reaches it can control it.

## Variables of Probo

| Variable | Value | Asked from the company |
|---|---|---|
| `OWNER_EMAIL` | leave empty and mark as required | yes |
| `COMPANY_NAME` | leave empty and mark as required | yes |
| `OWNER_PASSWORD` | `${{secret(24, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")}}` | no |
| `PORT` | `8080` | no |
| `RAILWAY_DOCKERFILE_PATH` | `deploy/probo/Dockerfile` | no |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` | no |
| `PROBOD_ENCRYPTION_KEY` | `${{secret(43, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/")}}=` | no |
| `PROBOD_AUTH_COOKIE_SECRET` | the same formula | no |
| `PROBOD_AUTH_PASSWORD_PEPPER` | the same formula | no |
| `PROBOD_AWS_BUCKET` | `${{Bucket.BUCKET}}` | no |
| `PROBOD_AWS_ENDPOINT` | `${{Bucket.ENDPOINT}}` | no |
| `PROBOD_AWS_REGION` | `${{Bucket.REGION}}` | no |
| `PROBOD_AWS_ACCESS_KEY_ID` | `${{Bucket.ACCESS_KEY_ID}}` | no |
| `PROBOD_AWS_SECRET_ACCESS_KEY` | `${{Bucket.SECRET_ACCESS_KEY}}` | no |
| `PROBOD_CHROME_DP_ADDR` | `${{Chrome.RAILWAY_PRIVATE_DOMAIN}}:9222` | no |
| `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` | `15` | no |

Description for `OWNER_EMAIL`: "Your own work email address. It becomes your sign-in name."

Description for `COMPANY_NAME`: "The name of your company, as it should appear in Probo."

Description for `OWNER_PASSWORD`: "Your sign-in password. It is made for you."

`start.sh` works out the web address, the allowed origin and the database settings. It makes the signing key itself and keeps it on the volume.

`start.sh` creates the owner's account and the company before Probo is reachable from the internet, and registration is closed from the first second.

## Variables of Postgres

If you add Postgres through Railway's own database option, they are already there. Check that the image ends in `:18`. If you build the service by hand, use these.

| Variable | Value |
|---|---|
| `POSTGRES_USER` | `postgres` |
| `POSTGRES_DB` | `railway` |
| `POSTGRES_PASSWORD` | `${{secret(32, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ")}}` |
| `PGDATA` | `/var/lib/postgresql/data/pgdata` |
| `PGHOST` | `${{RAILWAY_PRIVATE_DOMAIN}}` |
| `PGPORT` | `5432` |
| `PGUSER` | `${{POSTGRES_USER}}` |
| `PGPASSWORD` | `${{POSTGRES_PASSWORD}}` |
| `PGDATABASE` | `${{POSTGRES_DB}}` |
| `DATABASE_URL` | `postgresql://${{PGUSER}}:${{POSTGRES_PASSWORD}}@${{RAILWAY_PRIVATE_DOMAIN}}:5432/${{PGDATABASE}}` |
| `SSL_CERT_DAYS` | `820` |
| `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` | `60` |

Do not add a TCP proxy. The database needs no public address.

## Create it in the browser

1. Open https://railway.com/workspace/templates and press **New Template**.
2. Add the four parts from the table with **Add New**.
3. Fill in the **Variables** and **Settings** tabs. To add a volume, right-click the service and choose **Attach Volume**.
4. Press **Create Template** and copy its address.
5. Deploy it into an empty project and follow the [guide](README.md) from start to finish.
6. Publish it only when that worked without manual fixes. Railway's publishing terms ask for this test.
7. Put the template address in `deployUrl`, so the button appears on the website.

## Create it from a project, with the command line

The Railway command line can turn a working project into a template draft. It cannot create a template from a file.

```bash
railway templates create --project PROJECT --environment production
railway templates publish TEMPLATE --category Other --description "Probo and a guide to the Bulgarian Cybersecurity Act" --readme-file deploy/README.md
```

Before you publish, open the draft and check every variable. Each secret must be a `secret(...)` formula and not the real value from your project.

## The button

```md
[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/new/template/CODE)
```

## Updating Probo for everyone

Railway offers every merge to the main branch to the companies as an update, also when only a text of the website has changed. So work on another branch, and merge to main only when there is something for them.

1. Change the tag and the digest in `deploy/probo/Dockerfile`.
2. Check whether Postgres 18 and Chrome have newer images. Railway does not tell the companies about these, because they are not built from this repository. If one is needed, change the tag here and in the template, and write in the notes for the new version what each company has to change.
3. Run `deploy/test/test.sh`. All checks must pass.
4. Merge to the main branch. Railway tells the companies that deployed the template, and each one decides when to update.

Follow Probo's security notices at https://github.com/getprobo/probo/security/advisories, because the version is fixed here on purpose.

## Hosting the guide website

The guide is not part of the template, because copies in many accounts would grow old. Host it once. `deploy/site/Dockerfile` builds it for Railway with `RAILWAY_DOCKERFILE_PATH` set to `deploy/site/Dockerfile` and `PORT` set to `8080`. Any free static host works too, with the content of `dist/`.
