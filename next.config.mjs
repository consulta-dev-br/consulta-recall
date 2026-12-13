/** @type {import('next').NextConfig} */
const isProduction = process.env.NODE_ENV === "production";
const developmentOrigins = ["127.0.0.1", process.env.DEV_NETWORK_HOST].filter(Boolean);
const capApiEndpoint = process.env.NEXT_PUBLIC_CAP_API_ENDPOINT?.trim() || "https://cap.consulta.dev.br";
const capOrigin = new URL(capApiEndpoint).origin;
const umamiHostUrl = process.env.NEXT_PUBLIC_UMAMI_HOST_URL?.trim() || "https://analytics.consulta.dev.br";
const umamiOrigin = new URL(umamiHostUrl).origin;
const autofillApiBaseUrl = process.env.AUTOFILL_API_BASE_URL?.trim() || "https://consulta.dev.br";
const autofillApiOrigin = new URL(autofillApiBaseUrl).origin;
const autofillCdnOrigin = "https://cdn.consulta.dev.br";
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' ${umamiOrigin} ${autofillCdnOrigin} https://sdk.mercadopago.com https://http2.mlstatic.com https://*.mercadopago.com${isProduction ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline' https://http2.mlstatic.com",
  `img-src 'self' data: blob: ${capOrigin} https://cap.agende.ee https://http2.mlstatic.com https://*.mercadopago.com https://*.mlstatic.com`,
  "font-src 'self' data: https://http2.mlstatic.com",
  `connect-src 'self' ${umamiOrigin} ${capOrigin} ${autofillApiOrigin} ${autofillCdnOrigin} https://api.github.com https://api.mercadopago.com https://*.mercadopago.com https://*.mlstatic.com`,
  `frame-src 'self' https://embed.consulta.dev.br ${capOrigin} https://*.mercadopago.com https://mercadopago.com`,
  "media-src 'self' blob:",
  `worker-src 'self' blob: ${autofillCdnOrigin}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://*.mercadopago.com",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self \"https://embed.consulta.dev.br\"), microphone=(), geolocation=(), payment=*, usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
  ...(isProduction ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }] : []),
];

const nextConfig = {
  output: "standalone",
  // recall.consulta.dev.br é independente (igual ao Autofill): na raiz do
  // subdomínio, /marcas e /modelos são paginas SEO servidas de /recall/*.
  // A API (/api/v1/recall/*) nao e reescrita.
  async rewrites() {
    return [
      { source: "/marcas/:path*", has: [{ type: "host", value: "recall.consulta.dev.br" }], destination: "/recall/marcas/:path*" },
      { source: "/marcas", has: [{ type: "host", value: "recall.consulta.dev.br" }], destination: "/recall/marcas" },
      { source: "/modelos/:path*", has: [{ type: "host", value: "recall.consulta.dev.br" }], destination: "/recall/modelos/:path*" },
      { source: "/modelos", has: [{ type: "host", value: "recall.consulta.dev.br" }], destination: "/recall/modelos" },
      { source: "/developers", has: [{ type: "host", value: "recall.consulta.dev.br" }], destination: "/recall/api-docs" },
      { source: "/developers/:path*", has: [{ type: "host", value: "recall.consulta.dev.br" }], destination: "/recall/api-docs/:path*" },
    ];
  },
  reactStrictMode: true,
  poweredByHeader: false,
  // Permite HMR e recursos quando o servidor é acessado por outro dispositivo
  // na rede local durante o desenvolvimento.
  allowedDevOrigins: developmentOrigins,
  async headers() {
    return [
      // /v1 is the independently secured, project-specific Autofill shell.
      // Its route handler must be able to omit X-Frame-Options and supply its
      // own frame-ancestors CSP from the stored project configuration.
      { source: "/((?!v1/?$).*)", headers: securityHeaders },
      { source: "/auth", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }] },
      { source: "/dashboard/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }] },
      { source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }] },
      { source: "/api/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }] },
    ];
  },
};

export default nextConfig;
