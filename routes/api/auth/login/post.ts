// khai báo các package cài từ npm
import type { Context } from "elysia";
import { z } from "zod";
// end

import { prisma } from "@/database";

// helper
import { comparePassword } from "@/helpers/password";
import { validateData } from "@/helpers/request";
import { createErrorMessage, createSuccessMessage } from "@/helpers/response";
import { signJWT } from "@/helpers/auth";
// end helper

// constants
import { USER_PUBLIC_SELECT } from "@/helpers/user";
// end constants

// types
import type { BodyJWT } from "@/types";
// end types

// validate
const loginSchema = z.object({
  username: z.string().trim().min(1).max(255),
  password: z
    .string()
    .min(1)
    .max(255)
    .refine((value) => Buffer.byteLength(value, "utf8") <= 72, {
      message: "users.passwordTooLong",
    }),
  deviceId: z.string().max(255).nullable().optional(),
  remember: z.boolean().default(false),
});

type LoginBody = z.infer<typeof loginSchema>;
// end validate

export default async (context: Context) => {
  const body = context.body as LoginBody;

  const resultValidate = await validateData<LoginBody>(body, loginSchema);

  if (resultValidate.errors) {
    const errorMessage = createErrorMessage({
      result: resultValidate.errors,
      message: "validation.error",
    });

    return context.status(422, errorMessage);
  }

  const data = resultValidate.output;

  const user = await getUser(data);

  if (!user) {
    const errorMessage = createErrorMessage({
      message: "login.failed",
      result: {
        username: "login.usernameNotFound",
      },
    });

    return context.status(422, errorMessage);
  }

  const isPasswordValid = await comparePassword(body.password, user.password);

  if (!isPasswordValid) {
    const errorMessage = createErrorMessage({
      message: "login.failed",
      result: {
        password: "login.passwordNotMatch",
      },
    });

    return context.status(422, errorMessage);
  }

  const bodyJWT: BodyJWT = {
    id: user.id,
    username: user.username,
    deviceId: body.deviceId,
  };

  const token = await signJWT(bodyJWT, data.remember);
  const { password, ...profile } = user;

  return createSuccessMessage({
    message: "login.success",
    result: { token, user: profile },
  });
};

// functions
const getUser = (data: any) => {
  return prisma.user.findFirst({
    where: {
      OR: [
        { username: data.username },
        { email: data.username },
        { phone: data.username },
      ],
    },
    select: { ...USER_PUBLIC_SELECT, password: true },
  });
};
// end functions
