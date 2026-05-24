// Part 1 → Setup + Fake orders data
// Part 2 → Helper function to lookup service from registry
// Part 3 → API routes
// Part 4 → Self registration
// Part 5 → Heartbeat + Start server



// Order Service has one extra thing — a helper function to ask registry:
// "Where is restaurant-service?"
// → gets host:port
// → then calls it



// Client Side Discovery
//Order Service (client) → asks Registry → gets address → calls directly


 
require('./tracing'); 
const express = require('express');
const axios = require('axios');
const amqplib = require('amqplib');
const { runSaga } = require('./orchestrator');
const { createLogger } = require('../../shared/logger');

const app = express();
app.use(express.json());


// ─── Config ───────────────────────────────────────────
const PORT = 3002;
const SERVICE_NAME = 'order-service';
const REGISTRY_URL = 'http://localhost:3000';
const logger = createLogger('order-service');

// RabbitMQ config
const RABBITMQ_URL  = 'amqp://guest:guest@localhost:5672';
const EXCHANGE_NAME = 'order_exchange';
const EXCHANGE_TYPE = 'topic';


// RabbitMQ channel — shared across requests
let rabbitChannel = null;

// Counter for new order ids
let nextOrderId = 3;


// Fake data — our "database" for now
const orders = [
  {
    id: 1,
    customerId: 101,
    restaurantId: 1,
    items: [
      { itemId: 101, name: "Margherita Pizza", quantity: 2, price: 299 },
      { itemId: 103, name: "Garlic Bread", quantity: 1, price: 99 }
    ],
    totalAmount: 697,
    status: "delivered"
  },
  {
    id: 2,
    customerId: 102,
    restaurantId: 2,
    items: [
      { itemId: 201, name: "Classic Burger", quantity: 1, price: 199 },
      { itemId: 202, name: "Cheese Burger", quantity: 1, price: 249 }
    ],
    totalAmount: 448,
    status: "preparing"
  }
];



// ─── Service Registry Lookup ──────────────────────────
// Ask registry "where is this service?" Service Discovery ✅
const lookupService = async (serviceName) => {
  try {
    const response = await axios.get(`${REGISTRY_URL}/lookup/${serviceName}`);
    return response.data; // returns { host, port }
  } catch (error) {
    console.error(`❌ Could not find ${serviceName} in registry:`, error.message);
    logger.error(`Could not find ${serviceName} in registry: ${error.message}`);
    return null;
  }
};


// ─── RabbitMQ Connect ─────────────────────────────────
// Connect to RabbitMQ — called once on startup
const connectToRabbitMQ = async () => {
  try {
    const connection = await amqplib.connect(RABBITMQ_URL);
    rabbitChannel = await connection.createChannel();

    // Declare exchange — same as Notification Service declared
    await rabbitChannel.assertExchange(EXCHANGE_NAME, EXCHANGE_TYPE, {
      durable: true
    });

    console.log('✅ Connected to RabbitMQ');
    logger.info('Connected to RabbitMQ');

    // Handle connection errors
    connection.on('error', (err) => {
      console.error('❌ RabbitMQ error:', err.message);
      logger.error(`RabbitMQ error: ${err.message}`);
      rabbitChannel = null;
      setTimeout(connectToRabbitMQ, 5000);
    });

    connection.on('close', () => {
      console.error('❌ RabbitMQ connection closed. Retrying...');
      logger.error('RabbitMQ connection closed. Retrying...');
      rabbitChannel = null;
      setTimeout(connectToRabbitMQ, 5000);
    });

  } catch (error) {
    console.error('❌ RabbitMQ connection failed:', error.message);
    logger.error(`RabbitMQ connection failed: ${error.message}`);
    rabbitChannel = null;
    setTimeout(connectToRabbitMQ, 5000);
  }
};


// ─── RabbitMQ Publish ─────────────────────────────────
// Publish event to RabbitMQ
//"Broadcast this business event to the system."
const publishEvent = (routingKey, data) => {
  try {
    if (!rabbitChannel) {
      console.error('❌ RabbitMQ channel not available');
      logger.error('RabbitMQ channel not available');
      return;
    }

    const message = JSON.stringify({
      eventType: routingKey,
      data,
      timestamp: new Date().toISOString()
    });

    rabbitChannel.publish(
      EXCHANGE_NAME,
      routingKey,
      Buffer.from(message),
      { persistent: true }  // message survives RabbitMQ restart
    );

    console.log(`📤 Event published: ${routingKey}`);
    logger.info(`Event published: ${routingKey}`);

  } catch (error) {
    console.error('❌ Failed to publish event:', error.message);
    logger.error(`Failed to publish event: ${error.message}`);
  }
};



