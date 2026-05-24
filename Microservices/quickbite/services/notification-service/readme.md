Order Service → RabbitMQ Queue → Notification Service
(publisher)      (message broker)    (consumer)






The Notification Service listens to the RabbitMQ queue for messages published by the Order Service. When a new order is placed, the Order Service sends a message to the RabbitMQ queue, which is then consumed by the Notification Service. The Notification Service processes the message and sends a notification to the user about their order status.


Why only amqplib? — Notification Service doesn't expose HTTP APIs. It only listens to RabbitMQ. No Express needed.


Order Service (Producer):
→ connects to RabbitMQ
→ creates exchange: order_exchange
→ publishes message to routing key: order.placed
→ disconnects (fire and forget)

Notification Service (Consumer):
→ connects to RabbitMQ
→ creates same exchange: order_exchange
→ creates queue: notification_queue
→ binds queue to routing key: order.placed
→ listens forever...
→ message arrives → process it



Connection vs Channel — what's the difference?

Connection = TCP connection to RabbitMQ server
           = expensive to create
           = one per application

Channel    = virtual connection INSIDE a connection
           = cheap to create
           = one per operation/thread
           = all actual work happens on channel
Think of it like:
Connection = pipe from your house to water supply (one big pipe)
Channel    = individual taps inside your house (multiple taps, one pipe)





Order Service          RabbitMQ           Notification Service
(Publisher)            (Broker)           (Consumer)
     |                    |                      |
     |---publish event--→ |                      |
     |   "order.placed"   |                      |
     |                    |---delivers message--→ |
     |                    |                      |--- processNotification()
     |                    |                      |--- console.log (POC)
     |                    |                      |--- real email (production)
     |                    |      ←----ACK---------| 
     |                    |  "done, remove it"   |





