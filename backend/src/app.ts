import { collectMetrics, exposeMetrics } from './infrastructure/metrics/metrics';
import swaggerUi from 'swagger-ui-express';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { analyses } from "./routes/analyses";
import { uploads } from './routes/uploads';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { auth } from './routes/auth';
import path from 'node:path';
import { env } from './config/env';
import { requestLog } from './middleware/requestLog';
import { errorHandler,HttpError } from './middleware/errors';
import { projectRoot } from './services/research';
import { api } from './routes/api';
export const app=express();

if (process.env.TRUST_PROXY_HOPS === '2') {
  app.set('trust proxy', 2);
}

app.disable('x-powered-by');app.use(requestLog);
app.get('/metrics', exposeMetrics);
app.use(collectMetrics);app.use(helmet({crossOriginResourcePolicy:{policy:'cross-origin'}}));app.use(cors({origin:env.corsOrigin,credentials:true}));app.use(cookieParser());app.use(express.json({limit:'1mb'}));
app.use('/results',express.static(path.join(projectRoot,'results')));
app.get('/',(req,res)=>{res.json({project:'Ocean Detective',message:'Backend API is running'});});

const openapi = parse(
  readFileSync(
    path.join(__dirname, '../docs/openapi.yaml'),
    'utf8'
  )
);

app.get('/api/openapi.json', (_req, res) => {
  res.json(openapi);
});

app.use(
  '/api/docs',
  swaggerUi.serve,
  swaggerUi.setup(openapi, {
    customSiteTitle: 'Ocean Detective API Documentation',
    swaggerOptions: {
      persistAuthorization: false,
      displayRequestDuration: true,
      docExpansion: 'list',
      filter: true
    }
  })
);

app.use('/api/auth',auth);app.use('/api/images',uploads);app.use('/api/analyses',analyses);app.use('/api',api);app.use((req,res,next)=>next(new HttpError(404,'NOT_FOUND','Route not found')));app.use(errorHandler);
