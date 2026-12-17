import { HTTPException } from "hono/http-exception";
import { validator } from "hono/validator";
import type { z } from "zod";

/** JSON body validation with zod; replies 400 with the first issue's message. */
export const zValidator = <T extends z.ZodType>(schema: T) =>
  validator("json", (value) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new HTTPException(400, { message: issue ? `${issue.path.join(".") || "body"}: ${issue.message}` : "Invalid body" });
    }
    return parsed.data as z.infer<T>;
  });
