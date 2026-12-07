import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import sanitizeHtml from "sanitize-html";

const PORT = Number(process.env.PORT || 4000);
const MONGODB_URI = process.env.MONGODB_URI;
const JWT_SECRET = process.env.JWT_SECRET;
const ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const configuredProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
const RUNNING_ON_VERCEL = Boolean(process.env.VERCEL || process.env.VERCEL_URL || process.env.VERCEL_ENV);
const TRUST_PROXY_HOPS = RUNNING_ON_VERCEL ? Math.max(1, configuredProxyHops) : Math.max(0, configuredProxyHops);
const SESSION_COOKIE = "nylo_session";
const COOKIE_AGE = 7 * 24 * 60 * 60 * 1000;

function validateRuntimeConfig() {
  const missing = ["MONGODB_URI", "JWT_SECRET", "ADMIN_EMAIL", "ADMIN_PASSWORD"].filter(key => !String(process.env[key] || "").trim());
  if (missing.length) throw Object.assign(new Error("Nylo is missing server environment variables: " + missing.join(", ") + ". Add them in Vercel Project Settings and redeploy."), { statusCode: 503, isConfigurationError: true });
  if (!/^mongodb(?:\+srv)?:\/\//i.test(MONGODB_URI)) throw Object.assign(new Error("MONGODB_URI must be a valid MongoDB connection URI."), { statusCode: 503, isConfigurationError: true });
  if (Buffer.byteLength(JWT_SECRET, "utf8") < 32) throw Object.assign(new Error("JWT_SECRET must be at least 32 bytes."), { statusCode: 503, isConfigurationError: true });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ADMIN_EMAIL)) throw Object.assign(new Error("ADMIN_EMAIL must be a valid email address."), { statusCode: 503, isConfigurationError: true });
  if (Buffer.byteLength(ADMIN_PASSWORD, "utf8") < 12 || Buffer.byteLength(ADMIN_PASSWORD, "utf8") > 72) throw Object.assign(new Error("ADMIN_PASSWORD must be between 12 and 72 bytes."), { statusCode: 503, isConfigurationError: true });
  if (ADMIN_PASSWORD === JWT_SECRET) throw Object.assign(new Error("ADMIN_PASSWORD and JWT_SECRET must be different."), { statusCode: 503, isConfigurationError: true });
}

const userSchema = new mongoose.Schema({
  name: { type: String, trim: true, maxlength: 60, default: "" },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ["user", "admin"], default: "user", required: true }
}, { timestamps: true });

const articleSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 180 },
  excerpt: { type: String, required: true, trim: true, maxlength: 320 },
  bodyHtml: { type: String, required: true, maxlength: 120000 },
  category: { type: String, trim: true, maxlength: 50, default: "Reflection" },
  tags: { type: [String], default: [] },
  status: { type: String, enum: ["draft", "published"], default: "draft", required: true },
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: "NyloUser", required: true },
  publishedAt: { type: Date, default: null }
}, { timestamps: true });

const User = mongoose.model("NyloUser", userSchema);
const Article = mongoose.model("NyloArticle", articleSchema);
const userDataSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "NyloUser", required: true, unique: true },
  payload: { type: mongoose.Schema.Types.Mixed, required: true, default: {} }
}, { timestamps: true });
const UserData = mongoose.model("NyloUserData", userDataSchema);
const activitySessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "NyloUser", required: true, index: true },
  activityId: { type: String, required: true, maxlength: 40 },
  title: { type: String, required: true, maxlength: 120 },
  startedAt: { type: Date, required: true },
  requiredSeconds: { type: Number, required: true, min: 60, max: 600 },
  expiresAt: { type: Date, required: true },
  completedAt: { type: Date, default: null },
  feeling: { type: String, maxlength: 300, default: "" }
}, { timestamps: true });
activitySessionSchema.index({ userId: 1, startedAt: -1 });
activitySessionSchema.index({ userId: 1 }, { unique: true, partialFilterExpression: { completedAt: null } });
const ActivitySession = mongoose.model("NyloActivitySession", activitySessionSchema);
const activities = {
  breath: { title: "A breathing pause", minutes: 2 },
  notice: { title: "Notice what is here", minutes: 1 },
  walk: { title: "Step outside", minutes: 10 },
  stretch: { title: "Unfold and stretch", minutes: 5 },
  thanks: { title: "One thing to keep", minutes: 3 },
  write: { title: "Clear a little space", minutes: 5 },
  screen: { title: "A screen-free moment", minutes: 10 },
  wind: { title: "A softer landing", minutes: 5 }
};

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", TRUST_PROXY_HOPS > 0 ? TRUST_PROXY_HOPS : false);
const origins = String(process.env.CLIENT_ORIGIN || "http://localhost:5173").split(",").map(x => {
  try { return new URL(x.trim()).origin; } catch { return ""; }
}).filter(Boolean);
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || origins.includes(origin)) return callback(null, true);
    return callback(null, false);
  },
  credentials: true
}));
app.use(express.json({ limit: "400kb" }));
app.use(cookieParser());
function isSameOrigin(origin, req) {
  try {
    const parsed = new URL(origin);
    return parsed.host === req.get("host") && parsed.protocol === `${req.protocol}:`;
  } catch { return false; }
}
app.use((req, res, next) => {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) return next();
  const origin = req.get("origin");
  if (origin && !origins.includes(origin) && !isSameOrigin(origin, req)) return res.status(403).json({ error: "This request origin is not allowed." });
  if (!origin) return res.status(403).json({ error: "This request is missing its browser origin. Reload Nylo and try again." });
  return next();
});

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: "draft-7", legacyHeaders: false });
const publicRouter = express.Router();

