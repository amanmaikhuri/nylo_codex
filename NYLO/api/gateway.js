import app from "../server/index.js";

// Vercel's static API function routes to this endpoint. Restore the original
// API path after the rewrite so Express receives /api/auth/*, /api/me/*, etc.
export default function handler(req, res) {
  const incoming = new URL(req.url || "/api/gateway", `https://${req.headers.host || "nylo.invalid"}`);
  const forwardedPath = incoming.searchParams.get("__nylo_path");

  if (forwardedPath === null) {
    return res.status(400).json({ error: "The API route is missing its path." });
  }

  incoming.searchParams.delete("__nylo_path");
  const apiPath = forwardedPath ? `/api/${forwardedPath.replace(/^\/+/, "")}` : "/api";
  req.url = `${apiPath}${incoming.search}`;
  return app(req, res);
}
