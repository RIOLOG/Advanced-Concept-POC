What this service will do:

Process payment for an order
Can succeed or fail — we'll control this via request
Has a refund endpoint — used for Saga compensation
Registers itself in Service Registry




Orchestrator → POST /payments/process → Payment Service
                                      → success ✅ or failure ❌

Orchestrator → POST /payments/refund  → Payment Service (compensation)


