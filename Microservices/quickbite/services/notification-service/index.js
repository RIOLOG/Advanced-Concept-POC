// //CODE FOR NOTIFICATION SERVICE with Orchestration (RabbitMQ)
// //amqplib is a Node.js library used to communicate with RabbitMQ.
// const amqplib = require('amqplib');

// // RabbitMQ connection URL
// // Since we're using Docker locally:
// const RABBITMQ_URL = 'amqp://guest:guest@localhost:5672';
// //const RABBITMQ_URL = 'amqp://guest:guest@127.0.0.1:5672';

// // Exchange and queue config
// const EXCHANGE_NAME = 'order_exchange';    // where messages are published TO
// const EXCHANGE_TYPE = 'topic';             // routing by pattern matching
// const QUEUE_NAME    = 'notification_queue'; // where THIS service listens
// const ROUTING_KEY   = 'order.placed';      // pattern we care about




// // EXCHANGE_NAME = 'order_exchange'
// // → All order related events go through this exchange
// // → One exchange can handle multiple event types:
// //    order.placed, order.cancelled, order.delivered


// // EXCHANGE_TYPE = 'topic'
// // → Allows pattern matching on routing keys
// // → 'order.*'  matches order.placed, order.cancelled, order.delivered
// // → '*.placed' matches order.placed, delivery.placed
// // → Most flexible for our use case ✅


// // QUEUE_NAME = 'notification_queue'
// // → This is Notification Service's personal mailbox
// // → Messages sit here until Notification Service picks them up
// // → Even if Notification Service is down — messages wait in queue ✅


// // ROUTING_KEY = 'order.placed'
// // → Notification Service only cares about order.placed events
// // → Ignores order.cancelled etc (for now)




// // Connect to RabbitMQ and set up channel
// const connectToRabbitMQ = async () => {
//   try {
//     // Step 1 — establish connection to RabbitMQ server
//     // Creates a TCP connection from Node.js → RabbitMQ server.
//     const connection = await amqplib.connect(RABBITMQ_URL);
//     console.log('✅ Connected to RabbitMQ');



//     // Step 2 — create a channel (like a session inside connection)
//     // Channels are where we do most of the work: declare exchanges/queues, publish/consume messages.
//     // Creates a communication channel inside the connection.
//     const channel = await connection.createChannel();
//     console.log('✅ Channel created');


//     // Step 3 — declare exchange
//     // idempotent — if already exists, does nothing
//     // Exchange receives messages from producers.
//     // It routes messages to queues based on routing keys and exchange type.
//     //Type	Meaning
//     // direct	exact routing key
//     // fanout	broadcast
//     // topic	pattern matching
//     // headers	header-based
//     await channel.assertExchange(EXCHANGE_NAME, EXCHANGE_TYPE, {
//       durable: true  // exchange survives RabbitMQ restart
//     });
//     console.log(`✅ Exchange declared: ${EXCHANGE_NAME}`);



//     // Step 4 — declare queue
//     // idempotent — if already exists, does nothing
//     // Queue receives messages from exchange.
//     // Messages sit in queue until consumed by a service.

//     await channel.assertQueue(QUEUE_NAME, {
//       durable: true  // queue survives RabbitMQ restart
//     });
//     console.log(`✅ Queue declared: ${QUEUE_NAME}`);



//     // Step 5 — bind queue to exchange with routing key
//     // Binding connects a queue to an exchange with a specific routing key.
//     // This tells RabbitMQ to route messages with the matching routing key to this queue.
//     await channel.bindQueue(QUEUE_NAME, EXCHANGE_NAME, ROUTING_KEY);
//     console.log(`✅ Queue bound: ${QUEUE_NAME} → ${ROUTING_KEY}`);


//     // Step 6 — handle connection errors
//     connection.on('error', (err) => {
//       console.error('❌ RabbitMQ connection error:', err.message);
//       setTimeout(connectToRabbitMQ, 5000); // retry after 5 seconds
//     });

//     connection.on('close', () => {
//       console.error('❌ RabbitMQ connection closed. Retrying...');
//       setTimeout(connectToRabbitMQ, 5000); // retry after 5 seconds
//     });

//     return channel;

//   } catch (error) {
//     console.error('❌ Failed to connect to RabbitMQ:', error.message);
//     console.log('🔄 Retrying in 5 seconds...');
//     setTimeout(connectToRabbitMQ, 5000); // retry after 5 seconds
//   }
// };


// //RabbitMQ consumer service.
// // Process the notification based on event type
// const processNotification = (eventType, data) => {
//   switch(eventType) {

