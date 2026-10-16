/**
 * Creates the first admin account.
 *   npm run seed:admin
 * Reads MONGODB_URI and SEED_ADMIN_NAME / SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD
 * from .env.local. Does nothing if the email already has an account.
 */
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "../src/lib/db";
import { User } from "../src/models/User";
import { Profile } from "../src/models/Profile";
import { Settings } from "../src/models/Settings";
import { AuditLog } from "../src/models/AuditLog";
// Imported so their indexes are created below.
import "../src/models/Knowledge";
import "../src/models/Exception";
import "../src/models/ChannelConnection";
import "../src/models/Message";
import "../src/models/RateLimit";
import "../src/models/CompanyChannel";

async function main() {
  const name = process.env.SEED_ADMIN_NAME?.trim() || "Admin";
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? "";

  if (!email) throw new Error("Set SEED_ADMIN_EMAIL in .env.local");
  if (password.length < 10) throw new Error("Set SEED_ADMIN_PASSWORD (at least 10 characters) in .env.local");

  await connectDB();
  // Make sure all unique / TTL indexes exist before the app starts using them.
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));

  await Settings.updateOne({ key: "global" }, { $setOnInsert: { aiEnabled: true } }, { upsert: true });

  if (await User.exists({ email })) {
    console.log(`An account for ${email} already exists. Nothing to do.`);
    return;
  }

  const user = await User.create({ name, email, role: "admin", passwordHash: await bcrypt.hash(password, 12) });
  await Profile.create({ userId: user._id });
  await AuditLog.create({ actorName: "seed script", action: "staff.create", targetType: "user", targetId: user.id, details: `${name} <${email}> as admin` });

  console.log(`Admin account created for ${email}. Remove SEED_ADMIN_PASSWORD from .env.local now.`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
