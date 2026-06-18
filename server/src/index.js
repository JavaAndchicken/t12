import express from 'express';
import cors from 'cors';
import validateRouter from './routes/validate.js';
import prerenderRouter from './routes/prerender.js';
import cacheRouter from './routes/cache.js';
import diffRouter from './routes/diff.js';
import styleValidator from './middleware/styleValidator.js';
import errorHandler from './middleware/errorHandler.js';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({
  origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
  credentials: true
}));

app.use(express.json({ limit: '50mb' }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

app.use('/api/validate', validateRouter);
app.use('/api/prerender', prerenderRouter);
app.use('/api/cache', cacheRouter);
app.use('/api/diff', diffRouter);

app.use(styleValidator);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[Server] Mapbox Style Workbench backend running on port ${PORT}`);
  console.log(`[Server] Health check: http://localhost:${PORT}/api/health`);
});
