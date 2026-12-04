import json
from pathlib import Path

import joblib
import numpy as np
import pytest
import rasterio

from rasterio.transform import from_origin
from sklearn.ensemble import RandomForestClassifier

from ml.scripts.predict_multiclass import run


@pytest.fixture
def model_path(tmp_path):
    rng = np.random.default_rng(42)
    x = rng.random((300, 11))
    y = np.tile(np.arange(1, 16), 20)

    model = RandomForestClassifier(
        n_estimators=5,
        random_state=42
    ).fit(x, y)

    path = tmp_path / "model.joblib"
    joblib.dump(model, path)
    return path


def raster(tmp_path, bands=11, width=16,
           height=16, crs="EPSG:32618",
           empty=False, partial=False):
    path = tmp_path / "input.tif"

    rng = np.random.default_rng(42)
    data = rng.random(
        (bands, height, width)
    ).astype("float32")

    if empty:
        data[:] = np.nan

    if partial:
        data[:, 0, 0] = np.nan

    with rasterio.open(
        path, "w",
        driver="GTiff",
        width=width,
        height=height,
        count=bands,
        dtype="float32",
        crs=crs,
        transform=from_origin(500000, 6000000, 10, 10),
        nodata=np.nan
    ) as dst:
        dst.write(data)

    return path


@pytest.mark.parametrize("partial", [False, True])
def test_inference(tmp_path, model_path, partial):
    source = raster(tmp_path, partial=partial)
    output = tmp_path / "output"

    run(source, output, model_path, True)

    result = json.loads(
        (output / "analysis.json").read_text()
    )

    assert result["width"] == 16
    assert result["height"] == 16
    assert result["valid_pixels"] == 256 - int(partial)
    assert result["nodata_pixels"] == int(partial)
    assert len(result["classes"]) == 15

    assert sum(
        c["pixel_count"] for c in result["classes"]
    ) == result["valid_pixels"]

    expected = {
        "analysis.json", "mask.tif",
        "confidence.tif", "rgb.png",
        "segmentation.png", "overlay.png",
        "confidence.png", "confidence-values.png"
    }

    assert {p.name for p in output.iterdir()} == expected

    with rasterio.open(output / "mask.tif") as src:
        mask = src.read(1)
        assert mask.shape == (16, 16)
        assert np.isin(mask, np.arange(16)).all()
        assert src.crs.to_epsg() == 32618

    with rasterio.open(output / "confidence.tif") as src:
        confidence = src.read(1)
        valid = mask > 0
        assert np.all(confidence[valid] >= 0)
        assert np.all(confidence[valid] <= 1)
        assert np.all(confidence[~valid] == -1)


@pytest.mark.parametrize("bands", [1, 3, 10, 12])
def test_wrong_band_count(tmp_path, model_path, bands):
    source = raster(tmp_path, bands=bands)
    with pytest.raises(ValueError, match="11-band"):
        run(source, tmp_path / "out", model_path, True)


def test_missing_crs(tmp_path, model_path):
    source = raster(tmp_path, crs=None)
    with pytest.raises(ValueError, match="georeferenced"):
        run(source, tmp_path / "out", model_path, True)


def test_oversized(tmp_path, model_path):
    source = raster(tmp_path, width=1025)
    with pytest.raises(ValueError, match="Maximum dimensions"):
        run(source, tmp_path / "out", model_path, True)


def test_confirmation_required(tmp_path, model_path):
    source = raster(tmp_path)
    with pytest.raises(ValueError, match="Confirm MARIDA"):
        run(source, tmp_path / "out", model_path, False)


def test_empty_raster(tmp_path, model_path):
    source = raster(tmp_path, empty=True)
    with pytest.raises(ValueError, match="No valid pixels"):
        run(source, tmp_path / "out", model_path, True)


def test_incompatible_model(tmp_path):
    source = raster(tmp_path)

    model = RandomForestClassifier(
        n_estimators=2, random_state=42
    ).fit(np.zeros((10, 3)), np.arange(10))

    path = tmp_path / "invalid.joblib"
    joblib.dump(model, path)

    with pytest.raises(ValueError, match="Incompatible model"):
        run(source, tmp_path / "out", path, True)


def test_multiple_windows(tmp_path, model_path):
    source = raster(tmp_path, width=260, height=260)
    output = tmp_path / "output"

    run(source, output, model_path, True)

    result = json.loads(
        (output / "analysis.json").read_text()
    )

    assert result["valid_pixels"] == 260 * 260


def test_output_collision(tmp_path, model_path):
    source = raster(tmp_path)
    output = tmp_path / "existing"
    output.mkdir()

    with pytest.raises(FileExistsError):
        run(source, output, model_path, True)
