const { NodeSDK } = require('@opentelemetry/sdk-node');
const { JaegerExporter } = require('@opentelemetry/exporter-jaeger');
const { getNodeAutoInstrumentations } = require('@opentelemetry/auto-instrumentations-node');
const { resourceFromAttributes } = require('@opentelemetry/resources');
const { SemanticResourceAttributes } = require('@opentelemetry/semantic-conventions');

// Configure Jaeger exporter
const jaegerExporter = new JaegerExporter({
  endpoint: 'http://localhost:14268/api/traces'  // Jaeger HTTP collector
});

// Configure OpenTelemetry SDK
const sdk = new NodeSDK({
  // Tell Jaeger which service this is
  resource: resourceFromAttributes({
    [SemanticResourceAttributes.SERVICE_NAME]: 'order-service',
    [SemanticResourceAttributes.SERVICE_VERSION]: '1.0.0',
    environment: 'development'
  }),

  // Where to send traces
  traceExporter: jaegerExporter,

  // Auto instrument everything
  instrumentations: [
    getNodeAutoInstrumentations({
      // Instrument HTTP calls (axios uses this)
      '@opentelemetry/instrumentation-http': {
        enabled: true
      },
      // Instrument Express routes
      '@opentelemetry/instrumentation-express': {
        enabled: true
      }
    })
  ]
});

// Start SDK — MUST be before anything else
sdk.start();
console.log('🔍 Tracing initialized — sending to Jaeger');

// Graceful shutdown
process.on('SIGTERM', () => {
  sdk.shutdown()
    .then(() => console.log('Tracing terminated'))
    .catch((error) => console.log('Error terminating tracing', error))
    .finally(() => process.exit(0));
});

module.exports = sdk;