import { routes, type VercelConfig } from "@vercel/config/v1";
const api = process.env.RENDER_API_ORIGIN?.replace(/\/$/, "") || "";
if (api && !/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(api)) {
  throw new Error("Set RENDER_API_ORIGIN to the deployed Render HTTPS origin.");
}
export const config: VercelConfig = {
  framework: "vite",
  buildCommand: api ? "npm run build" : "VITE_SANDBOX=true npm run build",
  outputDirectory: "dist",
  rewrites: api ? [routes.rewrite("/api/:path*", api + "/api/:path*")] : [],
  headers: ["/", "/index.html", "/release.json", "/api/:path*"].map((path) => ({
    source: path,
    headers: [{ key: "Cache-Control", value: "private, no-store" }],
  })),
};
