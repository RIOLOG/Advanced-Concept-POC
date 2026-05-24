What if API Gateway or BFF goes down?
First — why we didn't register them:
Service Registry = helps services FIND each other

API Gateway → nothing needs to FIND gateway via registry
              clients call it directly via hardcoded URL

BFF → nothing needs to FIND BFF via registry
      clients call it directly via hardcoded URL
Registry is for internal service-to-service discovery.
Gateway and BFF are externally facing — clients know their URL directly.

But what if they GO DOWN?
You are absolutely right — this is a real problem. Here's how real world handles it:
For API Gateway going down:
User → calls gateway → gateway is DOWN → user gets error 💥
Solution in real world:
                    Load Balancer (AWS ELB / Nginx)
                    /          |          \
              Gateway1    Gateway2    Gateway3
              :3003        :3003        :3003
              (running)    (DOWN)      (running)
You run multiple instances of gateway behind a Load Balancer. If one goes down, Load Balancer routes to healthy ones automatically.
User → Load Balancer → picks healthy Gateway instance → continues ✅
For BFF going down:
Same solution — multiple instances behind Load Balancer

Mobile App → Load Balancer → BFF-Mobile instance 1 (running) ✅
                           → BFF-Mobile instance 2 (DOWN)    ❌ skipped

In our POC vs Real Life:
Our POCReal LifeGatewaySingle instanceMultiple instances behind LBBFFSingle instanceMultiple instances behind LBIf goes downEverything breaksLB routes to healthy instanceHow detectedNobody checksHealth checks on Load Balancer

Why we didn't do this in POC:
Running multiple instances + Load Balancer is infrastructure concern — not microservices concept. That's DevOps/Kubernetes territory. Our POC focuses on concepts, not infrastructure resilience. ✅