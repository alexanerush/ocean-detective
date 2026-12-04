# Ocean Detective — Machine Learning

**Marine debris detection and multiclass analysis of multispectral satellite imagery**

[Live application](https://ocean-detective-24awpj42egjcu.swedencentral.cloudapp.azure.com) · [CI/CD](https://github.com/alexanerush/ocean-detective/actions) · [Experiment evidence](evidence/)

## 1. Overview

Ocean Detective integrates a supervised pixel-level classifier into a cloud-hosted web application. Users upload compatible multispectral GeoTIFF imagery and receive a classification mask, confidence map, visual overlays and class statistics. The system supports 15 MARIDA classes, including marine debris.

| Key result | Value |
|---|---:|
| Dataset patches | 1,381 |
| Finite annotated pixels | 837,377 |
| Held-out accuracy | 82.31% |
| Held-out macro F1 | 50.87% |
| Marine debris recall | 91.34% |
| Local classifier speedup (1 → 6 workers) | 2.56× |
| Automated ML tests | 18 passed |
| Production inference + worker coverage | 82.29% |
| Post-deployment end-to-end checks | 15 passed |

## 2. Dataset and preprocessing

The [MARIDA dataset](https://github.com/marine-debris/marine-debris.github.io) provides annotated Sentinel-2 multispectral imagery for marine debris and related marine surface classes. It was selected because its spectral information and pixel-level annotations match the application's classification task.

| Official split | Patches | Finite annotated pixels | Purpose |
|---|---:|---:|---|
| Training | 694 | 429,412 | Fitting and hyperparameter search |
| Validation | 328 | 213,102 | Model selection |
| Test | 359 | 194,863 | Final evaluation |
| **Total** | **1,381** | **837,377** | |

### Feature preparation

- Retain 11 reflectance bands: B01, B02, B03, B04, B05, B06, B07, B08, B8A, B11 and B12.
- Exclude unannotated class 0 and pixels with nonfinite features.
- Encode the target as categorical integer labels 1–15; no one-hot encoding is needed for these estimators.
- Preserve all spectral features rather than applying dimensionality reduction. Tree-based estimators do not require standardization.
- Cap candidate training samples at 4,000 pixels per class to reduce majority-class dominance and computational cost.
- Use seed 42 and three scene-grouped cross-validation folds (date and tile) within the training split.

The official validation and test splits remain separate from candidate fitting. Geographic independence across official splits is not established.

## 3. System architecture

```mermaid
flowchart LR
    A[React web application] --> B[Express API]
    B --> C[RabbitMQ]
    C --> D[Python ML worker]
    D --> E[Random Forest classifier]
    E --> F[GeoTIFF masks and visualizations]
    F --> B
    B --> A
    B --> G[(PostgreSQL)]
    H[Offline experiments] --> I[MLflow]
    H --> J[Evaluation reports]
    J --> A
```

The production pipeline validates the input, extracts spectral features, predicts pixel classes and confidence, and generates georeferenced outputs. Offline evaluation metrics are displayed separately from predictions on user imagery. They are not estimates of accuracy on individual uploads.

## 4. Training and model selection

Candidate estimators were evaluated using `RandomizedSearchCV`, four configurations per algorithm, three scene-grouped folds and macro F1 scoring. Macro F1 gives each class equal weight, making it useful for the imbalanced dataset.

| Estimator | Search parameters |
|---|---|
| Random Forest | Number of trees, maximum depth, minimum leaf size |
| Extra Trees | Number of trees, maximum depth, minimum leaf size |
| HistGradientBoosting | Maximum leaf nodes, learning rate, L2 regularization |
| Dummy classifier | Most-frequent-class baseline |

### Validation results

| Model | Macro F1 | Evidence |
|---|---:|---|
| **Existing production Random Forest** | **0.545889** | [Report](evidence/production_rf_val.json) |
| Extra Trees | 0.520424 | [Report](evidence/extra_val.json) · [CV](evidence/extra_cv.csv) |
| Candidate Random Forest | 0.501243 | [Report](evidence/rf_val.json) · [CV](evidence/rf_cv.csv) |
| HistGradientBoosting | 0.501214 | [Report](evidence/hist_val.json) · [CV](evidence/hist_cv.csv) |
| Dummy | 0.011053 | [Report](evidence/dummy_val.json) |

The existing production Random Forest was retained because it achieved the highest validation macro F1 among the evaluated configurations. Candidate training budgets differ from the existing model's original training budget; these results do not establish universal algorithm superiority. Original production training provenance is not fully captured by this experiment.

[Model selection record](evidence/selection.json)

## 5. Independent test evaluation

The selected model was evaluated on 194,863 finite annotated test pixels.

| Metric | Score |
|---|---:|
| Accuracy | 82.31% |
| Macro F1 | 50.87% |
| Weighted F1 | 83.84% |
| Marine debris precision | 53.21% |
| Marine debris recall | 91.34% |
| Marine debris F1 | 67.25% |
| Marine debris support | 381 pixels |

High marine debris recall indicates that most annotated debris pixels were detected, while moderate precision indicates substantial false positives. The gap between weighted and macro F1 highlights uneven performance across classes.

![Held-out confusion matrix](evidence/production_rf_test_confusion.png)

[Full test report](evidence/production_rf_test.json) · [Validation confusion matrix](evidence/production_rf_val_confusion.png)

## 6. Experiment tracking

MLflow 2.22.0 records parameters, metrics, cross-validation results and visualization artifacts. The `MARIDA multiclass` experiment contains seven completed runs: dummy, rf, extra, hist, production_rf, heldout_production_rf and explainability_and_optimization.

Run data is stored locally in `results/ml-milestone/mlruns`. Exported reports and figures are committed under [evidence](evidence/); the complete local tracking store is not committed.

## 7. Explainability and learning curves

### Feature importance

![Random Forest feature importance](evidence/feature_importance.png)

Impurity-based importance describes the model's use of spectral features; it does not establish causal relationships.

### SHAP analysis

Permutation SHAP explains the marine debris class probability using 64 validation pixels and 32 training background pixels. The sampled explanations are illustrative rather than population-wide estimates.

![SHAP beeswarm](evidence/shap_marine_debris.png)

![SHAP feature importance](evidence/shap_importance.png)

### Learning curve

![Learning curve](evidence/learning_curve.png)

A 40-tree proxy configuration was trained on increasing sample sizes. Validation macro F1 improved from 0.381 to 0.501, while training macro F1 remained near 0.99. This gap suggests overfitting and motivates stronger spatial validation and regularization.

## 8. Inference optimization

Parallel classifier inference was benchmarked on 65,536 pixels with five timed repetitions per configuration.

| Workers | Median latency | Speedup | Class prediction parity |
|---:|---:|---:|---|
| 1 | 475.0 ms | 1.00× | Baseline |
| 2 | 288.0 ms | 1.65× | Identical |
| 4 | 186.0 ms | 2.55× | Identical |
| 6 | 185.8 ms | 2.56× | Identical |

![Inference benchmark](evidence/inference_benchmark.png)

Production uses two workers. The benchmark measures local classifier prediction only, not full cloud request latency or probability parity.

## 9. Testing, deployment and model versioning

| Verification | Result |
|---|---|
| ML unit and integration tests | 18/18 passed |
| Production inference coverage | 91% |
| Worker coverage | 67% |
| Combined branch-aware coverage | 82.29% |
| Machine Learning CI | Passed |
| Cloud CI and Deployment | Passed |
| Post-deployment end-to-end checks | 15/15 passed |

Coverage is scoped to the production inference and worker modules, not the entire research repository. The CI tests use a small trained fixture model; the trusted production model is verified separately.

The deployment pipeline checks the production model SHA-256 against its committed manifest before updating the application. Structured worker logs record request correlation and inference metadata without dumping raw satellite pixel arrays.

- [Coverage XML](evidence/coverage.xml) · [Pytest output](evidence/pytest.txt)
- [Model checksum](evidence/model.sha256)
- [ML workflow](../../.github/workflows/ml-ci.yml) · [Cloud workflow](../../.github/workflows/cloud-cd.yml)

## 10. Reproduction guide

### Prerequisites

Docker, the official MARIDA dataset with its split files, and the trusted production model at `ml/models/random_forest_multispectral.joblib`. Obtain the model from the project owner or authorized Azure storage. Never deserialize untrusted joblib files.

Run the following commands from the repository root. Adjust `DATASET` to your local dataset directory.

### Build the experiment environment

```bash
docker build -t ocean-detective-ml-experiments:local \
  -f ml/experiments/Dockerfile .
```

### Verify the model

```bash
docker run --rm -v "$PWD:/workspace" \
  ocean-detective-ml-experiments:local \
  python ml/experiments/verify_model.py
```

### Run training and explainability experiments

```bash
DATASET="$HOME/Datasets/MARIDA"
for script in train explain; do
  docker run --rm --memory=8g --cpus=6 \
    -v "$PWD:/workspace" -v "$DATASET:/dataset:ro" \
    ocean-detective-ml-experiments:local \
    python -u "ml/experiments/$script.py" || break
done
```

### Launch MLflow

```bash
docker run --rm -p 127.0.0.1:5050:5000 \
  -v "$PWD:/workspace" ocean-detective-ml-experiments:local \
  mlflow ui --backend-store-uri /workspace/results/ml-milestone/mlruns \
  --host 0.0.0.0 --port 5000
```

Open `http://127.0.0.1:5050`.

### Predict on a compatible GeoTIFF

```bash
docker run --rm -v "$PWD:/workspace" \
  ocean-detective-ml-experiments:local \
  python ml/scripts/predict_multiclass.py \
  INPUT.tif NEW_OUTPUT_DIR --confirm-marida
```

Replace the input and output placeholders. The output directory must not already exist. Confirm MARIDA-compatible reflectance data only after verifying its spectral layout.

### Run automated tests

```bash
docker run --rm -v "$PWD:/workspace" \
  ocean-detective-ml-experiments:local \
  python -m pytest ml/tests -v \
  --cov=ml.scripts.predict_multiclass --cov=ml.service.worker \
  --cov-branch --cov-report=term-missing --cov-fail-under=70
```

## 11. Limitations, ethics and future work

Class imbalance, spatial correlation, geographic and seasonal domain shift, mixed pixels and uncertain annotations limit generalization. Model confidence is uncalibrated. Predictions support environmental monitoring but are not proof of pollution or sufficient grounds for enforcement; human verification is required.

Future work includes geographically independent validation, probability calibration, spectral indices, spatial segmentation models and further investigation of rare-class performance.

## 12. Technical requirements verification

| ID | Requirement | Implementation / evidence |
|---|---|---|
| Min 1 | Modern ML method | scikit-learn tree ensembles; Section 4 |
| Min 2 | Dataset and splits | MARIDA; Section 2 |
| Min 3 | Preprocessing | Feature and label preparation; Section 2 |
| Min 4 | Training and evaluation | Sections 4–5 and 7 |
| Min 5 | Prediction interface | Live web app and CLI; Sections 3 and 10 |
| Min 6 | Structured logging | [Worker](../../ml/service/worker.py) |
| Min 7 | Git and reproducibility | Repository history; Section 10 |
| Min 8 | Technical report | This document |
| Max 1 | Deployed app and evaluation metrics | Live app, Experiments page |
| Max 2 | Hyperparameter optimization | Section 4; CV reports |
| Max 3 | Experiment tracking | Section 6; MLflow |
| Max 4 | CI/CD and model versions | Section 9; workflows and checksum |
| Max 5 | Inference optimization | Section 8; measured benchmark |
| Max 6 | Explainability and ethics | Sections 7 and 11 |
| Max 7 | Automated tests and coverage | Section 9; coverage reports |
| Max 8 | Visualizations and demo | Sections 5, 7, 8; live app |
| Max 9 | Comparison and future directions | Sections 4 and 11 |

This map identifies implementation evidence rather than assigning a guaranteed assessment score. Public rendering of the new evaluation panel should be checked in the browser.