function sessionOptions() {
  return { httpOnly: true, secure: RUNNING_ON_VERCEL || process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: COOKIE_AGE };
}
function publicUser(user) {
  return { id: String(user._id), name: user.name, email: user.email, role: user.role };
}
function setSession(res, user) {
  const token = jwt.sign({ sub: String(user._id) }, JWT_SECRET, { expiresIn: "7d", issuer: "nylo-api", audience: "nylo-web" });
  res.cookie(SESSION_COOKIE, token, sessionOptions());
}
function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}
function safeSlug(value) {
  return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 170);
}
function sanitizeBody(value) {
  return sanitizeHtml(String(value || ""), {
    allowedTags: ["p", "div", "br", "h2", "h3", "h4", "ul", "ol", "li", "strong", "b", "em", "i", "blockquote", "a", "hr", "pre", "code"],
    allowedAttributes: { a: ["href", "target", "rel"] },
    allowedSchemes: ["http", "https", "mailto"],
    transformTags: { a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer" }) }
  }).trim();
}
function plainText(html) {
  return String(html || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}
function articleDto(item, full = false) {
  const out = {
    id: String(item._id), title: item.title, slug: item.slug, excerpt: item.excerpt,
    category: item.category, tags: item.tags, status: item.status,
    publishedAt: item.publishedAt, updatedAt: item.updatedAt
  };
  if (full) out.bodyHtml = sanitizeBody(item.bodyHtml);
  return out;
}
async function requireAuth(req, res, next) {
  try {
    const token = req.cookies[SESSION_COOKIE];
    if (!token) return res.status(401).json({ error: "Sign in to continue." });
    const claims = jwt.verify(token, JWT_SECRET, { issuer: "nylo-api", audience: "nylo-web" });
    const user = await User.findById(claims.sub);
    if (!user) return res.status(401).json({ error: "Your session has expired. Sign in again." });
    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ error: "Your session has expired. Sign in again." });
  }
}
function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") return res.status(403).json({ error: "Admin access is required." });
  return next();
}

app.get("/api/health", (_req, res) => res.json({ status: "ok", database: mongoose.connection.readyState === 1 ? "connected" : "idle" }));

let databaseReady = null;
let starterArticlesReady = null;
async function initializeDatabase() {
  validateRuntimeConfig();
  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 10000, maxPoolSize: 5, minPoolSize: 0 });
  }
  let admin = await User.findOne({ email: ADMIN_EMAIL }).select("+passwordHash");
  if (!admin) {
    try {
      admin = await User.create({ name: "Nylo editor", email: ADMIN_EMAIL, passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12), role: "admin" });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      admin = await User.findOne({ email: ADMIN_EMAIL }).select("+passwordHash");
      if (!admin) throw error;
    }
  } else {
    let changed = false;
    if (admin.role !== "admin") { admin.role = "admin"; changed = true; }
    if (!(await bcrypt.compare(ADMIN_PASSWORD, admin.passwordHash))) { admin.passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12); changed = true; }
    if (!admin.name) { admin.name = "Nylo editor"; changed = true; }
    if (changed) await admin.save();
  }
}
async function seedStarterArticles() {
  const admin = await User.findOne({ email: ADMIN_EMAIL }).select("_id");
  if (!admin) throw new Error("Nylo editor account is unavailable.");
  await Promise.all(starterArticles.map(async article => {
    try {
      await Article.updateOne({ slug: article.slug }, { $setOnInsert: { ...article, status: "published", tags: ["Nylo", article.category], authorId: admin._id, publishedAt: new Date() } }, { upsert: true });
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }
  }));
}
function ensureDatabase(_req, _res, next) {
  if (databaseReady && mongoose.connection.readyState !== 1) { databaseReady = null; starterArticlesReady = null; }
  if (!databaseReady) databaseReady = initializeDatabase().catch(error => { databaseReady = null; throw error; });
  databaseReady.then(() => next(), next);
}
function ensureStarterArticles(_req, _res, next) {
  if (!starterArticlesReady) starterArticlesReady = seedStarterArticles().catch(error => { starterArticlesReady = null; throw error; });
  starterArticlesReady.then(() => next(), next);
}
app.use("/api", ensureDatabase);

