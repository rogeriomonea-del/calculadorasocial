/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  // Pacotes que exportam ESM por módulo: o Next transpila e o tree-shaking mantém só o que é importado.
  transpilePackages: ["echarts", "zrender"],
};

export default nextConfig;
