import type { NextConfig } from "next";
import { BASE_PATH } from "./lib/site";

const nextConfig: NextConfig = {
  // Served at open-theory.org/platform (see lib/site.ts). Locally: http://localhost:3000/platform.
  basePath: BASE_PATH,
  // Hide the dev-only "N" route indicator; compile and runtime errors still show.
  devIndicators: false,
};

export default nextConfig;
