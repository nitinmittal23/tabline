import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { logger } from "hono/logger";
import { env } from "./env.js";
import { activityRoutes } from "./routes/activity.js";
import { cardRoutes } from "./routes/cards.js";
import { walletRoutes } from "./routes/wallet.js";
import { contactRoutes } from "./routes/contacts.js";
import { groupRoutes } from "./routes/groups.js";
import { inviteRoutes } from "./routes/invites.js";
import { me } from "./routes/me.js";
import { payRequestRoutes, payRoutes } from "./routes/pay.js";

const app = new Hono()
  .use(logger())
  .use(cors())
  .get("/health", (c) => c.json({ ok: true }))
  .route("/me", me)
  .route("/contacts", contactRoutes)
  .route("/activity", activityRoutes)
  .route("/cards", cardRoutes)
  .route("/wallet", walletRoutes)
  .route("/pay-requests", payRequestRoutes)
  .route("/pay", payRoutes)
  .route("/groups", groupRoutes)
  .route("/invites", inviteRoutes);

app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
  console.error(err);
  return c.json({ error: "Something went wrong" }, 500);
});

serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  console.log(`Tabline API on http://localhost:${info.port}`);
});

export type App = typeof app;
