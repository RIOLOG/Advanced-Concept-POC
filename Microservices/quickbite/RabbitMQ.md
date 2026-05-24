RabbitMQ — Persistence & Memory
RabbitMQ is a message broker (implements AMQP protocol).
Core Concepts:
Producer → Exchange → Queue → Consumer

Exchange decides routing (Direct, Topic, Fanout, Headers)
Queue stores messages
Consumer picks up messages

Persistence in RabbitMQ:
By default, queues and messages are in-memory — if RabbitMQ restarts, everything is lost!
To make them survive restarts:
WhatHow to persistQueueDeclare with durable: trueMessageSend with delivery_mode: 2 (persistent)ExchangeDeclare with durable: true
Even with durable queues, there's a small window where messages in memory haven't been written to disk yet. For 100% guarantee → use Publisher Confirms.
Memory in RabbitMQ:

RabbitMQ has a memory threshold (default 40% of RAM)
When it hits that limit → it blocks producers (flow control) and starts writing to disk
This is called memory alarm
Configure via vm_memory_high_watermark




RabbitMQ Core Concepts:
Producer → Exchange → Queue → Consumer
PartWhat it isOur exampleProducerSends messageOrder ServiceExchangeRoutes message to correct queueDirect exchangeQueueStores message until consumedorder_notificationsConsumerReceives and processes messageNotification Service




RabbitMQ Persistence & Memory 
RabbitMQ is running
100 messages in queue
RabbitMQ crashes / restarts
→ What happens to those 100 messages?

Default answer: GONE forever 💥
With persistence: Still there ✅


Three Levels of Persistence:
Level 1 — Exchange Durability:
jschannel.assertExchange('order_exchange', 'topic', {
  durable: true   ✅ survives restart
  durable: false  ❌ gone on restart
})
Level 2 — Queue Durability:
jschannel.assertQueue('notification_queue', {
  durable: true   ✅ queue definition survives restart
  durable: false  ❌ queue gone on restart
})
Level 3 — Message Persistence:
jschannel.publish(exchange, routingKey, buffer, {
  persistent: true   ✅ message written to disk
  persistent: false  ❌ message only in memory
})

All THREE needed together:
durable exchange  + durable queue  + persistent message = fully survives restart ✅

durable exchange  + durable queue  + persistent: false  = queue survives but messages lost ❌
durable exchange  + durable: false + persistent: true   = queue gone, messages gone ❌
durable: false    + durable queue  + persistent: true   = exchange gone, nothing works ❌




RabbitMQ Memory Management:
How RabbitMQ uses memory:
Messages arrive → stored in MEMORY first (fast) ✅
Memory fills up → written to DISK (slower) ⚠️
Memory alarm    → blocks ALL publishers 🚨
Memory Threshold:
Default: 40% of total RAM

Example: 8GB RAM machine
→ Memory threshold = 3.2GB
→ RabbitMQ uses up to 3.2GB for messages
→ Above 3.2GB → MEMORY ALARM triggered
→ All publishers BLOCKED until memory drops
What happens during memory alarm:
Normal state:
Producer → publishes freely → messages go to queue ✅

Memory alarm triggered:
Producer → tries to publish → BLOCKED ⚠️
         → connection paused
         → waits until memory drops below threshold

Consumer → still works ✅ (consuming reduces memory)



Dead Letter Queue (DLQ):
What is it?
Message fails processing 3 times → where does it go?

Without DLQ:
→ nack with requeue: true → back to main queue → tried again forever 🔄
→ nack with requeue: false → message DELETED 💥

With DLQ:
→ failed messages go to dead_letter_queue
→ you can inspect them later


Key concepts:
ConceptWhat it meansdurable: trueQueue/Exchange survives restartpersistent: trueMessage written to diskvm_memory_high_watermarkMemory threshold before alarmMemory alarmPublishers blocked, consumers still workDLQParking lot for failed messagesx-message-ttlMessage expiry timenack requeue: falseSend to DLQ instead of retry loop




