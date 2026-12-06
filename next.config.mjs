const nextConfig = {
  reactStrictMode: true,
  // Image production chỉ cần server Next và các dependency đã được tracing.
  output: 'standalone',
  // Kiểm build production riêng để không ghi đè cache của giao diện đang mở ở chế độ dev.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  async redirects() {
    return [
      { source: '/', destination: '/app', permanent: false },
      { source: '/sign-up', destination: '/app/sign-up', permanent: false },
    ];
  },
  async headers() {
    return [{ source: '/app/invitations/:id', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] }];
  }
}

export default nextConfig
