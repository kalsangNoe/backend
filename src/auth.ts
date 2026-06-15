import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@/lib/db";

/**
 * Auth.js (NextAuth v5) configuration.
 *
 * Sessions are persisted in Postgres via the Prisma adapter. GitHub OAuth is
 * the default provider; add Google/email here as needed. AUTH_SECRET and
 * AUTH_GITHUB_ID/SECRET are read from the environment automatically.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "database" },
  providers: [GitHub],
  callbacks: {
    session({ session, user }) {
      if (session.user) session.user.id = user.id;
      return session;
    },
  },
});
