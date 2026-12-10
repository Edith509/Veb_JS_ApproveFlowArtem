import 'dotenv/config';
import crypto from 'node:crypto';
import express, { Request, Response, NextFunction } from 'express';

const MAX_FACTS = 5000;
const PORT = Number(process.env.REPORT_SERVICE_PORT || 3002);
const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY || 'approveflow-internal-secret-key';

interface FactItem {
  group: string;
  value: number;
}

interface GroupSummary {
  group: string;
  count: number;
  sum: number;
  avg: number;
  min: number;
  max: number;
}

const app = express();
app.use(express.json({ limit: '2mb' }));

function verifyInternalKey(req: Request, res: Response, next: NextFunction): void {
  const provided = req.header('x-internal-key');
  if (!provided) {
    res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Отсутствует внутренний ключ доступа (x-internal-key)',
        fields: {},
      },
    });
    return;
  }

  const expectedBuf = Buffer.from(INTERNAL_API_KEY, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  const valid =
    expectedBuf.length === providedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, providedBuf);

  if (!valid) {
    res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Некорректный внутренний ключ доступа',
        fields: {},
      },
    });
    return;
  }

  next();
}

app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'report-service' });
});

app.post('/summary', verifyInternalKey, (req: Request, res: Response) => {
  const rawFacts: unknown = Array.isArray(req.body) ? req.body : req.body?.facts;

  if (!Array.isArray(rawFacts)) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Ожидается массив обезличенных фактов в поле facts',
        fields: { facts: 'Должен быть массивом объектов { group, value }' },
      },
    });
    return;
  }

  if (rawFacts.length > MAX_FACTS) {
    res.status(400).json({
      error: {
        code: 'LIMIT_EXCEEDED',
        message: `Превышен максимальный лимит записей (${MAX_FACTS})`,
        fields: { facts: `Не более ${MAX_FACTS} элементов` },
      },
    });
    return;
  }

  const acc = new Map<string, { count: number; sum: number; min: number; max: number }>();
  let overallSum = 0;

  for (let i = 0; i < rawFacts.length; i++) {
    const item = rawFacts[i] as Partial<FactItem>;
    if (
      !item ||
      typeof item.group !== 'string' ||
      item.group.trim().length === 0 ||
      typeof item.value !== 'number' ||
      !Number.isFinite(item.value)
    ) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: `Некорректный формат элемента facts[${i}]`,
          fields: { [`facts[${i}]`]: 'Требуются поля group (string) и value (finite number)' },
        },
      });
      return;
    }

    const groupKey = item.group.trim();
    const val = item.value;
    overallSum += val;

    const existing = acc.get(groupKey);
    if (!existing) {
      acc.set(groupKey, { count: 1, sum: val, min: val, max: val });
    } else {
      existing.count += 1;
      existing.sum += val;
      if (val < existing.min) existing.min = val;
      if (val > existing.max) existing.max = val;
    }
  }

  const groups: GroupSummary[] = Array.from(acc.entries())
    .map(([group, stats]) => ({
      group,
      count: stats.count,
      sum: Number(stats.sum.toFixed(2)),
      avg: Number((stats.sum / stats.count).toFixed(2)),
      min: Number(stats.min.toFixed(2)),
      max: Number(stats.max.toFixed(2)),
    }))
    .sort((a, b) => a.group.localeCompare(b.group));

  const totalFacts = rawFacts.length;
  res.json({
    totalFacts,
    totalGroups: groups.length,
    overallSum: Number(overallSum.toFixed(2)),
    overallAvg: totalFacts > 0 ? Number((overallSum / totalFacts).toFixed(2)) : 0,
    generatedAt: new Date().toISOString(),
    groups,
  });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  res.status(400).json({
    error: {
      code: 'BAD_REQUEST',
      message: err.message || 'Ошибка обработки запроса',
      fields: {},
    },
  });
});

app.listen(PORT, () => {
  console.log(`[report-service] listening on http://localhost:${PORT}`);
});
