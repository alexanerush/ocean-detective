import type { RequestHandler } from 'express';

const started = Date.now();

const requests = new Map<string, {
  method: string;
  route: string;
  status: number;
  count: number;
  duration: number;
}>();

export const collectMetrics: RequestHandler = (req, res, next) => {
  const start = process.hrtime.bigint();

  res.on('finish', () => {
    const route = req.route
      ? req.baseUrl + String(req.route.path)
      : 'unmatched';

    const status = res.statusCode;
    const method = req.method;
    const key = JSON.stringify([method, route, status]);

    const item = requests.get(key) || {
      method,
      route,
      status,
      count: 0,
      duration: 0
    };

    item.count++;
    item.duration += Number(
      process.hrtime.bigint() - start
    ) / 1e9;

    requests.set(key, item);
  });

  next();
};

export const exposeMetrics: RequestHandler = (_req, res) => {
  const memory = process.memoryUsage();
  const cpu = process.cpuUsage();

  const lines = [
    '# TYPE process_resident_memory_bytes gauge',
    `process_resident_memory_bytes ${memory.rss}`,
    '# TYPE nodejs_heap_size_used_bytes gauge',
    `nodejs_heap_size_used_bytes ${memory.heapUsed}`,
    '# TYPE process_cpu_seconds_total counter',
    `process_cpu_seconds_total ${(cpu.user + cpu.system) / 1e6}`,
    '# TYPE process_uptime_seconds gauge',
    `process_uptime_seconds ${(Date.now() - started) / 1000}`,
    '# TYPE http_requests_total counter'
  ];

  const labels = (item: {
    method: string;
    route: string;
    status: number;
  }) => [
    `method=${JSON.stringify(item.method)}`,
    `route=${JSON.stringify(item.route)}`,
    `status=${JSON.stringify(String(item.status))}`
  ].join(',');

  for (const item of requests.values()) {
    lines.push(
      `http_requests_total{${labels(item)}} ${item.count}`
    );
  }

  lines.push('# TYPE http_request_duration_seconds summary');

  for (const item of requests.values()) {
    lines.push(
      `http_request_duration_seconds_sum{${labels(item)}} ${item.duration}`,
      `http_request_duration_seconds_count{${labels(item)}} ${item.count}`
    );
  }

  res.type('text/plain; version=0.0.4')
    .send(lines.join('\n') + '\n');
};
