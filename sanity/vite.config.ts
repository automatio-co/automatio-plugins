import { defineConfig } from "vite"

export default defineConfig({
  build: {
    lib: { entry: "src/index.tsx", formats: ["es"], fileName: "index" },
    minify: false,
    rollupOptions: { external: ["react", "react/jsx-runtime", "sanity"] },
  },
})