//     case 'order.placed':
//       console.log('📧 Sending notification...');
//       console.log(`   To Customer : ${data.customerId}`);
//       console.log(`   Order ID    : ${data.orderId}`);
//       console.log(`   Restaurant  : ${data.restaurantId}`);
//       console.log(`   Total       : ₹${data.totalAmount}`);
//       console.log(`   Status      : ${data.status}`);
//       console.log(`   Message     : Your order #${data.orderId} has been placed successfully!`);
//       break;

//     case 'order.cancelled':
//       console.log('📧 Sending cancellation notification...');
//       console.log(`   To Customer : ${data.customerId}`);
//       console.log(`   Order ID    : ${data.orderId}`);
//       console.log(`   Message     : Your order #${data.orderId} has been cancelled.`);
//       break;

//     default:
//       console.log(`⚠️ Unknown event type: ${eventType}`);
//   }
// };


// // Start consuming messages from queue
// const startConsuming = async (channel) => {
//   console.log(`👂 Listening for messages on queue: ${QUEUE_NAME}`);

//   // prefetch(1) = process ONE message at a time
//   // don't pick up next message until current one is done
//   channel.prefetch(1);

//   channel.consume(QUEUE_NAME, (message) => {

//     if (!message) {
//       console.log('⚠️ Received null message');
//       return;
//     }

//     try {
//       // Step 1 — parse message content
//       const content = JSON.parse(message.content.toString());
//       const { eventType, data } = content;

//       console.log(`\n📩 Message received: ${eventType}`);

//       // Step 2 — process notification
//       processNotification(eventType, data);

//       // Step 3 — acknowledge message
//       // tells RabbitMQ "I processed this, remove it from queue"
//       channel.ack(message);
//       console.log(`✅ Message acknowledged\n`);

//     } catch (error) {
//       console.error('❌ Error processing message:', error.message);

//       // nack = negative acknowledge
//       // tells RabbitMQ "I failed, put it back in queue"
//       channel.nack(message, false, true);
//     }
//   });
// };


// // Without ACK/NACK:
// // → RabbitMQ sends message to consumer
// // → consumer receives it
// // → consumer crashes while processing
// // → message is GONE forever 💥

// // With ACK:
// // → RabbitMQ sends message to consumer
// // → consumer receives it
// // → consumer processes successfully
// // → consumer sends ACK → "done, remove from queue" ✅
// // → RabbitMQ removes message

// // With NACK:
// // → RabbitMQ sends message to consumer
// // → consumer receives it
// // → consumer FAILS while processing
// // → consumer sends NACK → "failed, put back" ✅
// // → RabbitMQ puts message back in queue
// // → another consumer picks it up



// // Start notification service
// const start = async () => {
//   console.log('🔔 Notification Service starting...');

//   const channel = await connectToRabbitMQ();

//   if (channel) {
//     await startConsuming(channel);
//     console.log('🔔 Notification Service ready!');
//   }
// };

// start();















//////// NOTIFICATION CODE WITH choreography (RabbitMQ)

const amqplib = require('amqplib');

const RABBITMQ_URL  = 'amqp://guest:guest@localhost:5672';
const EXCHANGE_NAME = 'order_exchange';
const EXCHANGE_TYPE = 'topic';
const QUEUE_NAME    = 'notification_queue';

// ─── Connect to RabbitMQ ──────────────────────────────
const connectToRabbitMQ = async () => {
  try {
    const connection = await amqplib.connect(RABBITMQ_URL);
    console.log('✅ Connected to RabbitMQ');

    const channel = await connection.createChannel();
    console.log('✅ Channel created');

    // Declare exchange
    await channel.assertExchange(EXCHANGE_NAME, EXCHANGE_TYPE, {
      durable: true
    });

    // Declare queue
    await channel.assertQueue(QUEUE_NAME, { durable: true });
    console.log(`✅ Queue declared: ${QUEUE_NAME}`);

    // Bind to ALL events we care about
    const bindings = [
      'order.placed',        // orchestration happy path
      'order.cancelled',     // orchestration failure path
      'delivery.assigned',   // choreography happy path ← NEW
      'restaurant.failed',   // choreography failure ← NEW
      'payment.failed',      // choreography failure ← NEW
      'delivery.failed'      // choreography failure ← NEW
    ];

    // Bind queue to each routing key
    for (const routingKey of bindings) {
      await channel.bindQueue(QUEUE_NAME, EXCHANGE_NAME, routingKey);
      console.log(`✅ Bound to: ${routingKey}`);
    }

    console.log(`\n👂 Notification Service listening for all events...\n`);

    // Handle connection errors
    connection.on('error', (err) => {
      console.error('❌ RabbitMQ error:', err.message);
      setTimeout(connectToRabbitMQ, 5000);
    });

    connection.on('close', () => {
      console.error('❌ RabbitMQ closed. Retrying...');
      setTimeout(connectToRabbitMQ, 5000);
    });

    return channel;

  } catch (error) {
    console.error('❌ Failed to connect:', error.message);
    setTimeout(connectToRabbitMQ, 5000);
  }
};

