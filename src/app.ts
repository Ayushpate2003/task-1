import express, { Request, Response, NextFunction } from 'express';
import identifyRouter from './routes/identify.route';

const app = express();

app.use(express.json());

// Mount the route
app.use('/', identifyRouter);

// Global Error Handler - keeps errors generic and avoids leaking internal database/stack traces.
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error(err);
  return res.status(500).json({
    error: 'Internal server error'
  });
});

export default app;
