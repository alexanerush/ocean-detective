FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    MPLBACKEND=Agg \
    OMP_NUM_THREADS=2 \
    OPENBLAS_NUM_THREADS=2 \
    MKL_NUM_THREADS=2

WORKDIR /workspace

RUN apt-get update \
    && apt-get install -y --no-install-recommends libexpat1 libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY ml/requirements.lock.txt /tmp/
COPY ml/requirements.experiments.txt /tmp/

RUN pip install --no-cache-dir \
    -r /tmp/requirements.experiments.txt

CMD ["bash"]