publicRouter.post("/register", authLimiter, async (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || "");
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Enter a valid email address." });
    const passwordBytes = Buffer.byteLength(password, "utf8");
    if (passwordBytes < 12 || passwordBytes > 72) return res.status(400).json({ error: "Use a password between 12 and 72 bytes." });
    if (name.length > 60) return res.status(400).json({ error: "Name must be 60 characters or fewer." });
    const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 12), role: "user" });
    setSession(res, user);
    return res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ error: "An account with that email already exists." });
    return next(error);
  }
});

publicRouter.post("/login", authLimiter, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || "");
    if (Buffer.byteLength(password, "utf8") > 72) return res.status(401).json({ error: "Email or password did not match." });
    const user = await User.findOne({ email }).select("+passwordHash");
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ error: "Email or password did not match." });
    setSession(res, user);
    return res.json({ user: publicUser(user) });
  } catch (error) { return next(error); }
});

publicRouter.post("/logout", (_req, res) => {
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" });
  return res.json({ ok: true });
});

publicRouter.get("/me", requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));
app.use("/api/auth", publicRouter);

function cleanUserPayload(input) {
  const source = input && typeof input === "object" ? input : {};
  const dateOk = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const text = (value, max) => String(value || "").slice(0, max);
  const checkIns = Array.isArray(source.checkIns) ? source.checkIns.slice(-365).filter(x => x && typeof x === "object" && !Array.isArray(x)).map(x => ({
    id: text(x.id, 100), date: dateOk(x.date) ? x.date : "",
    mood: Math.max(1, Math.min(10, Number(x.mood) || 1)),
    energy: Math.max(1, Math.min(10, Number(x.energy) || 1)),
    stress: Math.max(1, Math.min(10, Number(x.stress) || 1)),
    sleepQuality: Math.max(1, Math.min(5, Number(x.sleepQuality) || 1)),
    sleepHours: Math.max(0, Math.min(24, Number(x.sleepHours) || 0)),
    emotions: Array.isArray(x.emotions) ? x.emotions.slice(0, 12).map(v => text(v, 30)) : [],
    context: text(x.context, 1000), gratitude: text(x.gratitude, 300),
    createdAt: text(x.createdAt, 40)
  })).filter(x => x.id && x.date) : [];
  const journalEntries = Array.isArray(source.journalEntries) ? source.journalEntries.slice(0, 300).filter(x => x && typeof x === "object" && !Array.isArray(x)).map(x => ({
    id: text(x.id, 100), title: text(x.title, 100), content: text(x.content, 10000),
    tags: Array.isArray(x.tags) ? x.tags.slice(0, 8).map(v => text(v, 30)) : [],
    createdAt: text(x.createdAt, 40), updatedAt: text(x.updatedAt, 40)
  })).filter(x => x.id && (x.title || x.content)) : [];
  const weeklyReflections = Array.isArray(source.weeklyReflections) ? source.weeklyReflections.slice(0, 52).filter(x => x && typeof x === "object" && !Array.isArray(x)).map(x => ({
    weekStart: dateOk(x.weekStart) ? x.weekStart : "", wentWell: text(x.wentWell, 1000),
    challenged: text(x.challenged, 1000), helped: text(x.helped, 1000),
    nextWeek: text(x.nextWeek, 1000), updatedAt: text(x.updatedAt, 40)
  })).filter(x => x.weekStart) : [];
  const p = source.preferences && typeof source.preferences === "object" ? source.preferences : {};
  const preferences = {
    name: text(p.name, 50), wellnessGoal: text(p.wellnessGoal, 80),
    reminderEnabled: Boolean(p.reminderEnabled),
    reminderTime: /^\d{2}:\d{2}$/.test(String(p.reminderTime || "")) ? p.reminderTime : "20:00"
  };
  // Activity history is written only by the server-timed completion endpoints.
  const payload = { checkIns, journalEntries, activityLogs: [], weeklyReflections, preferences };
  if (JSON.stringify(payload).length > 350000) throw new Error("Your saved data is larger than the allowed size.");
  return payload;
}

