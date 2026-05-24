What is OpenTelemetry?
OpenTelemetry = industry standard for tracing
→ vendor neutral (works with Jaeger, Zipkin, AWS X-Ray etc)
→ automatically instruments HTTP calls
→ creates spans automatically
→ passes TraceID between services automatically




Distributed Tracing Pipeline (OpenTelemetry + Jaeger)
Application traces/spans → OpenTelemetry → Jaeger

Example:
Node.js app → OpenTelemetry SDK → Jaeger

Purpose:
request flow tracking
latency analysis
distributed tracing
microservice communication visibility


PackagePurposesdk-nodeCore OpenTelemetry SDK for Node.jsauto-instrumentations-nodeAuto instruments Express, Axios, HTTP automaticallyexporter-jaegerSends traces TO JaegerresourcesDefines service name, version etcsemantic-conventionsStandard attribute names


Why auto-instrumentations-node is special:
Without auto instrumentation:
→ manually wrap every function with span ❌
→ hundreds of lines of tracing code


With auto instrumentation:
→ ONE setup line
→ automatically traces:
   → every Express route ✅
   → every Axios HTTP call ✅
   → every HTTP request ✅
   → RabbitMQ calls ✅
→ zero changes to existing code! 🎯



