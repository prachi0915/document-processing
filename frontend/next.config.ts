import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
    // Allow cross-origin requests to backend during development
    async rewrites() {
        return [
            {
                source: '/api/graphql/:path*',
                destination: 'http://localhost:8000/graphql/:path*',
            },
        ];
    },
    // Fabric.js uses canvas which is Node-incompatible; exclude from SSR
    webpack(config) {
        config.externals = [...(config.externals || []), { canvas: 'canvas' }];
        return config;
    },
};

export default nextConfig;
