"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import {
  ChangeOwnPasswordSchema,
  objectId,
  parseForm,
  ProfileSchema,
  TaskSchema,
  type ActionState,
} from "@/lib/validation";
import { User } from "@/models/User";
import { Profile } from "@/models/Profile";

// All actions here act on the logged-in user only – the user id always comes
// from the session, never from the form.

export async function updateProfileAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const { ok, data, error } = parseForm(ProfileSchema, formData);
  if (!ok) return { ok: false, message: error };

  await connectDB();
  const { language, ...profile } = data;
  await Promise.all([
    Profile.updateOne({ userId: new Types.ObjectId(user.id) }, { $set: profile }, { upsert: true }),
    User.updateOne({ _id: user.id }, { language }),
  ]);
  await audit(user, "profile.update", { type: "user", id: user.id });
  revalidatePath("/profile");
  return { ok: true, message: "Profile saved." };
}

export async function changeOwnPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const { ok, data, error } = parseForm(ChangeOwnPasswordSchema, formData);
  if (!ok) return { ok: false, message: error };

  await connectDB();
  const doc = await User.findById(user.id).select("+passwordHash");
  if (!doc || !(await bcrypt.compare(data.currentPassword, doc.passwordHash))) {
    return { ok: false, message: "Your current password is incorrect." };
  }
  doc.passwordHash = await bcrypt.hash(data.password, 12);
  await doc.save();
  await audit(user, "profile.change-password", { type: "user", id: user.id });
  return { ok: true, message: "Password changed." };
}

export async function addTaskAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const { ok, data, error } = parseForm(TaskSchema, formData);
  if (!ok) return { ok: false, message: error };

  await connectDB();
  await Profile.updateOne(
    { userId: new Types.ObjectId(user.id) },
    { $push: { currentTasks: { ...data, updatedAt: new Date() } } },
    { upsert: true },
  );
  await audit(user, "task.add", { type: "user", id: user.id }, data.title);
  revalidatePath("/tasks");
  return { ok: true, message: "Task added." };
}

export async function updateTaskAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const taskId = objectId.safeParse(formData.get("taskId"));
  if (!taskId.success) return { ok: false, message: "Invalid task." };
  const { ok, data, error } = parseForm(TaskSchema, formData);
  if (!ok) return { ok: false, message: error };

  await connectDB();
  const res = await Profile.updateOne(
    { userId: new Types.ObjectId(user.id), "currentTasks._id": new Types.ObjectId(taskId.data) },
    {
      $set: {
        "currentTasks.$.title": data.title,
        "currentTasks.$.status": data.status,
        "currentTasks.$.notes": data.notes,
        "currentTasks.$.updatedAt": new Date(),
      },
    },
  );
  if (res.matchedCount === 0) return { ok: false, message: "Task not found." };
  await audit(user, "task.update", { type: "user", id: user.id }, `${data.title} → ${data.status}`);
  revalidatePath("/tasks");
  return { ok: true, message: "Task saved." };
}

export async function deleteTaskAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const taskId = objectId.safeParse(formData.get("taskId"));
  if (!taskId.success) return { ok: false, message: "Invalid task." };

  await connectDB();
  await Profile.updateOne(
    { userId: new Types.ObjectId(user.id) },
    { $pull: { currentTasks: { _id: new Types.ObjectId(taskId.data) } } },
  );
  await audit(user, "task.delete", { type: "user", id: user.id });
  revalidatePath("/tasks");
  return { ok: true, message: "Task deleted." };
}
