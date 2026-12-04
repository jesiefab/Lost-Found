import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

const ALLOWED_DOMAIN = "@g.msuiit.edu.ph";

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: process.env.AUTH_SECRET,
  session: { strategy: "jwt" },
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      // Explicit endpoints skip OIDC discovery, which avoids requiring the
      // `iss` response parameter that Google may omit (see oauth4webapi).
      authorization: {
        url: "https://accounts.google.com/o/oauth2/v2/auth",
        params: {
          hd: "g.msuiit.edu.ph",
          prompt: "select_account",
        },
      },
      token: "https://oauth2.googleapis.com/token",
      userinfo: "https://openidconnect.googleapis.com/v1/userinfo",
    }),
  ],
  callbacks: {
    async signIn({ profile }) {
      // Server-side security boundary. The `hd` param above is only a UI hint.
      if (!profile) return false;
      const email = profile.email;
      if (typeof email !== "string" || !email.toLowerCase().endsWith(ALLOWED_DOMAIN)) {
        return false;
      }
      if (profile.email_verified !== true) return false;
      return true;
    },
    async jwt({ token, profile }) {
      if (profile?.sub) token.sub = profile.sub;
      if (profile?.email) token.email = profile.email;
      if (profile?.name) token.name = profile.name;
      if (profile?.picture) token.picture = profile.picture;
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.sub as string) ?? session.user.id;
        if (token.email) session.user.email = token.email as string;
        if (token.name) session.user.name = token.name as string;
        if (token.picture) session.user.image = token.picture as string;
      }
      return session;
    },
  },
  pages: {
    signIn: "/",
    error: "/auth/error",
  },
});
