Orchestration & Choreography

Orchestration → easier to understand (central controller, clear flow)
Choreography → easier to understand AFTER orchestration (you'll see why events are better)



The Problem We're Solving:
Placing an order involves MULTIPLE steps across MULTIPLE services:
Step 1 → Create Order
Step 2 → Verify Restaurant
Step 3 → Process Payment
Step 4 → Assign Delivery
Step 5 → Notify Customer



What if Step 3 (Payment) fails?
Step 1 ✅ order created
Step 2 ✅ restaurant verified
Step 3 ❌ payment failed
        ↓
Now what?
→ Order is created but payment failed
→ Restaurant is expecting order but nothing is paid
→ DATA IS INCONSISTENT 💥
-> This is the Distributed Transaction Problem.




What is a Distributed Transaction?

(i) In a single database (monolith):
BEGIN TRANSACTION
  → create order
  → deduct payment
  → assign delivery
COMMIT ✅  (all succeed)
  OR
ROLLBACK ❌ (any fails → everything undone)




(ii) In microservices — no shared database, so no single transaction:

Order Service DB    → separate
Payment Service DB  → separate
Delivery Service DB → separate

No way to ROLLBACK across all three if one fails 💥


Two Solutions:
Solution 1 → 2 Phase Commit (2PC)
Solution 2 → Saga Pattern ← what we'll implement


=> 2 Phase Commit (2PC) — Theory Only:
Phase 1 — PREPARE:
Coordinator asks all services:
"Can you commit?"
→ Order Service    → "yes, ready" ✅
→ Payment Service  → "yes, ready" ✅
→ Delivery Service → "yes, ready" ✅

Phase 2 — COMMIT:
All said yes → Coordinator says "COMMIT!"
→ all commit together ✅

If ANY says "no" in Phase 1:
→ Coordinator says "ROLLBACK!"
→ all rollback ✅


Problems with 2PC:
→ Blocking protocol — all services locked during transaction
→ Coordinator failure → all services stuck forever
→ Not practical for microservices at scale
→ Rarely used in modern microservices ❌



=> Saga Pattern — What we'll build:
Saga breaks one big transaction into:
Multiple small LOCAL transactions

Each with a COMPENSATING transaction (undo action)
Step 1 → Create Order        | Compensate: Cancel Order
Step 2 → Verify Restaurant   | Compensate: Release Restaurant


Step 3 → Process Payment     | Compensate: Refund Payment
Step 4 → Assign Delivery     | Compensate: Unassign Agent
Step 5 → Notify Customer     | Compensate: Send Failure Notification


Happy path:
Step 1 ✅ → Step 2 ✅ → Step 3 ✅ → Step 4 ✅ → Step 5 ✅
Order complete! 🎉


Failure path (payment fails):
Step 1 ✅ → Step 2 ✅ → Step 3 ❌ FAILED
                              ↓
              Run compensations BACKWARDS:
              Compensate Step 2 → release restaurant
              Compensate Step 1 → cancel order
              Notify customer → "payment failed" ✅



Orchestration vs Choreography for Saga:
Orchestration:
Central Orchestrator controls everything:

Orchestrator → "Step 1: Create Order" → Order Service
Orchestrator → "Step 2: Verify Restaurant" → Restaurant Service
Orchestrator → "Step 3: Process Payment" → Payment Service
              ← Payment FAILED
Orchestrator → "Compensate Step 2" → Restaurant Service
Orchestrator → "Compensate Step 1" → Order Service
Orchestrator → "Notify failure" → Notification Service



Choreography:
No central controller — services react to events:

Order Service publishes → order.created
  Restaurant Service listens → verifies → publishes restaurant.verified
    Payment Service listens → processes → publishes payment.failed ❌
      Order Service listens → cancels order → publishes order.cancelled
        Restaurant Service listens → releases → publishes restaurant.released
          Notification Service listens → notifies customer ✅



Pros & Cons:
OrchestrationChoreographyVisibility✅ Easy to see full flow❌ Hard to traceCoupling❌ Orchestrator knows everyone✅ Services loosely coupledDebugging✅ One place to check❌ Events scattered everywhereSingle point of failure❌ Orchestrator goes down = broken✅ No single pointScalability❌ Orchestrator can bottleneck✅ Each service scales independentlyComplexity✅ Simple to understand❌ Hard to reason about




Use Orchestration when:
→ Complex workflows with many steps
→ Need clear audit trail
→ Steps depend on each other sequentially
→ Team needs easy debugging
→ Example: Bank loan approval, Order processing

Use Choreography when:
→ Simple event driven flows
→ Teams own services independently
→ High scale needed
→ Services should be loosely coupled
→ Example: User signup triggers multiple independent actions




Orchestration (what we built):
Orchestrator → tells Restaurant Service what to do
Orchestrator → tells Payment Service what to do
Orchestrator → tells Delivery Service what to do
ONE brain controls everything

Choreography (what we'll build):
No central brain
Each service REACTS to events
Services don't know about each other
They only know about EVENTS



In Orchestration, the Orchestrator is the "brain" that controls the flow of the saga. It tells each service what to do and when. This makes it easier to understand the overall flow, but it creates tight coupling between services and a single point of failure.


In Choreography, there is no central controller. Each service listens for events and reacts accordingly. This leads to loose coupling and better scalability, but it can be harder to trace the flow of the saga and debug issues since the logic is distributed across services.



ORCHESTRATION:
Orchestrator → "verify restaurant" → Restaurant Service
Orchestrator → "process payment"  → Payment Service
Orchestrator → "assign delivery"  → Delivery Service

CHOREOGRAPHY:
Order Service    publishes → order.created
Restaurant Service listens → verifies → publishes → restaurant.verified
Payment Service    listens → processes → publishes → payment.processed
Delivery Service   listens → assigns → publishes → delivery.assigned
Notification Service listens → notifies customer ✅


Service          Listens to              Publishes
─────────────────────────────────────────────────────
Order Service  → (start)              → order.created
Restaurant     → order.created        → restaurant.verified / restaurant.failed
Payment        → restaurant.verified  → payment.processed / payment.failed
Delivery       → payment.processed    → delivery.assigned / delivery.failed
Notification   → delivery.assigned    → (end — notify success)
               → *.failed             → (end — notify failure)









Orchestration response:
→ waits for ALL steps to complete
→ returns full order with delivery + payment details
→ 1.5 seconds response time

Choreography response:
→ returns IMMEDIATELY after publishing one event
→ returns just orderId + pending status
→ 50ms response time ✅
→ rest happens in background




Failure handling difference:
ORCHESTRATION failure:
→ Orchestrator detects failure immediately
→ Runs compensations in same process
→ Returns failure response to client
→ Client knows exactly what went wrong ✅
→ Easy to implement rollback

CHOREOGRAPHY failure:
→ Payment Service publishes payment.failed
→ Notification Service notifies customer
→ BUT order status never updated! ⚠️
→ Client got 202 already
→ How does client know it failed?
→ Must poll GET /orders/:id OR use WebSocket


The problem with our choreography failure:
Client calls POST /orders/choreography
→ gets 202 immediately ✅
→ shouldFail: true → payment fails in background

But:
→ order.status is still 'pending' in Order Service
→ client has no way to know payment failed
→ unless they poll GET /orders/:id

In real world:
→ Each service would also call back to Order Service
   to update order status
→ OR use WebSocket to push status to client
→ OR client polls order status endpoint
This is one of the real challenges of choreography — harder to track overall state. ✅



When to use which — final answer:
Use ORCHESTRATION when:
✅ Complex multi-step workflow
✅ Need compensation (Saga pattern)
✅ Steps depend on each other
✅ Need full audit trail
✅ Team needs easy debugging
✅ Example: Order placement, Bank loan, Booking system

Use CHOREOGRAPHY when:
✅ Simple event notifications
✅ Services are truly independent
✅ High scalability needed
✅ Teams own services separately
✅ No compensation needed
✅ Example: User signup → send welcome email + create profile + send Slack notification




Choreography CAN have saga compensation
→ Payment fails → publishes payment.failed
→ Restaurant Service listens → reverts its changes
→ Order Service listens → cancels order
→ This IS choreography-based saga ✅

What I was talking about — different problem:
The problem I mentioned is not about reverting changes — it's about client knowing the final status.
ORCHESTRATION:
Client calls POST /orders/saga
→ waits...
→ gets back FINAL result:
   { success: true, status: "confirmed" }  ✅
   OR
   { success: false, status: "cancelled" } ✅
Client KNOWS exactly what happened ✅

CHOREOGRAPHY:
Client calls POST /orders/choreography
→ gets 202 immediately
→ { status: "pending" }
→ Client has NO idea what's happening next
→ Payment failed in background?
→ Delivery failed in background?
→ Client doesn't know! ⚠️

So the TWO separate problems in Choreography:
Problem 1 — Compensation (what you asked):
CAN be done in choreography ✅
→ payment.failed published
→ Order Service listens → cancels order
→ Restaurant Service listens → releases restaurant
→ Works fine! ✅

Problem 2 — Client knowing final status:
This is the REAL challenge ⚠️
→ Client got 202 immediately
→ Everything happens in background
→ How does client know order is confirmed or cancelled?

Solutions:
→ Polling: client calls GET /orders/:id every 5 seconds
→ WebSocket: server pushes status update to client
→ SSE (Server-Sent Events): server streams updates to client

Let me show the full choreography saga properly:
What our current choreography is missing — Order Service should also listen to final events and update order status:
js// Order Service should ALSO listen to:
delivery.assigned → update order status to 'confirmed'
payment.failed    → update order status to 'cancelled'
delivery.failed   → update order status to 'cancelled'
restaurant.failed → update order status to 'cancelled'
So full choreography saga looks like:
payment.failed published
        ↓
Order Service listens → cancels order (status: cancelled) ✅
        ↓
Notification Service listens → tells customer ✅
        ↓
Client polls GET /orders/:id → sees status: cancelled ✅