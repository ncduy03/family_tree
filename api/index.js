/**
 * Điểm vào serverless function trên Vercel.
 * Mọi request /api/* được vercel.json chuyển về đây; Express app xử lý như khi chạy server thường.
 * Database: Turso (biến môi trường TURSO_DATABASE_URL, TURSO_AUTH_TOKEN) — xem docs/DEPLOY.md.
 */
import { createApp } from '../server/src/app.js';

export default createApp();
