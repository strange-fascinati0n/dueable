import type { NextConfig } from "next"

// R2 S3 endpoint (e.g. https://<account>.r2.cloudflarestorage.com). Presigned upload/download/preview
// URLs point here, so the CSP must allow it for img/frame/connect.
const r2 = process.env.S3_ENDPOINT ? new URL(process.env.S3_ENDPOINT).origin : ""
const isDev = process.env.NODE_ENV !== "production"

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://vercel.live`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://lh3.googleusercontent.com ${r2}`.trim(),
  "font-src 'self' data:",
  `connect-src 'self' ${r2} https://vercel.live wss://ws-us3.pusher.com`.trim(),
  `frame-src 'self' ${r2} https://vercel.live`.trim(),
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ")

const nextConfig: NextConfig = {
  // The whole app is signed-in, per-user data: render on each request (see docs/decisions.md).
  cacheComponents: false,
  typedRoutes: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "lh3.googleusercontent.com" }],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
          },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ]
  },
}

export default nextConfig
