import express from 'express';
import cors from 'cors';
import { apiRouter } from './routes.js';
import { DB_PATH } from './db.js';

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', dbPath: DB_PATH });
});

app.use('/api', apiRouter);

app.listen(PORT, () => {
  console.log(`[ChronoFlow API] Running at http://localhost:${PORT}`);
  console.log(`[ChronoFlow API] SQLite DB: ${DB_PATH}`);
});
