import json
import os
import re
import subprocess
import time
from pathlib import Path

import pika

QUEUE = "ocean.inference.v1"
UUID = re.compile(
    r"^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-"
    r"[a-f0-9]{4}-[a-f0-9]{12}$"
)

def log(message, correlation_id=None, **fields):
    print(json.dumps({
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "service": "ocean-ml-worker",
        "message": message,
        "correlationId": correlation_id,
        **fields
    }), flush=True)

def handle(channel, method, properties, body):
    cid = properties.correlation_id

    try:
        job = json.loads(body)
        image = job["image"]
        workspace = job["workspace"]

        if not UUID.fullmatch(workspace):
            raise ValueError("Invalid workspace")

        if not image.endswith(".tif") or not UUID.fullmatch(image[:-4]):
            raise ValueError("Invalid image reference")

        source = Path("/app/uploads") / image
        output = Path("/app/analyses") / workspace

        log("Inference started", cid, workspace=workspace, image=image, expectedBands=11)

        subprocess.run(
            [
                "python",
                "/app/ml/scripts/predict_multiclass.py",
                str(source),
                str(output),
                "--confirm-marida"
            ],
            check=True,
            timeout=60,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL
        )

        summary = json.loads((output / "analysis.json").read_text())
        result = {"ok": True}
        log("Inference completed", cid, workspace=workspace,
            width=summary["width"], height=summary["height"],
            validPixels=summary["valid_pixels"],
            processingSeconds=summary["processing_seconds"],
            classCounts={str(c["class_id"]): c["pixel_count"] for c in summary["classes"]})

    except Exception as error:
        result = {"ok": False}
        log("Inference failed", cid, errorType=type(error).__name__)

    if properties.reply_to:
        channel.basic_publish(
            exchange="",
            routing_key=properties.reply_to,
            properties=pika.BasicProperties(
                correlation_id=cid,
                content_type="application/json"
            ),
            body=json.dumps(result)
        )

    channel.basic_ack(delivery_tag=method.delivery_tag)

def main():
    credentials = pika.PlainCredentials(
        os.environ["RABBITMQ_USER"],
        os.environ["RABBITMQ_PASSWORD"]
    )

    while True:
        connection = None
        try:
            connection = pika.BlockingConnection(
                pika.ConnectionParameters(
                    host="rabbitmq",
                    credentials=credentials,
                    heartbeat=180,
                    blocked_connection_timeout=30
                )
            )

            channel = connection.channel()
            channel.queue_declare(queue=QUEUE, durable=True)
            channel.basic_qos(prefetch_count=1)
            channel.confirm_delivery()

            channel.basic_consume(
                queue=QUEUE,
                on_message_callback=handle
            )

            log("Worker ready")
            channel.start_consuming()

        except Exception as error:
            log("Broker connection interrupted",
                errorType=type(error).__name__)
            time.sleep(5)

        finally:
            if connection and connection.is_open:
                connection.close()

if __name__ == "__main__":
    main()
