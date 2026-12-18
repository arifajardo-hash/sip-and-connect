import type { NextConfig } from "next";

// No basePath / assetPrefix: Webflow Cloud sets the mount path at build time.
const nextConfig: NextConfig = {};

export default nextConfig;

import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
initOpenNextCloudflareForDev();
