Orchestration Saga 🎭

The Orchestrator lives inside Order Service as a separate function. It's the brain that controls the entire order workflow.

Saga Steps we'll orchestrate:
Step 1 → Create Order        (local — no service call)
Step 2 → Verify Restaurant   (call Restaurant Service)
Step 3 → Process Payment     (call Payment Service)
Step 4 → Assign Delivery     (call Delivery Service)
Step 5 → Notify Customer     (publish to RabbitMQ)


The Orchestrator will call each service in sequence. If any step fails, it will trigger compensating actions to undo previous steps, ensuring data consistency across the system.

If Step 2 fails → Compensate Step 1 (cancel order)
If Step 3 fails → Compensate Step 2 (nothing to undo for restaurant)
                → Compensate Step 1 (cancel order)
If Step 4 fails → Compensate Step 3 (refund payment)
                → Compensate Step 1 (cancel order)



Visual flow:
START
  ↓
Step 1: Create Order ──── fails? ──→ END (no compensation needed)
  ↓ success
Step 2: Verify Restaurant ── fails? ──→ Cancel Order → END
  ↓ success
Step 3: Process Payment ── fails? ──→ Cancel Order → END
  ↓ success
Step 4: Assign Delivery ── fails? ──→ Refund Payment → Cancel Order → END
  ↓ success
Step 5: Notify Customer
  ↓
ORDER COMPLETE ✅



