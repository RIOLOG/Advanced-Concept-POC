Transport 1 — Console:
→ still shows logs in your terminal ✅
→ colored and formatted for readability

Transport 2 — TCPTransport:
→ sends SAME log to Logstash at port 5000
→ Logstash processes it
→ stores in Elasticsearch
→ visible in Kibana ✅

Both transports run simultaneously:
→ terminal shows logs ✅
→ Kibana shows logs ✅



___________________________________________________________
Your Service
→ needs to CREATE a log entry
→ needs to FORMAT it as JSON
→ needs to SEND it somewhere

That's Winston's job ✅

Logstash
→ RECEIVES logs from Winston
→ PROCESSES them

Elasticsearch
→ STORES and INDEXES logs

Kibana
→ SHOWS logs in UI



Winston    = person who WRITES a letter + puts it in envelope
Logstash   = post office that RECEIVES + SORTS letters
Elasticsearch = filing cabinet that STORES letters
Kibana     = librarian who helps you FIND and READ letters



What happens WITH Winston:
Your service does logger.info('Order created', { orderId: 3 })
→ Winston formats as JSON:
  {
    level: 'info',
    message: 'Order created',
    orderId: 3,
    service: 'order-service',
    timestamp: '2026-05-19T10:00:00Z'
  }

→ Winston sends to terminal ✅ (you still see it)
→ Winston sends to Logstash:5000 ✅
→ Logstash processes it
→ Elasticsearch stores it
→ Kibana shows it ✅


Winston = LOG PRODUCER (creates + ships logs)
ELK     = LOG CONSUMER (receives + stores + shows logs)

Need BOTH to work together ✅



Your Service
→ logger.info('Order created', { orderId: 3 })
        ↓
Winston formats as JSON:
{
  level: 'info',
  message: 'Order created',
  orderId: 3,
  service: 'order-service',
  timestamp: '2026-05-22T09:42:14Z'
}
        ↓
Winston TCPTransport sends to Logstash:5000
        ↓
Logstash receives JSON
→ processes it (filter section)
→ adds @timestamp
→ normalizes fields
        ↓
Logstash sends to Elasticsearch:9200
→ stores in index: quickbite-logs-2026.05.22
        ↓
Kibana reads from Elasticsearch
→ shows in Discover UI