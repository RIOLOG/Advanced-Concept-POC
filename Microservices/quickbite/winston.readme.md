Winston = most popular logging library for Node.js

Instead of:
console.log('Order created')  ← plain text, no metadata

Winston gives:
{
  level: 'info',
  message: 'Order created',
  service: 'order-service',
  orderId: 3,
  timestamp: '2026-05-19T10:00:00Z'
}


← structured JSON → Logstash can parse ✅
← searchable in Kibana ✅
← has log level ✅






