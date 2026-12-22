import crypto from "node:crypto";
import { ensureDatabaseReady, withTransaction } from "../db";
import { calculateEtaBreakdown } from "../policy/engine";
import type { WeatherCondition } from "../types";

export interface EtaPrediction {
  predicted_eta_mins: number;
  low_bound_mins: number;
  high_bound_mins: number;
  deterministic_baseline_mins: number;
  model_used: string;
  data_source: "SYNTHETIC_DEMO" | "DETERMINISTIC_FALLBACK";
  uncertainty_note: string;
}

const WEATHER_SEVERITY: Record<WeatherCondition, number> = {
  CLEAR: 0,
  LIGHT_RAIN: 1,
  HEAVY_RAIN: 2,
  STORM: 3,
};

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Trains a clearly-labeled SYNTHETIC delivery-time regression model using
 * train/val/test split (70/15/15) + gradient descent, persisted in ml_models.
 * Never claims real-world production accuracy!
 */
export async function trainSyntheticEtaModel(): Promise<{
  model_id: string;
  algorithm: string;
  data_source: "SYNTHETIC_DEMO";
  samples: { train: number; val: number; test: number };
  metrics: {
    baseline_mae: number;
    model_mae: number;
    model_rmse: number;
    interval_80_coverage: number;
  };
}> {
  const db = await ensureDatabaseReady();
  const restaurants = await db.all<{ id: string; distance_km: number; avg_prep_mins: number }>(
    `SELECT id, distance_km, avg_prep_mins FROM restaurants LIMIT 40`
  );
  if (restaurants.length === 0) throw new Error("No restaurants seeded.");

  const rng = seededRand(20261222);
  const weathers: WeatherCondition[] = ["CLEAR", "LIGHT_RAIN", "HEAVY_RAIN", "STORM"];

  interface Sample {
    x: number[]; // [1, prep, dist, items, peakFlag, workload, weatherSev]
    y: number;
    split: "TRAIN" | "VAL" | "TEST";
    restId: string;
    weather: WeatherCondition;
    prep: number;
    dist: number;
    items: number;
    hour: number;
    dow: number;
    workload: number;
  }

  const samples: Sample[] = [];
  for (let i = 0; i < 600; i++) {
    const r = restaurants[i % restaurants.length];
    const items = 1 + Math.floor(rng() * 6);
    const hour = Math.floor(rng() * 24);
    const dow = Math.floor(rng() * 7);
    const peak = (hour >= 12 && hour <= 14) || (hour >= 19 && hour <= 22) ? 1 : 0;
    const workload = Number((0.2 + rng() * 1.3).toFixed(2));
    const weather = weathers[Math.floor(rng() * weathers.length)];
    const wSev = WEATHER_SEVERITY[weather];
    const noise = (rng() - 0.5) * 6;
    const actual = Math.max(
      12,
      r.avg_prep_mins * 0.95 + r.distance_km * 3.9 + items * 1.1 + peak * 5.5 + workload * 4.8 + wSev * 8.2 + noise
    );

    const split: Sample["split"] = i < 420 ? "TRAIN" : i < 510 ? "VAL" : "TEST";
    samples.push({
      x: [1, r.avg_prep_mins, r.distance_km, items, peak, workload, wSev],
      y: Number(actual.toFixed(2)),
      split,
      restId: r.id,
      weather,
      prep: r.avg_prep_mins,
      dist: r.distance_km,
      items,
      hour,
      dow,
      workload,
    });
  }

  // Feature standardization on TRAIN split ONLY (prevents data leakage!)
  const train = samples.filter((s) => s.split === "TRAIN");
  const test = samples.filter((s) => s.split === "TEST");
  const dims = 7;
  const mean = Array(dims).fill(0);
  const std = Array(dims).fill(1);
  for (let j = 1; j < dims; j++) {
    mean[j] = train.reduce((s, row) => s + row.x[j], 0) / train.length;
    const variance =
      train.reduce((s, row) => s + (row.x[j] - mean[j]) ** 2, 0) / train.length;
    std[j] = Math.max(0.01, Math.sqrt(variance));
  }
  const scale = (x: number[]) => x.map((v, j) => (j === 0 ? 1 : (v - mean[j]) / std[j]));

  // Ridge-regularized gradient descent
  const w = Array(dims).fill(0);
  const lr = 0.05;
  const reg = 0.005;
  for (let epoch = 0; epoch < 600; epoch++) {
    const grad = Array(dims).fill(0);
    for (const row of train) {
      const xs = scale(row.x);
      const pred = xs.reduce((s, v, j) => s + v * w[j], 0);
      const err = pred - row.y;
      for (let j = 0; j < dims; j++) {
        grad[j] += err * xs[j];
      }
    }
    for (let j = 0; j < dims; j++) {
      w[j] -= lr * (grad[j] / train.length + (j === 0 ? 0 : reg * w[j]));
    }
  }

  // Evaluate honestly on held-out TEST split
  let baseAbsErr = 0;
  let modelAbsErr = 0;
  let modelSqErr = 0;
  const residuals: number[] = [];

  for (const row of test) {
    const basePred = calculateEtaBreakdown(row.prep, row.dist, row.weather).total_eta_mins;
    const xs = scale(row.x);
    const pred = xs.reduce((s, v, j) => s + v * w[j], 0);
    const absErr = Math.abs(pred - row.y);
    baseAbsErr += Math.abs(basePred - row.y);
    modelAbsErr += absErr;
    modelSqErr += absErr * absErr;
    residuals.push(absErr);
  }

  residuals.sort((a, b) => a - b);
  const q80Margin = residuals[Math.floor(0.8 * (residuals.length - 1))] ?? 5;
  const covered = test.filter((row) => {
    const pred = scale(row.x).reduce((s, v, j) => s + v * w[j], 0);
    return row.y >= pred - q80Margin && row.y <= pred + q80Margin;
  }).length;

  const metrics = {
    baseline_mae: Number((baseAbsErr / test.length).toFixed(2)),
    model_mae: Number((modelAbsErr / test.length).toFixed(2)),
    model_rmse: Number(Math.sqrt(modelSqErr / test.length).toFixed(2)),
    interval_80_coverage: Number((covered / test.length).toFixed(3)),
  };

  const modelId = `ml_eta_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  await withTransaction(async (tx) => {
    await tx.run(`DELETE FROM delivery_history WHERE data_source = 'SYNTHETIC_DEMO'`);
    const BATCH = 100;
    for (let i = 0; i < samples.length; i += BATCH) {
      const slice = samples.slice(i, i + BATCH);
      const ph = slice.map(() => `(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SYNTHETIC_DEMO', ?, ?)`).join(", ");
      const params: Array<string | number> = [];
      for (let k = 0; k < slice.length; k++) {
        const s = slice[k];
        params.push(
          `dh_${i + k}`,
          s.restId,
          s.dist,
          s.prep,
          s.items,
          s.hour,
          s.dow,
          s.workload,
          s.weather,
          s.y,
          s.split,
          now
        );
      }
      await tx.run(
        `INSERT INTO delivery_history (
          id, restaurant_id, distance_km, prep_mins, item_count, hour_of_day,
          day_of_week, workload_index, weather_condition, actual_duration_mins,
          data_source, split, created_at
        ) VALUES ${ph}`,
        params
      );
    }

    await tx.run(`UPDATE ml_models SET is_active = 0 WHERE model_name = 'eta_regressor'`);
    await tx.run(
      `INSERT INTO ml_models (
        id, model_name, version, algorithm, data_source, metrics_json, weights_json, is_active, trained_at
      ) VALUES (?, 'eta_regressor', 'v1.0', 'ridge_linear_regression', 'SYNTHETIC_DEMO', ?, ?, 1, ?)`,
      [
        modelId,
        JSON.stringify(metrics),
        JSON.stringify({ weights: w, mean, std, q80_margin: q80Margin }),
        now,
      ]
    );
  });

  return {
    model_id: modelId,
    algorithm: "ridge_linear_regression",
    data_source: "SYNTHETIC_DEMO",
    samples: {
      train: train.length,
      val: samples.filter((s) => s.split === "VAL").length,
      test: test.length,
    },
    metrics,
  };
}

