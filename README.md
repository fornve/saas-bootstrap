# SaaS Bootstrap / StackSharp

Reusable foundation for common SaaS features. StackSharp is the first product configuration. An account is a workspace, not a sign-in identity. Product-specific features and data models are outside the scope of this repository.

## Local development

Requirements: Docker with Compose v2 and `make`. Node.js 22+ is needed only for npm commands run outside containers.

```sh
make dev
# Open http://localhost:15173
```

Compose starts PostgreSQL, the Firebase Auth Emulator, a one-shot migration and seed job, and Vite and Express with hot reload. Select **Sign in → Sign in as demo user**. `demo@example.test` is an `owner` in **Demo account** and a `viewer` in **Demo team** on a fresh database. **Continue with Google** opens a simulated sign-in: you can create local identities and try invitations without real Google accounts. The production build does not have the emulator configuration or the demo sign-in button.

- If a port is taken, copy `.env.example` to `.env` and set `WEB_DEV_PORT` or `FIREBASE_DEV_PORT`. Only the frontend (`15173`) and Auth Emulator (`9099`) are published, on `127.0.0.1`. Express (`3000`) and PostgreSQL (`5432`) stay on the Compose network. Reach the API through Vite, e.g. `http://localhost:15173/api/ready`.
- Run `make dev` again to rebuild the images after changing dependencies. To apply new migrations, run `docker compose -f compose.dev.yaml run --rm setup`.
- `make down` preserves the database. `docker compose -f compose.dev.yaml down -v` **deletes** the local database. Non-seeded identities in the emulator are temporary; the seed recreates the demo users with stable UIDs. To start over completely, also delete the database volume.

## How the template works

- **Languages:** The header lets visitors switch between English and Polish. On the first visit, the app uses the first supported language in the browser’s preference list (including regional variants such as `pl-PL`), falling back to English. A manual choice persists in `localStorage` and takes precedence on later visits. Switching language does not rename existing accounts or user profiles.
- `web/product.ts` contains the name, logo, contact, and localized landing page and privacy copy. Replace the SVG in `public/`, set the domain in configuration, and update both privacy texts before publishing: they are starting points, not complete legal notices. General UI strings live in `web/messages.ts`; API error translations are in `shared/api-errors.ts`. The HTTP API returns English error messages alongside stable codes that the frontend translates.
- `web/consent.tsx` stores versioned preferences in the browser independently of language. No trackers run by default. Register optional scripts or dynamic imports under their purpose in `integrations`, with a cleanup function that stops the integration and removes its optional data. Do not add them to HTML or imports that run before consent. Sign-in and saving preferences are essential features. Increment `consentVersion` if consent purposes change.
- `POST /api/session` verifies the Firebase token and atomically creates the user, their personal account, and an `owner` membership. A concurrent request with the same UID waits for the first registration to finish; after a rollback, a later request can complete it. `GET /api/me` returns the profile, current memberships, invitations, and a default account only if still accessible (otherwise it picks another accessible account or the profile).
- A single pending invitation is accepted automatically during first sign-in if it matches the verified email. With several, the dashboard offers a choice. Remaining invitations and ones received later are available under **My invitations**. Invitation emails are not sent. To grant `owner`, an owner promotes an existing member; invitations cannot grant that role.
- `server/modules/memberships/permissions.ts` defines role permissions, including those intended for future product data. The `scoped` handler in `server/http.ts` checks current membership for `/api/accounts/:accountId/...`. Accepting an invitation is the exception: it checks verified email, account ID, and invitation ID before membership exists. Writes lock the account row before checking permissions. This protects the last owner and serializes accepting and revoking an invitation.
- Add migrations in `db/migrations/NNN_description.sql` without editing already-applied files. The migrator applies missing versions in a transaction and serializes concurrent runs. `server/seed.ts` only runs with a demo project and the Auth Emulator.

## API structure

- `server/app.ts` assembles middleware, module routers, readiness, and error handling.
- `server/modules/{users,accounts,memberships,invitations}/` separates HTTP routes (`routes.ts`), business operations (`service.ts`), and SQL (`repository.ts`). Routes also act as controllers: they validate input and translate requests into service calls. Modules call other modules through their services, not their repositories.
- `server/modules/session/` orchestrates registration and session assembly using the other modules. It has no repository because it owns no separate persisted data.
- `server/http.ts` shares authentication and account-scoping handlers. Each authenticated request owns one transaction and passes the same database client through all services and repositories. Reads use a read-only repeatable-read transaction; account writes lock the account before reading membership and permissions. Services must not start independent transactions or release the client.
- `server/infrastructure/` contains Firebase token verification and database connections/readiness. Migration and local seed scripts remain standalone entry points; their administrative SQL is separate from application repositories.

## Tests and validation

