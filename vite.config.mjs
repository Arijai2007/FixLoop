import tailwind from "@tailwindcss/vite";
const release =
  process.env.VERCEL_GIT_COMMIT_SHA || process.env.RENDER_GIT_COMMIT || "";
export default {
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