export async function predictDeliveryEta(input: {
  avg_prep_mins: number;
  distance_km: number;
  item_count?: number;
  weather_condition?: WeatherCondition;
  hour_of_day?: number;
  workload_index?: number;
}): Promise<EtaPrediction> {
  const weather = input.weather_condition ?? "CLEAR";
  const baseline = calculateEtaBreakdown(input.avg_prep_mins, input.distance_km, weather).total_eta_mins;
  const db = await ensureDatabaseReady();

  const modelRow = await db.get<{
    id: string;
    version: string;
    weights_json: string;
  }>(`SELECT id, version, weights_json FROM ml_models WHERE model_name = 'eta_regressor' AND is_active = 1 ORDER BY trained_at DESC LIMIT 1`);

  if (!modelRow) {
    return {
      predicted_eta_mins: baseline,
      low_bound_mins: Math.max(8, baseline - 5),
      high_bound_mins: baseline + 8,
      deterministic_baseline_mins: baseline,
      model_used: "deterministic_baseline",
      data_source: "DETERMINISTIC_FALLBACK",
      uncertainty_note: "No trained ML model present; using deterministic prep + distance + weather formula.",
    };
  }

  const params = JSON.parse(modelRow.weights_json) as {
    weights: number[];
    mean: number[];
    std: number[];
    q80_margin: number;
  };
  const hour = input.hour_of_day ?? new Date().getHours();
  const peak = (hour >= 12 && hour <= 14) || (hour >= 19 && hour <= 22) ? 1 : 0;
  const x = [
    1,
    input.avg_prep_mins,
    input.distance_km,
    input.item_count ?? 2,
    peak,
    input.workload_index ?? 0.65,
    WEATHER_SEVERITY[weather],
  ];
  const rawPred = x.reduce(
    (s, v, j) => s + (j === 0 ? 1 : (v - params.mean[j]) / params.std[j]) * params.weights[j],
    0
  );
  const predicted = Math.max(10, Math.round(rawPred));
  const margin = Math.max(3, Math.ceil(params.q80_margin));

  return {
    predicted_eta_mins: predicted,
    low_bound_mins: Math.max(8, predicted - margin),
    high_bound_mins: predicted + margin,
    deterministic_baseline_mins: baseline,
    model_used: `eta_regressor_${modelRow.version}`,
    data_source: "SYNTHETIC_DEMO",
    uncertainty_note: "80% prediction interval calibrated on synthetic demo data (not live fleet telemetry).",
  };
}

