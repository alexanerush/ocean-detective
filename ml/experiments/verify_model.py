import hashlib
from pathlib import Path

import joblib
import numpy as np
import sklearn

root = Path(__file__).resolve().parents[2]

model_path = root / "ml/models/random_forest_multispectral.joblib"
manifest = root / "docs/ml/evidence/model.sha256"

expected = manifest.read_text().split()[0]

with model_path.open("rb") as stream:
    actual = hashlib.file_digest(stream, "sha256").hexdigest()

if actual != expected:
    raise RuntimeError("Model checksum mismatch")

model = joblib.load(model_path)

assert model.n_features_in_ == 11
assert np.array_equal(model.classes_, np.arange(1, 16))

print("SHA256:", actual)
print("Scikit-learn:", sklearn.__version__)
print("Features:", model.n_features_in_)
print("Classes:", model.classes_.tolist())
print("MODEL VERSION VERIFIED")
