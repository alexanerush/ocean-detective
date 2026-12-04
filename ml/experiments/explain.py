import json
import time
import hashlib
from pathlib import Path

import joblib
import mlflow
import numpy as np
import matplotlib.pyplot as plt
import shap

from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import f1_score

from train import load, sample, OUT, LABELS, SEED

rng = np.random.default_rng(SEED)

path = Path("ml/models/random_forest_multispectral.joblib")
model = joblib.load(path)
model.n_jobs = 2

mlflow.set_tracking_uri((OUT / "mlruns").resolve().as_uri())
mlflow.set_experiment("MARIDA multiclass")

x, y, groups = load("train")
xv, yv, _ = load("val")

features = [f"Band {i+1}" for i in range(x.shape[1])]

with mlflow.start_run(run_name="explainability_and_optimization"):
    mlflow.log_param(
        "model_sha256",
        hashlib.sha256(path.read_bytes()).hexdigest()
    )

    print("FEATURE IMPORTANCE", flush=True)

    importance = model.feature_importances_
    order = np.argsort(importance)

    fig, ax = plt.subplots(figsize=(9, 6))
    ax.barh(np.array(features)[order], importance[order])
    ax.set_xlabel("Mean decrease in impurity")
    ax.set_title("Random Forest feature importance")
    fig.tight_layout()
    fig.savefig(OUT / "feature_importance.png", dpi=160)
    plt.close(fig)

    print("SHAP", flush=True)

    debris = np.flatnonzero(yv == 1)
    other = np.flatnonzero(yv != 1)

    idx = np.concatenate([
        rng.choice(debris, min(32, len(debris)), replace=False),
        rng.choice(other, min(32, len(other)), replace=False)
    ])

    explain_x = xv[idx]

    background = x[rng.choice(len(x), 32, replace=False)]

    class_idx = np.flatnonzero(model.classes_ == 1)[0]

    def predict_debris(a):
        return model.predict_proba(a)[:, class_idx]

    explainer = shap.Explainer(
        predict_debris,
        shap.maskers.Independent(background),
        algorithm="permutation",
        feature_names=features,
        seed=SEED
    )

    values = explainer(explain_x, max_evals=115)

    shap.plots.beeswarm(values, show=False)
    plt.tight_layout()
    plt.savefig(OUT / "shap_marine_debris.png", dpi=160)
    plt.close("all")

    shap.plots.bar(values, show=False)
    plt.tight_layout()
    plt.savefig(OUT / "shap_importance.png", dpi=160)
    plt.close("all")

    print("LEARNING CURVE", flush=True)

    curve = []

    for size in [3000, 9000, 18000, 36000, 60000]:
        idx = sample(y, limit=size)

        candidate = RandomForestClassifier(
            n_estimators=40,
            max_depth=20,
            min_samples_leaf=2,
            random_state=SEED,
            n_jobs=2
        )

        candidate.fit(x[idx], y[idx])

        train_f1 = f1_score(
            y[idx], candidate.predict(x[idx]),
            labels=LABELS, average="macro", zero_division=0
        )

        val_f1 = f1_score(
            yv, candidate.predict(xv),
            labels=LABELS, average="macro", zero_division=0
        )

        curve.append({
            "pixels": len(idx),
            "train_macro_f1": train_f1,
            "val_macro_f1": val_f1
        })

        mlflow.log_metric("learning_train_f1", train_f1, step=len(idx))
        mlflow.log_metric("learning_val_f1", val_f1, step=len(idx))

        print(curve[-1], flush=True)

    (OUT / "learning_curve.json").write_text(
        json.dumps(curve, indent=2)
    )

    fig, ax = plt.subplots(figsize=(9, 6))
    for key, label in [
        ("train_macro_f1", "Training"),
        ("val_macro_f1", "Validation")
    ]:
        ax.plot(
            [r["pixels"] for r in curve],
            [r[key] for r in curve],
            marker="o", label=label
        )

    ax.set_xlabel("Training pixels")
    ax.set_ylabel("Macro F1")
    ax.set_title("Random Forest learning curve")
    ax.legend()
    ax.grid(alpha=0.25)
    fig.tight_layout()
    fig.savefig(OUT / "learning_curve.png", dpi=160)
    plt.close(fig)

    print("INFERENCE BENCHMARK", flush=True)

    bench_x = xv[:65536]
    model.n_jobs = 1
    reference = model.predict(bench_x)

    benchmark = []

    for jobs in [1, 2, 4, 6]:
        model.n_jobs = jobs
        model.predict(bench_x)

        timings = []

        for _ in range(5):
            start = time.perf_counter()
            prediction = model.predict(bench_x)
            timings.append(time.perf_counter() - start)

            np.testing.assert_array_equal(reference, prediction)

        result = {
            "n_jobs": jobs,
            "median_seconds": float(np.median(timings)),
            "pixels": len(bench_x),
            "prediction_parity": True,
            "all_timings": timings
        }

        benchmark.append(result)
        print(result, flush=True)

    baseline = benchmark[0]["median_seconds"]

    for r in benchmark:
        r["speedup"] = baseline / r["median_seconds"]

    (OUT / "inference_benchmark.json").write_text(
        json.dumps(benchmark, indent=2)
    )

    fig, ax = plt.subplots(figsize=(8, 5))
    ax.bar(
        [str(r["n_jobs"]) for r in benchmark],
        [r["median_seconds"] for r in benchmark]
    )
    ax.set_xlabel("Parallel workers")
    ax.set_ylabel("Median inference time (seconds)")
    ax.set_title("Inference optimization benchmark")
    fig.tight_layout()
    fig.savefig(OUT / "inference_benchmark.png", dpi=160)
    plt.close(fig)

    for name in [
        "feature_importance.png",
        "shap_marine_debris.png",
        "shap_importance.png",
        "learning_curve.json",
        "learning_curve.png",
        "inference_benchmark.json",
        "inference_benchmark.png"
    ]:
        mlflow.log_artifact(str(OUT / name))

    best = min(benchmark, key=lambda r: r["median_seconds"])

    mlflow.log_metrics({
        "baseline_seconds": baseline,
        "optimized_seconds": best["median_seconds"],
        "speedup": best["speedup"]
    })

    print("BEST CONFIGURATION:", best, flush=True)

print("ML EXPLAINABILITY COMPLETE", flush=True)