// When Order Service wants to verify a restaurant exists before placing order:
// const service = await lookupService('restaurant-service');
// // returns { host: 'localhost', port: 3001 }

// const url = `http://${service.host}:${service.port}/restaurants/${restaurantId}`;
// // = http://localhost:3001/restaurants/1

// const restaurant = await axios.get(url);
// // now we have restaurant data ✅


// ─── Routes ───────────────────────────────────────────

// GET /orders → returns all orders
app.get('/orders', (req, res) => {
  res.json({ success: true, data: orders });
});




// GET /orders/:id → returns one order
app.get('/orders/:id', (req, res) => {
  const order = orders.find(o => o.id === parseInt(req.params.id));

  if (!order) {
    return res.status(404).json({ success: false, message: 'Order not found' });
  }

  res.json({ success: true, data: order });
});




// POST /orders/saga → place order using Saga Orchestration
app.post('/orders/saga', async (req, res) => {
  const { customerId, restaurantId, items, shouldFail } = req.body;

  // Step 1 — validate input
  if (!customerId || !restaurantId || !items || items.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Missing required fields'
    });
  }

  // Step 2 — run saga
  const result = await runSaga(
    orders,           // pass orders array
    nextOrderId++,    // pass current id then increment
    {                 // pass order data
      customerId,
      restaurantId,
      items,
      shouldFail      // controls payment success/failure
    },
    rabbitChannel,    // pass RabbitMQ channel
    EXCHANGE_NAME     // pass exchange name
  );

  // Step 3 — return result
  if (result.success) {
    return res.status(201).json({
      success: true,
      message: '🎉 Order placed successfully!',
      data: result.order,
      sagaLog: result.sagaLog
    });
  } else {
    return res.status(400).json({
      success: false,
      message: '❌ Order failed — compensations applied',
      data: result.order,
      sagaLog: result.sagaLog,
      error: result.error
    });
  }
});



// POST /orders → place a new order
// app.post('/orders', async (req, res) => {
//   const { customerId, restaurantId, items } = req.body;

//   // Step 1 — validate input
//   if (!customerId || !restaurantId || !items || items.length === 0) {
//     return res.status(400).json({ success: false, message: 'Missing required fields' });
//   }

//   // Step 2 — ask registry where restaurant-service is
//   const service = await lookupService('restaurant-service');
//   console.log(`🔍 Found restaurant-service at:`, service);
//   if (!service) {
//     return res.status(503).json({ success: false, message: 'Restaurant service unavailable' });
//   }

//   // Step 3 — verify restaurant exists by calling restaurant-service
//   try {
//     const url = `http://${service.host}:${service.port}/restaurants/${restaurantId}`;
//     console.log(`🔍 Verifying restaurant exists at: ${url}`);
//     await axios.get(url);
//   } catch (error) {
//     return res.status(404).json({ success: false, message: 'Restaurant not found' });
//   }

//   // Step 4 — calculate total amount
//   const totalAmount = items.reduce((sum, item) => {
//     return sum + (item.price * item.quantity);
//   }, 0);

//   // Step 5 — create new order
//   const newOrder = {
//     id: nextOrderId++,
//     customerId,
//     restaurantId,
//     items,
//     totalAmount,
//     status: 'placed'
//   };

//   orders.push(newOrder);
//   console.log(`📦 New order placed: #${newOrder.id}`);
//   res.status(201).json({ success: true, data: newOrder });
// });







// POST /orders comes in
//       ↓
// Validate input fields
//       ↓
// Ask Registry → "where is restaurant-service?"
//       ↓
// Call Restaurant Service → "does this restaurant exist?"
//       ↓
// Calculate total
//       ↓
// Create order → save it
//       ↓
// Return new order ✅





// POST /orders → place a new order

//Orchestration:
// → One central controller manages the flow
// → tells each service what to do and when
// Order Service calls everyone directly

