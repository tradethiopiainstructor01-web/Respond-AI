import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { authConfig } from "./auth.config";
import { connectDB } from "./lib/db";
import { clientIp } from "./lib/rate-limit";
import { audit } from "./lib/audit";
import { LoginSchema } from "./lib/validation";
import { User } from "./models/User";

class AccountPending extends CredentialsSignin {
  code = "pending";
}
class AccountRejected extends CredentialsSignin {
  code = "rejected";
}

// Compared against when the email doesn't exist, so response time doesn't
// reveal which emails have accounts.
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= bcrypt.hash("dummy-password-for-timing", 12));

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw, request) {
        const parsed = LoginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;

        const ip = clientIp(request.headers);
        await connectDB();
        const user = await User.findOne({ email }).select("+passwordHash");
        if (!user || !user.active) {
          await bcrypt.compare(password, await getDummyHash());
          return null;
        }
        if (!(await bcrypt.compare(password, user.passwordHash))) return null;

        // Only reveal the approval state to someone who knows the password.
        if (user.approvalStatus === "pending") throw new AccountPending();
        if (user.approvalStatus === "rejected") throw new AccountRejected();

        await audit({ id: user.id, name: user.name }, "auth.login", { type: "user", id: user.id }, `ip ${ip}`);
        return { id: user.id, name: user.name, email: user.email, role: user.role };
      },
    }),
  ],
});
