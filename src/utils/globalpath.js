import { fileURLToPath } from 'url';
import path from 'path';

// Get current file and directory
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Move up to project root (adjust as needed)
const projectRoot = path.resolve(__dirname, '../../');  // Moves up from `src/utils/` to project root

console.log('Project Root:', projectRoot);

export { projectRoot };
