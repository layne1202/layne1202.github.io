import type { NextConfig } from 'next';

const isStaticPagesExport = process.env.STATIC_EXPORT === '1';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(isStaticPagesExport
    ? {
        output: 'export',
        basePath: '/resume',
        trailingSlash: true,
        images: {
          unoptimized: true,
        },
      }
    : {}),
};

export default nextConfig;
