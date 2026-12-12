import { createApp } from './app.js';

const app = await createApp();
app.enableShutdownHooks();
await app.listen(Number(process.env.PORT ?? 8001), '127.0.0.1');
