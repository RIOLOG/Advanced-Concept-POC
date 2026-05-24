What is Observability?
Observability = ability to understand INTERNAL STATE
                of your system from its EXTERNAL outputs

Three Pillars:
→ Logs    → what happened?
→Metrics  → how is system performing?
→ Traces  → where did request go?



The Problem without Observability:
User complains: "My order failed!"

Without observability:
→ Which service failed? 🤷
→ What error occurred? 🤷
→ When did it happen? 🤷
→ Check 8 different terminal windows manually 😤

With observability:
→ Open Kibana dashboard
→ Search: orderId = 123
→ See ALL logs from ALL services for that order
→ Find exact error in seconds ✅


What is ELK Stack?
E → Elasticsearch  = stores + indexes logs (search engine)
L → Logstash       = collects + processes logs from services
K → Kibana         = beautiful dashboard to search/visualize logs

Flow:
Our Services → Logstash → Elasticsearch → Kibana



Restaurant Service ─┐
Order Service      ─┤→ Logstash :5044 → Elasticsearch :9200 → Kibana :5601
Payment Service    ─┤   (collect)         (store+index)        (visualize)
Delivery Service   ─┘






What is ELK Stack exactly?
=> ELK is 3 separate applications:


Elasticsearch = a separate application (like MongoDB but for logs)
               runs on port 9200
               stores and indexes your logs
               very fast search engine



Logstash      = a separate application (like a data pipeline)
               runs on port 5044
               collects logs FROM your services
               processes/formats them
               sends TO Elasticsearch



Kibana        = a separate application (like a dashboard UI)
               runs on port 5601
               connects TO Elasticsearch
               shows beautiful UI to search/visualize logs
               similar to RabbitMQ management UI



WITHOUT ELK:
Your services → console.log → terminal window
→ 8 services = 8 terminal windows
→ can't search across them
→ lost when terminal closes 💥

WITH ELK:
Your services → Winston logger → Logstash → Elasticsearch → Kibana UI
→ ALL logs in ONE place ✅
→ searchable ✅
→ persistent ✅
→ beautiful dashboard ✅



NOT installed on Windows directly
NOT installed on WSL directly
RUNS inside Docker containers

Just like RabbitMQ:
→ you ran: docker run rabbitmq
→ RabbitMQ ran inside Docker container
→ you accessed UI at localhost:15672

Same for ELK:
→ docker-compose up
→ Elasticsearch runs in container → port 9200
→ Logstash runs in container      → port 5044
→ Kibana runs in container        → port 5601
→ access Kibana UI at localhost:5601 ✅



Option 1 — Winston HTTP transport:
Service → Winston → directly POSTs logs to Logstash HTTP endpoint

Option 2 — Log files + Filebeat:
Service → Winston → writes to log FILE
Filebeat (agent) → reads log file → sends to Logstash

We'll use Option 1 — simpler, no extra agent needed ✅



