# Machine Learning Milestone — Ocean Detective

## Data and method
MARIDA Sentinel-2 multispectral marine debris dataset: official train/validation/test splits contain 694/328/359 patches and 429412/213102/194863 finite annotated pixels respectively. The 11 reflectance bands are B01, B02, B03, B04, B05, B06, B07, B08, B8A, B11, B12. Class 0 is excluded; labels 1–15 are categorical integers. Nonfinite pixels are excluded. Tree models do not require standardization; all 11 bands are retained. The candidate search caps training at 4000 pixels per class, with seed 42, three scene-grouped folds and four random configurations per algorithm. Official validation selects the model; test is used for final evaluation. Scene grouping is by date and tile within training CV; geographic independence of official splits is not established.

## Results
Validation macro F1: production RF 0.545889, Extra Trees 0.520424, new RF 0.501243, HistGradientBoosting 0.501214, dummy 0.011053. Existing production RF is retained; candidate training budgets differ, so this is not proof of algorithm superiority. Held-out accuracy 0.823065, macro F1 0.508673, weighted F1 0.838421; marine debris precision 0.532110, recall 0.913386, F1 0.672464 (381 pixels). See [selection](evidence/selection.json), [test report](evidence/production_rf_test.json) and [confusion matrix](evidence/production_rf_test_confusion.png).

## Explainability and limitations
[Impurity importance](evidence/feature_importance.png), [permutation SHAP](evidence/shap_marine_debris.png) (64 validation pixels, 32 training background pixels), [learning curve](evidence/learning_curve.png) (40-tree proxy configuration). Training macro F1 near 0.99 versus validation 0.50 suggests overfitting. Class imbalance, spatial correlation, geographic and seasonal domain shift, mixed pixels and uncertain annotations limit generalization. SHAP is descriptive, not causal. Confidence is uncalibrated. Predictions are decision support, not proof of pollution or grounds for enforcement; human verification is required. Future work: spatial external validation, calibration, spectral indices and spatial segmentation models.

## Optimization
[Benchmark](evidence/inference_benchmark.json): 65536 pixels, five repetitions per configuration, median 0.475 s at one worker versus 0.186 s at six (2.56x), identical predicted labels. Production uses two workers; local two-worker median 0.288 s (1.65x). These are local classifier-only measurements, not cloud end-to-end latency.

## Reproduction
From repository root, build `docker build -t ocean-detective-ml-experiments:local -f ml/experiments/Dockerfile .`. Mount the official MARIDA directory at `/dataset:ro` and repository at `/workspace`; run `python ml/experiments/train.py` and `python ml/experiments/explain.py` in that container. The existing trusted production model is required at `ml/models/random_forest_multispectral.joblib`; obtain it from the project owner or authorized Azure model storage and run `python ml/experiments/verify_model.py`. Its original training provenance is not fully captured by the new candidate experiment. Never deserialize untrusted joblib files. MLflow runs are written to `results/ml-milestone/mlruns`; use `mlflow ui --backend-store-uri /workspace/results/ml-milestone/mlruns --host 0.0.0.0` with loopback-only port mapping. Run inference using `python ml/scripts/predict_multiclass.py INPUT.tif NEW_OUTPUT_DIR --confirm-marida` only for compatible reflectance data. Run tests with `python -m pytest ml/tests --cov=ml.scripts.predict_multiclass --cov=ml.service.worker --cov-branch --cov-fail-under=70`.

## Verification map
| Requirement | Evidence |
|---|---|
| Dataset, preprocessing, training, tuning, comparison | `ml/experiments/train.py`, selection and CV CSV files |
| Prediction and logging | `ml/scripts/predict_multiclass.py`, `ml/service/worker.py` |
| Evaluation in web app | Experiments page, offline multiclass results |
| Experiment tracking | MLflow local runs, train and explain scripts |
| Explainability, curves, optimization | PNG and JSON files in evidence |
| Tests and CI | `ml/tests`, `.github/workflows/ml-ci.yml`, coverage artifact |
| Model version and deployment | model.sha256, verify_model.py, cloud deployment checksum gate |
| Ethics and documentation | This report |

Deployment and CI success must be verified from actual workflow runs; local coverage is not whole-repository coverage.
