import 'dotenv/config';
import app from './app.js';
import { instancesService } from './src/modules/instances/instances.service.js';
import { logger } from './src/config/logger.js';

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server is running on port http://localhost:${PORT}/`);
});

// ปิดอินสแตนซ์ที่หมดเวลาทุก 60 วินาที
setInterval(() => {
  instancesService.reap().catch((err) => logger.error({ msg: 'Instance reaper failed', error: err.message }));
}, 60_000).unref();