```sh
make test                             # isolated PostgreSQL 16; removed after the tests
npm ci
npm run typecheck
npm run build:web
npm run build:api

docker compose -f compose.dev.yaml config --quiet
docker compose -f compose.test.yaml config --quiet
docker compose --env-file .env.prod.example -f compose.prod.yaml config --quiet
terraform -chdir=infra fmt -check
terraform -chdir=infra init -backend=false
terraform -chdir=infra validate
```

HTTP tests exercise Express against real PostgreSQL migrations. Only the external Firebase token verifier is replaced in those tests: they check the resulting claims, not the cryptographic signature. Sign in with `make dev` to check Firebase Admin SDK integration locally; the live Google provider requires a Firebase project. To run tests against a separate test database, use `DATABASE_URL=... npm test`. The tests insert records; do not point them at production.

## First deployment to GCP

1. **Firebase:** Create a project and register a web app. In Authentication, enable Google and configure a support email. Under **Settings → Authorized domains**, add the production hostname. Copy `projectId`, `authDomain` (usually `<project>.firebaseapp.com`), and `apiKey`. The Web SDK key is embedded in the frontend and is not a service account key. Express uses Firebase Admin SDK to verify the token signature and project; no private key or user-management permissions are needed for this flow. Do not enable the emulator in production.
2. **GCP:** Enable billing. Authenticate the operator with `gcloud auth login` and `gcloud auth application-default login`. Run `gcloud services enable compute.googleapis.com iam.googleapis.com iap.googleapis.com oslogin.googleapis.com --project PROJECT_ID`. The Terraform operator needs permission to create Compute, network, and service account resources, and to attach the service account to the VM. The deployment operator needs IAP access (`roles/iap.tunnelResourceAccessor`), OS Admin Login (`roles/compute.osAdminLogin`), read access to the Compute instance, and `roles/iam.serviceAccountUser` on the VM service account. If the VM and the user belong to different organizations, check OS Login requirements for external users.
3. **VM and DNS:**
   ```sh
   cp infra/terraform.tfvars.example infra/terraform.tfvars
   # Set project_id, zone, and domain; optionally set name, machine_type, and postgres_disk_gb.
   terraform -chdir=infra init
   terraform -chdir=infra plan
   terraform -chdir=infra apply
   terraform -chdir=infra output dns_record
   ```
   Create the **A** record from the output and remove any AAAA record pointing elsewhere. The VM has a static public IPv4 address; SSH is available through IAP only. Caddy uses public DNS and ports 80/443 to obtain its certificate. Wait for the startup script to finish (on the VM: `sudo journalctl -u google-startup-scripts.service`). It mounts a separate disk at `/mnt/saas-data`, creates the PostgreSQL directory, and installs Docker and Compose. Terraform's `prevent_destroy` guards against accidentally deleting the data disk. Secure your Terraform state; do not commit it.
4. **Configuration and version:**
   ```sh
   umask 077
   cp .env.prod.example .env.prod
   openssl rand -hex 32
   # Edit .env.prod and set the generated PostgreSQL password.
   make deploy VERSION=v0.1.0  # use an existing tag or commit SHA
   ```
   Set `GCP_PROJECT_ID`, `GCP_ZONE`, `GCP_VM_NAME`, and `DOMAIN` to match Terraform and DNS. Set `FIREBASE_PROJECT_ID`, `FIREBASE_AUTH_DOMAIN`, and `FIREBASE_WEB_API_KEY` from Firebase (it can be a different project). `POSTGRES_PASSWORD` must contain 64 hex characters. Keep the same password between deployments; changing the variable after the database has been initialized does not rotate the PostgreSQL password. Set `DEPLOY_ENV_FILE` to use a different local file. Use trusted configuration compatible with Bash and Compose. Never commit `.env.prod`.

Deployment uses only files from the specified Git commit. Docker Engine 28+ with Compose and Buildx builds `linux/amd64` images on the laptop (ARM hosts need emulation). `gcloud compute scp` sends them through IAP. On the VM, deployment runs with `sudo` and stores release configurations under `/opt/saas-bootstrap/releases`. The script checks the disk mount, starts PostgreSQL, runs migrations, and updates the services. The final check expects `{"ready":true}` from `https://<domain>/api/ready` on the laptop. Caddy serves the frontend and proxies `/api` to Express; PostgreSQL is only reachable on an internal Compose network. No CI or image registry is required.

This is a single-VM deployment with no high availability or zero-downtime guarantee. Before migrations, make and test off-VM PostgreSQL backups, for example with `pg_dump` and a test restore. A persistent disk is not a backup. If deployment fails, inspect the Compose and migration logs. Redeploy an older version only if it supports the migrated schema; the script does not roll back SQL. Remove unused releases and images after confirming the new version. After the first deployment, manually test real Google sign-in, registration, and the redirect back to the dashboard.