app.get("/api/me/data", requireAuth, async (req, res, next) => {
  try {
    const [record, sessions] = await Promise.all([
      UserData.findOne({ userId: req.user._id }).lean(),
      ActivitySession.find({ userId: req.user._id, completedAt: { $ne: null } }).sort({ completedAt: -1 }).limit(1000).lean()
    ]);
    const activityLogs = sessions.map(x => ({ id: String(x._id), activityId: x.activityId, activityTitle: x.title, completedAt: x.completedAt.toISOString(), feeling: x.feeling || "" }));
    return res.json({ data: record ? { ...record.payload, activityLogs } : null });
  } catch (error) { return next(error); }
});

app.put("/api/me/data", requireAuth, async (req, res, next) => {
  try {
    const payload = cleanUserPayload(req.body?.data);
    const record = await UserData.findOneAndUpdate(
      { userId: req.user._id },
      { $set: { payload } },
      { upsert: true, new: true, runValidators: true }
    );
    return res.json({ ok: true, updatedAt: record.updatedAt });
  } catch (error) {
    if (error.message === "Your saved data is larger than the allowed size.") return res.status(413).json({ error: error.message });
    return next(error);
  }
});

app.delete("/api/me/data", requireAuth, async (req, res, next) => {
  try {
    await Promise.all([UserData.deleteOne({ userId: req.user._id }), ActivitySession.deleteMany({ userId: req.user._id })]);
    return res.json({ ok: true });
  } catch (error) { return next(error); }
});

app.get("/api/me/activities/active", requireAuth, async (req, res, next) => {
  try {
    const session = await ActivitySession.findOne({ userId: req.user._id, completedAt: null, expiresAt: { $gt: new Date() } }).sort({ startedAt: -1 }).lean();
    return res.json({ session: session ? { id: String(session._id), activityId: session.activityId, title: session.title, startedAt: session.startedAt, requiredSeconds: session.requiredSeconds, expiresAt: session.expiresAt } : null });
  } catch (error) { return next(error); }
});

app.post("/api/me/activities/:activityId/start", requireAuth, async (req, res, next) => {
  try {
    const activity = Object.hasOwn(activities, req.params.activityId) ? activities[req.params.activityId] : null;
    if (!activity) return res.status(404).json({ error: "That activity is not available." });
    const now = new Date();
    await ActivitySession.deleteMany({ userId: req.user._id, completedAt: null, expiresAt: { $lte: now } });
    const existing = await ActivitySession.findOne({ userId: req.user._id, completedAt: null, expiresAt: { $gt: now } }).sort({ startedAt: -1 }).lean();
    if (existing) return res.status(409).json({ error: "Finish or resume your current activity before starting another one.", session: { id: String(existing._id), activityId: existing.activityId, title: existing.title, startedAt: existing.startedAt, requiredSeconds: existing.requiredSeconds, expiresAt: existing.expiresAt } });
    const requiredSeconds = activity.minutes * 60;
    const session = await ActivitySession.create({ userId: req.user._id, activityId: req.params.activityId, title: activity.title, startedAt: now, requiredSeconds, expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000) });
    return res.status(201).json({ session: { id: String(session._id), activityId: session.activityId, title: session.title, startedAt: session.startedAt, requiredSeconds: session.requiredSeconds, expiresAt: session.expiresAt } });
  } catch (error) {
    if (error?.code === 11000) {
      const existing = await ActivitySession.findOne({ userId: req.user._id, completedAt: null, expiresAt: { $gt: new Date() } }).sort({ startedAt: -1 }).lean();
      if (existing) return res.status(409).json({ error: "Finish or resume your current activity before starting another one.", session: { id: String(existing._id), activityId: existing.activityId, title: existing.title, startedAt: existing.startedAt, requiredSeconds: existing.requiredSeconds, expiresAt: existing.expiresAt } });
    }
    return next(error);
  }
});

