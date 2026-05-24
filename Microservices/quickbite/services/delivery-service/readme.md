What this service will do:

Manages delivery agents
Assigns delivery agent to an order
Called by Order Service synchronously — Order Service waits for response
Registers itself in Service Registry

Order Service → (SYNC) → Delivery Service → assigns agent → returns confirmation
This demonstrates sync communication between microservices. 



POST /orders comes into Order Service
        ↓
Order Service validates input ✅
        ↓
Order Service calls Restaurant Service (SYNC)
→ "does restaurant exist?" ✅
        ↓
Order Service calls Delivery Service (SYNC)
→ "assign me a delivery agent"
→ WAITS for response...
        ↓
Delivery Service finds available agent
→ returns agent details
        ↓
Order Service receives agent details
→ adds to order
→ publishes to RabbitMQ (ASYNC) ← Step 4
→ returns full order to client ✅