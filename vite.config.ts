import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { handleMentor } from "./server/mentor";

// Mounts the server-only /api/mentor endpoint on both `vite` (dev) and `vite preview`.
function mentorApi(): Plugin {
  // Must return void: a function returned from configureServer is treated by Vite as a post-middleware hook.
  const mount = (server: { middlewares: { use: (path: string, fn: any) => unknown } }): void => {
    server.middlewares.use("/api/mentor", (req: any, res: any) => {
      handleMentor(req, res);
    });
  };
  return { name: "quantlab-mentor-api", configureServer: mount, configurePreviewServer: mount };
}

export default defineConfig({
  plugins: [react(), mentorApi()],
  server: { port: 5178 },
  preview: { port: 5178 },
});
