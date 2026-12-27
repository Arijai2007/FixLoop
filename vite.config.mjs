if (process.env.VERCEL === "1" && !process.env.RENDER_API_ORIGIN) process.env.VITE_SANDBOX = "true";
import tailwind from "@tailwindcss/vite";
const release =
  process.env.VERCEL_GIT_COMMIT_SHA || process.env.RENDER_GIT_COMMIT || "";
export default {
  root: "frontend",
  envDir: "..",
  build: { outDir: "../dist", emptyOutDir: true },
  define: { "import.meta.env.FIXLOOP_RELEASE": JSON.stringify(release) },
  plugins: [
    tailwind(),
    {
      name: "release-info",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "release.json",
          source: JSON.stringify({ release }),
        });
      },
    },
  ],
};