app.post("/api/me/activities/:activityId/complete", requireAuth, async (req, res, next) => {
  try {
    if (req.body?.confirmCompleted !== true) return res.status(400).json({ error: "Confirm that you completed the activity to record it." });
    const sessionId = String(req.body?.sessionId || "");
    if (!mongoose.isValidObjectId(sessionId)) return res.status(400).json({ error: "Start this activity before marking it complete." });
    const session = await ActivitySession.findOne({ _id: sessionId, userId: req.user._id, activityId: req.params.activityId, completedAt: null });
    if (!session) return res.status(404).json({ error: "This activity session is no longer available. Start it again to continue." });
    const now = new Date();
    if (session.expiresAt <= now) return res.status(410).json({ error: "This activity session expired. Start again when you’re ready." });
    const eligibleAt = new Date(now.getTime() - session.requiredSeconds * 1000);
    if (session.startedAt > eligibleAt) return res.status(409).json({ error: "Give this activity its full time before recording completion." });
    const completed = await ActivitySession.findOneAndUpdate(
      { _id: session._id, userId: req.user._id, completedAt: null, expiresAt: { $gt: now }, startedAt: { $lte: eligibleAt } },
      { $set: { completedAt: now, feeling: String(req.body?.feeling || "").trim().slice(0, 300) } },
      { new: true }
    );
    if (!completed) return res.status(409).json({ error: "This activity was already recorded or is no longer active." });
    return res.json({ log: { id: String(completed._id), activityId: completed.activityId, activityTitle: completed.title, completedAt: completed.completedAt.toISOString(), feeling: completed.feeling || "" } });
  } catch (error) { return next(error); }
});


app.get("/api/articles", ensureStarterArticles, async (_req, res, next) => {
  try {
    const articles = await Article.find({ status: "published" }).sort({ publishedAt: -1 }).limit(50);
    return res.json({ articles: articles.map(x => articleDto(x)) });
  } catch (error) { return next(error); }
});

app.get("/api/articles/:slug", ensureStarterArticles, async (req, res, next) => {
  try {
    const article = await Article.findOne({ slug: req.params.slug, status: "published" });
    if (!article) return res.status(404).json({ error: "Article not found." });
    return res.json({ article: articleDto(article, true) });
  } catch (error) { return next(error); }
});

const adminRouter = express.Router();
adminRouter.use(requireAuth, requireAdmin, ensureStarterArticles);

adminRouter.get("/articles", async (_req, res, next) => {
  try {
    const articles = await Article.find().sort({ updatedAt: -1 }).limit(100);
    return res.json({ articles: articles.map(x => articleDto(x, true)) });
  } catch (error) { return next(error); }
});

adminRouter.post("/articles", async (req, res, next) => {
  try {
    const title = String(req.body?.title || "").trim();
    const bodyHtml = sanitizeBody(req.body?.bodyHtml);
    const excerpt = String(req.body?.excerpt || plainText(bodyHtml).slice(0, 260)).trim();
    const slug = safeSlug(req.body?.slug || title);
    const status = req.body?.status === "published" ? "published" : "draft";
    const category = String(req.body?.category || "Reflection").trim().slice(0, 50);
    const tags = Array.isArray(req.body?.tags) ? req.body.tags.map(x => String(x).trim().slice(0, 30)).filter(Boolean).slice(0, 8) : [];
    if (!title || title.length > 160 || !slug || !bodyHtml || bodyHtml.length > 120000 || !excerpt || excerpt.length > 320) return res.status(400).json({ error: "Add a title, excerpt, and article body within the length limits." });
    const article = await Article.create({ title, slug, excerpt, bodyHtml, category, tags, status, authorId: req.user._id, publishedAt: status === "published" ? new Date() : null });
    return res.status(201).json({ article: articleDto(article, true) });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ error: "That article URL is already in use. Choose another slug." });
    return next(error);
  }
});