// Orchestration flow (what we'll build):
// Orchestrator → tells Restaurant Service → tells Delivery Service → tells Notification




// POST /orders/choreography → place order using Choreography
app.post('/orders/choreography', async (req, res) => {
  const { customerId, restaurantId, items, shouldFail } = req.body;

  // Step 1 — validate input
  if (!customerId || !restaurantId || !items || items.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Missing required fields'
    });
  }

  // Step 2 — calculate total
  const totalAmount = items.reduce((sum, item) => {
    return sum + (item.price * item.quantity);
  }, 0);

  // Step 3 — create order locally
  const newOrder = {
    id: nextOrderId++,
    customerId,
    restaurantId,
    items,
    totalAmount,
    status: 'pending',
    approach: 'choreography',  // ← track which approach was used
    createdAt: new Date().toLocaleString('en-IN')
  };

  orders.push(newOrder);
  console.log(`\n🎬 CHOREOGRAPHY STARTED — Order #${newOrder.id}`);
  logger.info(`CHOREOGRAPHY STARTED — Order #${newOrder.id}`);

  // Step 4 — publish order.created event → fire and forget
  if (!rabbitChannel) {
    return res.status(503).json({
      success: false,
      message: 'RabbitMQ not available'
    });
  }

  const event = JSON.stringify({
    eventType: 'order.created',
    data: {
      orderId: newOrder.id,
      customerId: newOrder.customerId,
      restaurantId: newOrder.restaurantId,
      items: newOrder.items,
      totalAmount: newOrder.totalAmount,
      shouldFail   // ← passed through entire chain
    },
    timestamp: new Date().toISOString()
  });

  rabbitChannel.publish(
    EXCHANGE_NAME,
    'order.created',
    Buffer.from(event),
    { persistent: true }
  );

  console.log(`📤 Published: order.created for order #${newOrder.id}`);
  console.log(`🔄 Choreography chain started — services will react automatically\n`);
  
  logger.info(`Published: order.created for order #${newOrder.id}`);
  logger.info(`Choreography chain started — services will react automatically`);

  // Step 5 — return immediately
  // Don't wait for anything — choreography handles the rest
  res.status(202).json({
    success: true,
    message: '✅ Order received! Processing in background...',
    data: {
      orderId: newOrder.id,
      status: 'pending',
      note: 'Track your order via GET /orders/' + newOrder.id
    }
  });
});





app.post('/orders', async (req, res) => {
  const { customerId, restaurantId, items } = req.body;

  // Step 1 — validate input
  if (!customerId || !restaurantId || !items || items.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Missing required fields'
    });
  }

  // Step 2 — ask registry where restaurant-service is
  const restaurantServiceInfo = await lookupService('restaurant-service');
  if (!restaurantServiceInfo) {
    return res.status(503).json({
      success: false,
      message: 'Restaurant service unavailable'
    });
  }

  // Step 3 — verify restaurant exists (SYNC call)
  try {
    const url = `http://${restaurantServiceInfo.host}:${restaurantServiceInfo.port}/restaurants/${restaurantId}`;
    await axios.get(url);
    console.log(`✅ Restaurant ${restaurantId} verified`);
    logger.info(`Restaurant ${restaurantId} verified`);
  } catch (error) {
    return res.status(404).json({
      success: false,
      message: 'Restaurant not found'
    });
  }

  // Step 4 — ask registry where delivery-service is
  const deliveryServiceInfo = await lookupService('delivery-service');
  if (!deliveryServiceInfo) {
    return res.status(503).json({
      success: false,
      message: 'Delivery service unavailable'
    });
  }

  // Step 5 — calculate total amount
  const totalAmount = items.reduce((sum, item) => {
    return sum + (item.price * item.quantity);
  }, 0);

  // Step 6 — create order first
  const newOrder = {
    id: nextOrderId++,
    customerId,
    restaurantId,
    items,
    totalAmount,
    status: 'placed'
  };
  orders.push(newOrder);
  console.log(`📦 Order created: #${newOrder.id}`);
  logger.info(`Order created: #${newOrder.id}`);

  // Step 7 — assign delivery agent (SYNC call)
  try {
    const deliveryUrl = `http://${deliveryServiceInfo.host}:${deliveryServiceInfo.port}/delivery/assign`;
    const deliveryRes = await axios.post(deliveryUrl, {
      orderId: newOrder.id,
      restaurantId
    });

    // Add delivery info to order
    newOrder.delivery = deliveryRes.data.data;
    newOrder.status = 'confirmed';
    console.log(`✅ Delivery agent assigned: ${newOrder.delivery.agent.name}`);
    logger.info(`Delivery agent assigned: ${newOrder.delivery.agent.name}`);

  } catch (error) {
    // Delivery service failed — order still valid
    // just no agent assigned yet
    console.error('⚠️ Could not assign delivery agent:', error.message);
    logger.error(`Could not assign delivery agent: ${error.message}`);
    newOrder.status = 'placed - delivery pending';
  }

  // Step 8 — publish async event to RabbitMQ
  publishEvent('order.placed', {
    orderId: newOrder.id,
    customerId: newOrder.customerId,
    restaurantId: newOrder.restaurantId,
    totalAmount: newOrder.totalAmount,
    status: newOrder.status
  });

  // Step 9 — return response immediately (don't wait for notification)
  res.status(201).json({ success: true, data: newOrder });
});


