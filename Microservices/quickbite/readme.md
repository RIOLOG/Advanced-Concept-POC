
### Yes — Each is a **completely separate project** running on its own port.

Think of it like this — in real world, each of these would be on a **different server/machine**. In our local machine, we simulate that using **different ports**.

---

### Our Port Map:

| Service | Port | What it does |
|---|---|---|
| **Service Registry** | `3000` | Phonebook — tracks all services |
| **Restaurant Service** | `3001` | Manages restaurants & menu |
| **Order Service** | `3002` | Places & tracks orders |
| **API Gateway** | `3003` | Single entry point for all |
| **BFF Mobile** | `3004` | Mobile tailored responses |
| **BFF Web** | `3005` | Web tailored responses |

---

### How they talk to each other:

```
You (Postman)
      ↓
API Gateway :3003          ← you always hit this
      ↓
BFF-Mobile :3004  OR  BFF-Web :3005    ← gateway forwards here
      ↓
Restaurant :3001  OR  Order :3002      ← BFF forwards here
      ↑
Service Registry :3000     ← everyone registers here on startup
```

---




//Communication Between Microservices 🔗
## Lecture 2 — Communication Between Microservices 🔗

Before touching any code — let's understand the theory first since you asked for theory before hands-on.

---

## Sync vs Async — The Core Difference:

```
Sync — You call, you WAIT for answer:
You → "Hey what's the menu?" → wait... wait... → "Here it is!" → you continue

Async — You call, you DON'T wait:
You → "Hey send notification to user" → you continue immediately
                                        notification sends in background
```

Real life example:
```
Sync  = Phone call   → you wait on line for answer
Async = WhatsApp msg → you send and go do other things
```

---

## Sync Communication ✅

### How it works:
```
Order Service → HTTP request → Restaurant Service
              ← HTTP response ←
(waits here until response comes back)
```

### When to use:
| Situation | Example |
|---|---|
| Need immediate answer | Check if restaurant is open before placing order |
| Data needed for next step | Get menu prices to calculate total |
| Validation required | Check if item exists before adding to cart |

### Types:
| Type | Tool in Node.js | When |
|---|---|---|
| REST/HTTP | Axios | Standard service to service calls |
| gRPC | @grpc/grpc-js | High performance, internal services |

### Problems with Sync:
```
Order Service → calls Restaurant Service → calls Menu Service → calls Price Service
                                                                      ↓
                                                               Price Service DOWN
                                                                      ↓
                                                         Menu Service waiting...
                                                                      ↓
                                                    Restaurant Service waiting...
                                                                      ↓
                                                         Order Service waiting...
                                                                      ↓
                                                              User sees timeout 💥
```
This is called **cascading failure** — one service down breaks everything.

---

## Async Communication ✅

### How it works:
```
Order Service → drops message in RabbitMQ queue → continues immediately
                                    ↓
                        Notification Service picks it up
                        sends email/SMS in background
```

### When to use:
| Situation | Example |
|---|---|
| Response not needed immediately | Send order confirmation email |
| Heavy processing | Generate invoice PDF |
| Multiple services need same event | Order placed → notify user + update analytics + alert restaurant |
| Avoid cascading failures | If notification service is down, order still works |

### Types:
| Type | Tool | When |
|---|---|---|
| Message Queue | **RabbitMQ** | One-to-one, task queues |
| Event Streaming | **Kafka** | One-to-many, high volume |

---

## RabbitMQ Core Concepts:

```
Producer → Exchange → Queue → Consumer
```

| Part | What it is | Our example |
|---|---|---|
| **Producer** | Sends message | Order Service |
| **Exchange** | Routes message to correct queue | Direct exchange |
| **Queue** | Stores message until consumed | order_notifications |
| **Consumer** | Receives and processes message | Notification Service |

### Exchange Types:
| Type | How it routes | When |
|---|---|---|
| **Direct** | Exact routing key match | One service to one queue |
| **Fanout** | Broadcasts to ALL queues | One event → many services |
| **Topic** | Pattern matching | `order.*` matches `order.placed`, `order.cancelled` |
| **Headers** | Based on message headers | Complex routing rules |

---
