import bcrypt from "bcryptjs";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { activityTypes, effortLevels, reachLevels, statusOrder, type Opportunity, type OpportunityStatus, type User } from "../shared/types.js";
import type { SignalStackDb } from "./database.js";
import {
  activityPage,
  createOpportunity,
  createSession,
  createUser,
  deleteOpportunity,
  deleteSession,
  findUserByEmail,
  findUserBySession,
  getMetrics,
  getPipeline,
  getRecommendation,
  listActivities,
  listExperiments,
  listOpportunities,
  mapUser,
  updateOpportunity
} from "./repository.js";

const sessionCookie = "signalstack_session";
const defaultCorsOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4000",
  "http://127.0.0.1:4000"
];

function configuredCorsOrigins(): Set<string> {
  const raw = process.env.SIGNALSTACK_CORS_ORIGINS;
  const list = raw
    ? raw
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean)
    : defaultCorsOrigins;
  return new Set(list);
}

function escapeCsvCell(value: string | number | null): string {
  const raw = value === null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, "\"\"")}"`;
  }
  return safe;
}

function opportunitiesToCsv(opportunities: Opportunity[]): string {
  const headers = [
    "id",
    "title",
    "customer",
    "problem",
    "status",
    "score",
    "impact",
    "confidence",
    "effort",
    "reach",
    "owner",
    "dueDate",
    "tags",
    "updatedAt"
  ];
  const rows = opportunities.map((item) =>
    [
      item.id,
      item.title,
      item.customer,
      item.problem,
      item.status,
      item.score,
      item.impact,
      item.confidence,
      item.effort,
      item.reach,
      item.owner,
      item.dueDate,
      item.tags.join("; "),
      item.updatedAt
    ]
      .map(escapeCsvCell)
      .join(",")
  );
  return [headers.join(","), ...rows].join("\n") + "\n";
}

const activityQuery = z.strictObject({
  before: z.string().min(1).max(128).optional(),
  type: z.enum(activityTypes).optional()
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(8)
});

const createOpportunitySchema = z.object({
  title: z.string().min(3).max(120),
  customer: z.string().min(2).max(120),
  problem: z.string().min(10).max(500),
  impact: z.coerce.number().int().min(1000).max(5000000),
  confidence: z.coerce.number().int().min(1).max(100),
  effort: z.enum(effortLevels),
  reach: z.enum(reachLevels),
  owner: z.string().min(2).max(80),
  dueDate: z.string().nullable().optional(),
  tags: z.array(z.string().min(1).max(30)).max(6)
});

const updateOpportunitySchema = createOpportunitySchema.partial().extend({
  status: z.enum(statusOrder).optional()
});

type AuthedRequest = Request & { user?: User };

