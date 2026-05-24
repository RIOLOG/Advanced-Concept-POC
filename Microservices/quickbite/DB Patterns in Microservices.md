DB Patterns in Microservices

Pattern 1 — DB per Service ✅ (recommended)
Restaurant Service → own MongoDB instance
Order Service      → own MongoDB instance
Payment Service    → own MongoDB instance
Delivery Service   → own MongoDB instance

Each service:
Owns its schema completely
Nobody else can access its DB directly
Other services get data via API calls only



Pattern 2 — Shared DB ⚠️ (anti-pattern but sometimes used)
Restaurant Service ─┐
Order Service      ─┤→ Shared MongoDB
Payment Service    ─┘

But each service uses DIFFERENT collections/schemas
When used:
→ Small teams, early stage startup
→ Migration from monolith
→ Tight deadline
→ But plan to separate later


Problems:
→ Schema changes affect everyone ❌
→ Services can accidentally read each other's data ❌
→ Defeats purpose of microservices ❌


Distributed Transactions — The Big Problem:
What is it?
Place Order involves:
→ Create order record (Order DB)
→ Deduct payment (Payment DB)
→ Assign delivery (Delivery DB)

All three must succeed or ALL must rollback

In monolith:
BEGIN TRANSACTION
  insert order
  deduct payment
  assign delivery
COMMIT ✅ or ROLLBACK ❌



In microservices:
THREE separate databases
NO single transaction possible 💥


Solution 1 — 2 Phase Commit (2PC):
Phase 1 — PREPARE:
Coordinator → "Can you commit?" → all services
  Order Service    → locks record → "ready" ✅
  Payment Service  → locks record → "ready" ✅
  Delivery Service → locks record → "ready" ✅


Phase 2 — COMMIT:
All ready → Coordinator → "COMMIT!"
  All commit together ✅


If ANY says "no":
Coordinator → "ROLLBACK!"
  All rollback ✅


Problems with 2PC:
→ Blocking — all services LOCKED during transaction ❌
→ Coordinator fails → all services stuck forever ❌
→ Network timeout → unclear state ❌
→ Not practical at scale ❌
→ Almost never used in modern microservices

Solution 2 — Saga Pattern ✅ (what we built!):
Already covered in Lecture 3! ✅
→ Orchestration Saga
→ Choreography Saga
→ Compensating transactions

W