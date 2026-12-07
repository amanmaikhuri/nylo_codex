import { defineConfig, loadEnv } from "vite";

function siteOrigin(value) {
  try {
    if (!String(value || "").trim()) return "http://localhost:5173";
    const candidate = String(value).trim();
    return new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(candidate) ? candidate : `https://${candidate}`).origin;
  } catch {
    return "http://localhost:5173";
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const origin = siteOrigin(env.PUBLIC_SITE_URL || env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL);
  const configuredApiPort = Number(env.PORT || process.env.PORT || 4000);
  const apiPort = Number.isInteger(configuredApiPort) && configuredApiPort > 0 && configuredApiPort <= 65535 ? configuredApiPort : 4000;

  return {
    plugins: [{
      name: "nylo-social-metadata",
      transformIndexHtml(html) {
        return html
          .replaceAll("%%NYLO_SITE_URL%%", origin)
          .replaceAll("%%NYLO_OG_IMAGE_URL%%", `${origin}/nylo-og.png`);
      }
    }],
    server: {
      proxy: {
        "/api": { target: `http://127.0.0.1:${apiPort}`, changeOrigin: true }
      }
    }
  };
});
