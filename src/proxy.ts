import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

// Optimistic check only: redirects visitors without a session to /login.
// Every page and Server Action re-checks permissions against the database.
// API routes are excluded: they authenticate themselves (Auth.js, or the
// webhook secret / signature for channel webhooks).
const { auth } = NextAuth(authConfig);

export default auth;

export const config = {
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|ico|jpg)$).*)"],
};
