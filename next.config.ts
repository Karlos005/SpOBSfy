import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O Spotify só aceita o IP loopback 127.0.0.1 como redirect URI, por isso
  // o servidor de desenvolvimento tem de aceitar pedidos vindos desse host.
  allowedDevOrigins: ["127.0.0.1"],
  // Esconde a bolinha "N" do Next.js que aparece no canto em desenvolvimento
  // (apareceria por cima do widget no OBS).
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