// POST /orders
//         ↓
// Validate input ✅
//         ↓
// Lookup restaurant-service in registry
// → call Restaurant Service (SYNC)
// → "restaurant 1 exists?" ✅
//         ↓
// Lookup delivery-service in registry
// → call Delivery Service (SYNC)
// → "assign agent to order 3"
// → waits...
// → gets { agent: Rahul Kumar } ✅
//         ↓
// Create order with delivery info
//         ↓
// Publish to RabbitMQ (ASYNC) → fire and forget
// → { eventType: 'order.placed', data: {...} }
//         ↓
// Return response to client IMMEDIATELY ✅
//         ↓
// (background)
// RabbitMQ delivers to Notification Service
// → console.log "notification sent" ✅


// GET /health → registry/gateway checks this
app.get('/health', (req, res) => {
  res.json({ status: 'UP', service: SERVICE_NAME });
});




// Self Registration Pattern —
// Every service is responsible for:
// → registering itself        ✅
// → sending its own heartbeat ✅
// → deregistering on shutdown ✅


// In real life tools like Consul — you just add a config file and it handles this automatically. 
// But under the hood it's doing exactly this same thing. 


// Called once when service starts
const registerService = async () => {
  try {
    await axios.post(`${REGISTRY_URL}/register`, {
      name: SERVICE_NAME,
      host: 'localhost',
      port: PORT
    });
    console.log(`✅ Registered with Service Registry`);
    logger.info('Registered with Service Registry');
  } catch (error) {
    console.error(`❌ Could not register with Registry:`, error.message);
    logger.error(`Could not register with Registry: ${error.message}`);
  }
};




// Called every 30 seconds to stay alive in registry
const startHeartbeat = () => {
  setInterval(async () => {
    try {
      await axios.put(`${REGISTRY_URL}/heartbeat/${SERVICE_NAME}`);
      console.log(`💓 Heartbeat sent`);
      // logger.info('Heartbeat sent');
    } catch (error) {
      console.error(`❌ Heartbeat failed:`, error.message);
      logger.error(`Heartbeat failed: ${error.message}`);
    }
  }, 30000);
};







// Why rabbitChannel = null at top?
// We create RabbitMQ connection ONCE when service starts
// Store channel in this variable
// Reuse same channel for every order placed

// Instead of:
// → creating new connection on every order request ❌
// → expensive, slow, wastes resources

// We do:
// → create once on startup ✅
// → reuse forever ✅





// Start server → then register → then start heartbeat
app.listen(PORT, async () => {
  console.log(`📦 Order Service running on port ${PORT}`);
  logger.info(`Order Service running on port ${PORT}`);
  await registerService();
  startHeartbeat();
  await connectToRabbitMQ();
});






// What just happened when you placed that order:
// POST /orders hit Order Service :3002
//         ↓
// Order Service asked Registry :3000
// "where is restaurant-service?"
//         ↓
// Registry returned { host: localhost, port: 3001 }
//         ↓
// Order Service called Restaurant Service :3001
// "does restaurant 1 exist?"
//         ↓
// Restaurant Service said "yes" ✅
//         ↓
// Order created and returned 🎉

