/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverComponentsExternalPackages: ["xlsx", "pinyin-pro", "tesseract.js", "pdfjs-dist", "pdf-to-img"],
  },
};

export default nextConfig;