export function createApp({ db, clientDist }: { db: SignalStackDb; clientDist?: string }) {
  const app = express();

  app.use(express.json());
  app.use(cookieParser());
  const allowedOrigins = configuredCorsOrigins();
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true
    })
  );

  function setSessionCookie(res: Response, token: string, expiresAt: Date) {
    res.cookie(sessionCookie, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.SIGNALSTACK_COOKIE_SECURE === "true",
      expires: expiresAt,
      path: "/"
    });
  }

  function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
    const token = req.cookies?.[sessionCookie] as string | undefined;
    if (!token) {
      res.status(401).json({ error: "Not signed in" });
      return;
    }

    const user = findUserBySession(db, token);
    if (!user) {
      res.clearCookie(sessionCookie, { path: "/" });
      res.status(401).json({ error: "Session expired" });
      return;
    }

    req.user = user;
    next();
  }

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "signalstack" });
  });

  app.post("/api/auth/login", (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Email and password are required" });
      return;
    }

    const userRow = findUserByEmail(db, parsed.data.email.toLowerCase());
    if (!userRow || !bcrypt.compareSync(parsed.data.password, userRow.password_hash)) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    const session = createSession(db, userRow.id);
    setSessionCookie(res, session.token, session.expiresAt);
    res.json({ user: mapUser(userRow) });
  });

  app.post("/api/auth/register", (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Name, valid email, and 8 character password are required" });
      return;
    }

    const existing = findUserByEmail(db, parsed.data.email.toLowerCase());
    if (existing) {
      res.status(409).json({ error: "An account with this email already exists" });
      return;
    }

    const user = createUser(db, {
      name: parsed.data.name,
      email: parsed.data.email.toLowerCase(),
      passwordHash: bcrypt.hashSync(parsed.data.password, 10)
    });
    const session = createSession(db, user.id);
    setSessionCookie(res, session.token, session.expiresAt);
    res.status(201).json({ user });
  });

  app.post("/api/auth/logout", (req, res) => {
    const token = req.cookies?.[sessionCookie] as string | undefined;
    if (token) {
      deleteSession(db, token);
    }
    res.clearCookie(sessionCookie, { path: "/" });
    res.status(204).send();
  });

  app.get("/api/auth/me", requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  app.get("/api/dashboard", requireAuth, (req: AuthedRequest, res) => {
    const query = typeof req.query.query === "string" ? req.query.query : undefined;
    const rawStatus = typeof req.query.status === "string" ? req.query.status : undefined;
    const status = statusOrder.includes(rawStatus as OpportunityStatus) ? (rawStatus as OpportunityStatus) : undefined;
    const opportunities = listOpportunities(db, { query, status });

    res.json({
      user: req.user,
      metrics: getMetrics(opportunities, db),
      pipeline: getPipeline(opportunities),
      opportunities,
      activities: listActivities(db),
      experiments: listExperiments(db),
      recommendation: getRecommendation(opportunities)
    });
  });

  app.get("/api/activities", requireAuth, (req, res) => {
    const query = activityQuery.safeParse(req.query);
    if (!query.success) {
      res.status(400).json({ error: "Choose an activity type and a valid page cursor." });
      return;
    }
    const page = activityPage(db, query.data);
    if (!page) {
      res.status(404).json({ error: "This page is no longer available. Return to the latest activity." });
      return;
    }
    res.json(page);
  });

  app.get("/api/opportunities", requireAuth, (req, res) => {
    const query = typeof req.query.query === "string" ? req.query.query : undefined;
    const rawStatus = typeof req.query.status === "string" ? req.query.status : undefined;
    const status = statusOrder.includes(rawStatus as OpportunityStatus) ? (rawStatus as OpportunityStatus) : undefined;
    res.json({ opportunities: listOpportunities(db, { query, status }) });
  });

  app.get("/api/opportunities/export", requireAuth, (req, res) => {
    const format = typeof req.query.format === "string" ? req.query.format.toLowerCase() : "json";
    if (format !== "csv" && format !== "json") {
      res.status(400).json({ error: "Export format must be csv or json" });
      return;
    }

    const query = typeof req.query.query === "string" ? req.query.query : undefined;
    const rawStatus = typeof req.query.status === "string" ? req.query.status : undefined;
    const status = statusOrder.includes(rawStatus as OpportunityStatus) ? (rawStatus as OpportunityStatus) : undefined;
    const opportunities = listOpportunities(db, { query, status });

    if (format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="signalstack-opportunities.csv"');
      res.send(opportunitiesToCsv(opportunities));
      return;
    }

    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="signalstack-opportunities.json"');
    res.send(JSON.stringify({ exportedAt: new Date().toISOString(), count: opportunities.length, opportunities }, null, 2));
  });

  app.post("/api/opportunities", requireAuth, (req: AuthedRequest, res) => {
    const parsed = createOpportunitySchema.safeParse(req.body);
    if (!parsed.success || !req.user) {
      res.status(400).json({ error: "Opportunity fields are incomplete or invalid" });
      return;
    }

    const opportunity = createOpportunity(db, parsed.data, req.user);
    res.status(201).json({ opportunity });
  });

  app.patch("/api/opportunities/:id", requireAuth, (req: AuthedRequest, res) => {
    const parsed = updateOpportunitySchema.safeParse(req.body);
    if (!parsed.success || !req.user) {
      res.status(400).json({ error: "Opportunity update is invalid" });
      return;
    }

    const opportunity = updateOpportunity(db, req.params.id, parsed.data, req.user);
    if (!opportunity) {
      res.status(404).json({ error: "Opportunity not found" });
      return;
    }

    res.json({ opportunity });
  });

  app.delete("/api/opportunities/:id", requireAuth, (req: AuthedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: "Not signed in" });
      return;
    }

    const deleted = deleteOpportunity(db, req.params.id, req.user);
    if (!deleted) {
      res.status(404).json({ error: "Opportunity not found" });
      return;
    }

    res.status(204).send();
  });

  const staticDir = clientDist ?? path.resolve(process.cwd(), "dist", "client");
  if (fs.existsSync(staticDir)) {
    app.use(express.static(staticDir));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api")) {
        next();
        return;
      }
      res.sendFile(path.join(staticDir, "index.html"));
    });
  }

  return app;
}

