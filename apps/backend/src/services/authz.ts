import type { FastifyReply, FastifyRequest } from "fastify";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { config } from "../config.js";

export type UserRole = "admin" | "reviewer" | "operator" | "viewer";

const allowedRoles: UserRole[] = ["admin", "reviewer", "operator", "viewer"];

type IdentityResolution = {
  actorId: string;
  actorRole: UserRole;
  source: "jwt" | "header" | "default";
};

function parseBearerToken(request: FastifyRequest): string | null {
  const authHeader = request.headers.authorization;
  if (!authHeader || typeof authHeader !== "string") {
    return null;
  }

  const [scheme, token] = authHeader.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) {
    return null;
  }

  return token;
}

function parseRole(value: unknown, fallback: UserRole): UserRole {
  if (typeof value !== "string") {
    return fallback;
  }

  const normalized = value.trim().toLowerCase();
  return allowedRoles.includes(normalized as UserRole) ? (normalized as UserRole) : fallback;
}

function resolveRequestIdentity(request: FastifyRequest): IdentityResolution {
  const token = parseBearerToken(request);
  if (token && config.authJwtSecret) {
    try {
      const payload = jwt.verify(token, config.authJwtSecret, {
        issuer: config.authJwtIssuer,
        audience: config.authJwtAudience
      }) as JwtPayload;

      const actorId = typeof payload.sub === "string" && payload.sub.trim().length > 0
        ? payload.sub.trim()
        : "jwt-user";
      const actorRole = parseRole(payload.role, "operator");
      return { actorId, actorRole, source: "jwt" };
    } catch {
      if (config.authJwtRequiredForPrivileged) {
        return { actorId: "unauthorized", actorRole: "viewer", source: "default" };
      }
    }
  }

  const actorIdHeader = request.headers["x-user-id"];
  const actorRoleHeader = request.headers["x-role"];

  if (typeof actorIdHeader === "string" && actorIdHeader.trim().length > 0) {
    return {
      actorId: actorIdHeader.trim(),
      actorRole: parseRole(actorRoleHeader, "operator"),
      source: "header"
    };
  }

  return {
    actorId: "system",
    actorRole: "operator",
    source: "default"
  };
}

export function getRequestIdentity(request: FastifyRequest): { actorId: string; actorRole: UserRole } {
  const identity = resolveRequestIdentity(request);
  return {
    actorId: identity.actorId,
    actorRole: identity.actorRole
  };
}

export function ensureRole(
  request: FastifyRequest,
  reply: FastifyReply,
  allowed: UserRole[]
): { actorId: string; actorRole: UserRole } | null {
  const identity = resolveRequestIdentity(request);

  if (config.authJwtRequiredForPrivileged && identity.source !== "jwt") {
    void reply.code(401).send({
      error: "JWT_REQUIRED",
      message: "Provide Authorization: Bearer <token> for privileged endpoints"
    });
    return null;
  }

  if (allowed.includes(identity.actorRole)) {
    return {
      actorId: identity.actorId,
      actorRole: identity.actorRole
    };
  }

  void reply.code(403).send({
    error: "FORBIDDEN",
    requiredRoles: allowed,
    currentRole: identity.actorRole
  });
  return null;
}
