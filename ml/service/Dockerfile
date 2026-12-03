FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    MPLBACKEND=Agg \
    OMP_NUM_THREADS=2 \
    OPENBLAS_NUM_THREADS=2

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends libexpat1 \
    && rm -rf /var/lib/apt/lists/*


COPY ml/requirements.lock.txt /app/requirements.txt

RUN pip install --no-cache-dir \
    -r /app/requirements.txt \
    pika==1.3.2

COPY ml/scripts /app/ml/scripts

RUN groupadd -g 10001 ocean \
    && useradd -u 10001 -g ocean -m ocean \
    && mkdir -p /app/ml/models \
    && chown -R ocean:ocean /app

USER ocean

CMD ["python", "-c", "import sklearn, rasterio, pika; print('ML runtime ready')"]
