rchestrator.js = THE BRAIN of order workflow
→ knows ALL steps
→ calls each service in correct ORDER
→ if anything fails → runs compensations BACKWARDS





What each method represents:
createOrder()       → Step 1
→ no service call needed
→ just creates order object locally
→ saves to orders array
→ marks saga as 'in-progress'

verifyRestaurant()  → Step 2
→ calls Restaurant Service via HTTP
→ checks "does this restaurant exist?"
→ if restaurant not found → throws error → saga stops

processPayment()    → Step 3
→ calls Payment Service via HTTP
→ processes payment for order
→ stores paymentId + transactionId on order
→ shouldFail flag → lets us simulate failure

assignDelivery()    → Step 4
→ calls Delivery Service via HTTP
→ assigns available agent to order
→ stores delivery info on order

notifyCustomer()    → Step 5
→ publishes event to RabbitMQ
→ Notification Service picks it up
→ non-critical → failure doesn't stop saga

How they connect together:
runSaga() ← main function (Part 4 — coming next)
  │
  ├── calls createOrder()        → order created locally
  │
  ├── calls verifyRestaurant()   → HTTP → Restaurant Service
  │
  ├── calls processPayment()     → HTTP → Payment Service
  │
  ├── calls assignDelivery()     → HTTP → Delivery Service
  │
  └── calls notifyCustomer()     → RabbitMQ → Notification Service

What steps array tracks:
Each step pushes its result into order.steps:
jsorder.steps = [
  { step: 2, name: 'verifyRestaurant', status: 'success' },
  { step: 3, name: 'processPayment',   status: 'success' },
  { step: 4, name: 'assignDelivery',   status: 'success' },
  { step: 5, name: 'notifyCustomer',   status: 'success' }
]
This gives you full audit trail — you can see exactly which steps ran and which failed. This is one of the biggest advantages of Orchestration. ✅




