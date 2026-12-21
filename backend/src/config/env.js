import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

// Load .env relative to backend root
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '../../');

dotenv.config({ path: path.join(backendRoot, '.env') });

export const PORT = Number(process.env.PORT) || 5000;
export const DATABASE_URL = process.env.DATABASE_URL || 'mysql://root:@localhost:3306/fleetflow_photos';

const rawUploadDir = process.env.UPLOAD_DIR || './uploads';
export const UPLOAD_DIR_PATH = path.isAbsolute(rawUploadDir)
  ? path.resolve(rawUploadDir)
  : path.resolve(backendRoot, rawUploadDir);

export const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
export const TRACCAR_BASE_URL = (process.env.TRACCAR_BASE_URL || 'http://5.189.167.49:8082').replace(/\/+$/, '');
export const REQUIRE_AUTH = process.env.REQUIRE_AUTH === 'true';
export const API_SECRET_KEY = process.env.API_SECRET_KEY || '';

export default {
  PORT,
  DATABASE_URL,
  UPLOAD_DIR_PATH,
  FRONTEND_ORIGIN,
  TRACCAR_BASE_URL,
  REQUIRE_AUTH,
  API_SECRET_KEY
};
