# Username and password authentication

CallGuide uses Convex Auth's username/password method. It stores usernames in the username component and uses the password component for password hashing, validation, and rate limiting. Sign-in does not require an email address, Google account, OAuth client, or mail delivery service.

## Local setup

The frontend only needs `NEXT_PUBLIC_CONVEX_URL` in `frontend/.env.local`, pointing to the Convex deployment used by the app. Start the app with `npm run dev` from the repository root. No auth credentials need to be set in the Next.js environment.

Optional AI settings such as `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` belong in the Convex deployment environment. Never put these values in `frontend/.env.local` or variables prefixed with `NEXT_PUBLIC_`.

Create an account from `/signup` with a unique username and password, then sign in at `/signin`. Password recovery by email is intentionally unavailable. A signed-in user can change their password through the authenticated `api.auth.changePassword` mutation if a password-change screen is added.

## Migration administrator

To allow exactly one username to bootstrap as the one-time migration administrator, set `MIGRATION_ADMIN_USERNAME` on the Convex deployment to that username. The matching account must first be created through the normal sign-up page. The profile action only grants the role when the signed-in account's username matches the configured value.

No database import is performed by setting this value; it only controls the account role bootstrap.