// ─── Process Notification ─────────────────────────────
const processNotification = (eventType, data) => {
  switch (eventType) {

    // ── Orchestration happy path ──
    case 'order.placed':
      console.log('📧 [ORCHESTRATION] Order confirmation:');
      console.log(`   Customer : ${data.customerId}`);
      console.log(`   Order    : #${data.orderId}`);
      console.log(`   Total    : ₹${data.totalAmount}`);
      console.log(`   Status   : ${data.status}`);
      console.log(`   Message  : Your order #${data.orderId} is confirmed! 🎉`);
      break;

    // ── Orchestration failure path ──
    case 'order.cancelled':
      console.log('📧 [ORCHESTRATION] Order cancellation:');
      console.log(`   Customer : ${data.customerId}`);
      console.log(`   Order    : #${data.orderId}`);
      console.log(`   Reason   : ${data.reason}`);
      console.log(`   Message  : Sorry, your order #${data.orderId} was cancelled ❌`);
      break;

    // ── Choreography happy path ──
    case 'delivery.assigned':
      console.log('📧 [CHOREOGRAPHY] Order confirmed with delivery:');
      console.log(`   Customer  : ${data.customerId}`);
      console.log(`   Order     : #${data.orderId}`);
      console.log(`   Total     : ₹${data.totalAmount}`);
      console.log(`   Agent     : ${data.delivery?.agent?.name}`);
      console.log(`   Vehicle   : ${data.delivery?.agent?.vehicle}`);
      console.log(`   ETA       : ${data.delivery?.estimatedTime}`);
      console.log(`   Txn       : ${data.transactionId}`);
      console.log(`   Message   : Your order is confirmed! Agent on the way 🚗`);
      break;

    // ── Choreography failure paths ──
    case 'restaurant.failed':
      console.log('📧 [CHOREOGRAPHY] Restaurant failure:');
      console.log(`   Customer : ${data.customerId}`);
      console.log(`   Order    : #${data.orderId}`);
      console.log(`   Reason   : ${data.reason}`);
      console.log(`   Message  : Sorry, restaurant not available ❌`);
      break;

    case 'payment.failed':
      console.log('📧 [CHOREOGRAPHY] Payment failure:');
      console.log(`   Customer : ${data.customerId}`);
      console.log(`   Order    : #${data.orderId}`);
      console.log(`   Reason   : ${data.reason}`);
      console.log(`   Message  : Sorry, payment failed. Please retry ❌`);
      break;

    case 'delivery.failed':
      console.log('📧 [CHOREOGRAPHY] Delivery failure:');
      console.log(`   Customer : ${data.customerId}`);
      console.log(`   Order    : #${data.orderId}`);
      console.log(`   Reason   : ${data.reason}`);
      console.log(`   Message  : Sorry, no delivery agents available ❌`);
      break;

    default:
      console.log(`⚠️ Unknown event: ${eventType}`);
  }
};

// ─── Start Consuming ──────────────────────────────────
const startConsuming = async (channel) => {
  console.log(`👂 Listening on queue: ${QUEUE_NAME}`);

  channel.prefetch(1);

  channel.consume(QUEUE_NAME, (message) => {
    if (!message) return;

    try {
      const content = JSON.parse(message.content.toString());
      const { eventType, data } = content;

      console.log(`\n📩 Event received: ${eventType}`);
      processNotification(eventType, data);

      channel.ack(message);
      console.log(`✅ Acknowledged\n`);

    } catch (error) {
      console.error('❌ Error:', error.message);
      channel.nack(message, false, true);
    }
  });
};

// ─── Start Service ────────────────────────────────────
const start = async () => {
  console.log('🔔 Notification Service starting...');
  const channel = await connectToRabbitMQ();
  if (channel) {
    await startConsuming(channel);
    console.log('🔔 Notification Service ready!\n');
  }
};

start();





// Order Service   → order.created
//       ↓
// Restaurant      → restaurant.verified / restaurant.failed
//       ↓                                       ↓
// Payment         → payment.processed    Notification ← restaurant.failed
//       ↓         → payment.failed
// Delivery        → delivery.assigned    Notification ← payment.failed
//       ↓         → delivery.failed
// Notification ← delivery.assigned       Notification ← delivery.failed