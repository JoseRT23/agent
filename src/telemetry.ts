import { NodeSDK } from '@opentelemetry/sdk-node';
import { LangfuseSpanProcessor } from '@langfuse/otel';

const telemetry = process.env.USE_OBSERVABILITY === 'true'
  ? (() => {
      const langfuseProcessor = new LangfuseSpanProcessor({
        publicKey: process.env.LANGFUSE_PUBLIC_KEY!,
        secretKey: process.env.LANGFUSE_SECRET_KEY!,
        baseUrl: process.env.LANGFUSE_BASE_URL!,
      });

      const sdk = new NodeSDK({
        spanProcessors: [langfuseProcessor],
      });

      sdk.start();
      return { langfuseProcessor, sdk };
    })()
  : undefined;

if (telemetry) {
  console.log('OpenTelemetry con Langfuse inicializado');
} else {
  console.log('Observabilidad deshabilitada');
}

export async function shutdownTelemetry(): Promise<void> {
  if (!telemetry) return;

  await telemetry.langfuseProcessor.forceFlush();
  console.log('Trazas de Langfuse enviadas.');

  await telemetry.sdk.shutdown();
  console.log('OpenTelemetry cerrado.');
}