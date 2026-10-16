import type { NextAuthConfig } from "next-auth";

// Database-free part of the Auth.js config, shared by proxy.ts and auth.ts.
// The proxy only does a fast "is there a session?" check; real authorization
// (active account, role from the database) happens in lib/authz.ts.
export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  providers: [],
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      if (nextUrl.pathname === "/login" || nextUrl.pathname === "/signup") return true;
      if (!auth?.user) return false; // → redirect to /login
      if (nextUrl.pathname.startsWith("/admin") && auth.user.role !== "admin") {
        return Response.redirect(new URL("/dashboard", nextUrl));
      }
      return true;
    },
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    session({ session, token }) {
      if (token.id) session.user.id = token.id;
      if (token.role) session.user.role = token.role;
      return session;
    },
  },
} satisfies NextAuthConfig;
