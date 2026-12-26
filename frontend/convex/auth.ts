import { components, internal } from './_generated/api';
import { setupConvexAuth } from '@convex-dev/auth/server';
import { setupUsernamePassword } from '@convex-dev/auth/methods/username-password/server';

const auth = setupConvexAuth({
  component: components.auth,
  // Convex Auth defaults access tokens to one minute. Use the maximum supported
  // lifetime so active clients don't refresh their session token every minute.
  accessTokenTtlSeconds: 60 * 60,
});

export const { signOut, refreshSession, isAuthenticated } = auth;
export const { signUpWithUsernamePassword, signInWithUsernamePassword, changePassword } =
  setupUsernamePassword(auth, {
    component: components.authPassword,
    usernameComponent: components.authUsername,
  }).attachUserCallbacks({ createUser: internal.users.createUser });

