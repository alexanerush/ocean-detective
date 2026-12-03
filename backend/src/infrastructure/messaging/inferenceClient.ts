import amqp from 'amqplib';
import { randomUUID } from 'node:crypto';
import { logger } from '../logging/logger';

const QUEUE = 'ocean.inference.v1';

export async function requestInference(
  image: string,
  workspace: string,
  correlationId: string = randomUUID()
): Promise<void> {
  const url = process.env.RABBITMQ_URL;

  if (!url) {
    throw new Error('RABBITMQ_URL is required');
  }

  const connection = await amqp.connect(url, {
    timeout: 5000
  });

  try {
    const channel = await connection.createConfirmChannel();

    try {
      await channel.assertQueue(QUEUE, { durable: true });

      const reply = await channel.assertQueue('', {
        exclusive: true,
        autoDelete: true
      });

      let timer: ReturnType<typeof setTimeout> | undefined;

      try {
        const response = new Promise<void>((resolve, reject) => {
          timer = setTimeout(
            () => reject(new Error('Inference response timeout')),
            75000
          );

          channel.once('close', () => {
            reject(new Error('RabbitMQ channel closed'));
          });

          void channel.consume(reply.queue, message => {
            if (!message) return;

            if (message.properties.correlationId !== correlationId) {
              return;
            }

            try {
              const result = JSON.parse(message.content.toString());

              if (result.ok === true) {
                resolve();
              } else {
                reject(new Error('ML worker inference failed'));
              }
            } catch {
              reject(new Error('Invalid worker response'));
            }
          }, { noAck: true }).then(() => {
            channel.sendToQueue(
              QUEUE,
              Buffer.from(JSON.stringify({ image, workspace })),
              {
                persistent: true,
                contentType: 'application/json',
                correlationId,
                replyTo: reply.queue,
                expiration: '60000'
              }
            );

            return channel.waitForConfirms();
          }).catch(reject);
        });

        logger.info({ correlationId, workspace },
          'Inference job submitted');

        await response;

        logger.info({ correlationId, workspace },
          'Inference response received');

      } finally {
        if (timer) clearTimeout(timer);
      }
    } finally {
      await channel.close().catch(() => undefined);
    }
  } finally {
    await connection.close().catch(() => undefined);
  }
}