adminRouter.put("/articles/:id", async (req, res, next) => {
  try {
    const article = await Article.findById(req.params.id);
    if (!article) return res.status(404).json({ error: "Article not found." });
    const title = String(req.body?.title || "").trim();
    const bodyHtml = sanitizeBody(req.body?.bodyHtml);
    const excerpt = String(req.body?.excerpt || plainText(bodyHtml).slice(0, 260)).trim();
    const slug = safeSlug(req.body?.slug || title);
    const status = req.body?.status === "published" ? "published" : "draft";
    if (!title || title.length > 160 || !slug || !bodyHtml || bodyHtml.length > 120000 || !excerpt || excerpt.length > 320) return res.status(400).json({ error: "Add a title, excerpt, and article body within the length limits." });
    article.title = title;
    article.slug = slug;
    article.excerpt = excerpt;
    article.bodyHtml = bodyHtml;
    article.category = String(req.body?.category || "Reflection").trim().slice(0, 50);
    article.tags = Array.isArray(req.body?.tags) ? req.body.tags.map(x => String(x).trim().slice(0, 30)).filter(Boolean).slice(0, 8) : [];
    article.status = status;
    article.publishedAt = status === "published" ? (article.publishedAt || new Date()) : null;
    await article.save();
    return res.json({ article: articleDto(article, true) });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ error: "That article URL is already in use. Choose another slug." });
    return next(error);
  }
});

adminRouter.delete("/articles/:id", async (req, res, next) => {
  try {
    const result = await Article.findByIdAndDelete(req.params.id);
    if (!result) return res.status(404).json({ error: "Article not found." });
    return res.json({ ok: true });
  } catch (error) { return next(error); }
});
app.use("/api/admin", adminRouter);

app.use((error, _req, res, _next) => {
  if (res.headersSent) return;
  if (error?.isConfigurationError) {
    console.error("Nylo API configuration error:", error.message);
    return res.status(503).json({ error: error.message, code: "NYLO_CONFIGURATION" });
  }
  if (error?.type === "entity.too.large") return res.status(413).json({ error: "That request is too large." });
  if (error?.type === "entity.parse.failed") return res.status(400).json({ error: "That request could not be read. Please try again." });
  const nestedNetworkCodes = [...(error?.reason?.servers?.values?.() || [])]
    .map(server => server.error?.cause?.code || server.error?.code)
    .filter(code => typeof code === "string" && /^[A-Z0-9_]+$/.test(code));
  const safeCode = error?.code && /^[A-Z0-9_]+$/.test(error.code) ? error.code : "";
  const diagnosticCodes = [...new Set([safeCode, ...nestedNetworkCodes])].filter(Boolean).slice(0, 4).join(",");
  console.error("Nylo API request failed:", error?.name || "Error", diagnosticCodes);
  if (mongoose.connection.readyState !== 1 && (error?.name?.includes("Mongo") || error?.name?.includes("Mongoose"))) {
    return res.status(503).json({ error: "Nylo couldn’t connect to its database. Check MongoDB network access and the server configuration, then try again." });
  }
  return res.status(500).json({ error: "The server could not complete that request. Please try again." });
});

const starterArticles = [
  { title: "A softer way to check in", slug: "a-softer-way-to-check-in", category: "Self-reflection", excerpt: "A check-in is a pause to notice, not a test to pass.", bodyHtml: "<p>A daily check-in does not need to explain your whole day. It can begin with one honest word, one number, or a moment of quiet.</p><h2>Start with what you notice</h2><p>Try asking: what is present for me right now? You might notice energy, a feeling, or something that has been taking up space. There is no correct answer.</p><blockquote>You do not have to turn a feeling into a plan before you are allowed to notice it.</blockquote><p>Keep the record small enough to return to. Over time, your notes can help you remember what you were experiencing, in your own words.</p>" },
  { title: "Patterns are invitations to get curious", slug: "patterns-are-invitations", category: "Understanding patterns", excerpt: "A repeated coincidence can be worth noticing without turning it into a rule.", bodyHtml: "<p>When two things appear together in your notes, it can be tempting to decide one caused the other. A personal journal can show what happened on the days you recorded; it cannot prove why.</p><h2>Try a curious question</h2><p>Instead of a conclusion, consider a question: what else was different that week? Was there enough information to compare? How might this look another month from now?</p><p>Use patterns as prompts for reflection, not predictions or labels. Your experience is more detailed than a chart.</p>" },
  { title: "Make room for one small pause", slug: "one-small-pause", category: "Gentle practices", excerpt: "A few unhurried breaths can create a small moment to notice what you need.", bodyHtml: "<p>If it feels comfortable, let your feet rest on the floor and soften your shoulders. Take a slow breath in and let it leave at its own pace.</p><p>There is no need to force a deep breath or keep a count. If focusing on breathing does not feel right, look around and name a few things you can see instead.</p><h2>Keep it yours</h2><p>You can stop whenever you want. This is a small pause, not a treatment or a promise about how you will feel afterward.</p>" }
];

export default app;

