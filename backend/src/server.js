import app from './app.js';
import { PORT, UPLOAD_DIR_PATH } from './config/env.js';
import prisma from './prisma/client.js';
import { ensureDirSync } from './utils/fileHelper.js';

// Ensure the base uploads directory exists on startup
ensureDirSync(UPLOAD_DIR_PATH);

const server = app.listen(PORT, () => {
  console.log(`[FleetFlow Photo Backend] Server is running on http://localhost:${PORT}`);
  console.log(`[FleetFlow Photo Backend] Upload directory: ${UPLOAD_DIR_PATH}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[FleetFlow Photo Backend] Error: Port ${PORT} is already in use by another process.`);
    console.error(`[FleetFlow Photo Backend] Tip: Update PORT in backend/.env and VITE_PHOTO_API_URL in Frontend/.env to an available port (e.g., 5001).`);
  } else {
    console.error('[FleetFlow Photo Backend] Server error:', err);
  }
  process.exit(1);
});

// Graceful shutdown handling
const shutdown = async (signal) => {
  console.log(`[FleetFlow Photo Backend] Received ${signal}. Shutting down gracefully...`);
  server.close(async () => {
    try {
      await prisma.$disconnect();
      console.log('[FleetFlow Photo Backend] Disconnected from database.');
      process.exit(0);
    } catch (err) {
      console.error('[FleetFlow Photo Backend] Error during shutdown:', err);
      process.exit(1);
    }
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
