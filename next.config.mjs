/** @type {import('next').NextConfig} */
const config = {
  distDir: ".next-identidad",
  cleanDistDir: false,
  output: process.env.NEXT_STANDALONE === "1" ? "standalone" : undefined,
  poweredByHeader: false,
  experimental: { cpus: 1, serverActions: { bodySizeLimit: "6mb" } },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ] }, {
      source: "/ruta-cobros/index.html",
      headers: [{key:"X-Frame-Options",value:"SAMEORIGIN"}],
    }];
  },
};
export default config;
