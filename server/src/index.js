import { config } from './config.js';
import { createApp } from './app.js';

const app = createApp();

app.listen(config.port, () => {
  console.log(`[server] API đang chạy tại http://localhost:${config.port}/api`);
  console.log(`[server] Database: ${config.dbPath}`);
});
