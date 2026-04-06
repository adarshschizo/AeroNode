import type { FastifyPluginAsync } from "fastify";
import jwt, { type SignOptions } from "jsonwebtoken";
import { z } from "zod";
import { config } from "../config.js";
import type { UserRole } from "../services/authz.js";

const issueTokenSchema = z.object({
  userId: z.string().min(2),
  role: z.enum(["admin", "reviewer", "operator", "viewer"]),
  expiresIn: z.string().min(2).optional()
});

export const authRoutes: FastifyPluginAsync = async (app) => {
  app.post("/v1/auth/token", async (request, reply) => {
    if (!config.authAllowTokenMint && config.nodeEnv !== "development") {
      return reply.code(403).send({ error: "TOKEN_MINT_DISABLED" });
    }

    if (!config.authJwtSecret) {
      return reply.code(400).send({ error: "JWT_SECRET_NOT_CONFIGURED" });
    }

    const body = issueTokenSchema.parse(request.body);

    const options: SignOptions = {
      subject: body.userId,
      issuer: config.authJwtIssuer,
      audience: config.authJwtAudience,
      expiresIn: (body.expiresIn ?? "12h") as SignOptions["expiresIn"]
    };

    const token = jwt.sign(
      { role: body.role as UserRole },
      config.authJwtSecret,
      options
    );

    return reply.code(201).send({
      token,
      tokenType: "Bearer",
      subject: body.userId,
      role: body.role,
      issuer: config.authJwtIssuer,
      audience: config.authJwtAudience,
      expiresIn: body.expiresIn ?? "12h"
    });
  });
};
