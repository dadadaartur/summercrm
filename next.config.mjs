export default {
  devIndicators: false,
  experimental: { serverActions: { bodySizeLimit: '3mb' } },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
      { key: 'Referrer-Policy', value: 'same-origin' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
      ],
    }]
  },
}
