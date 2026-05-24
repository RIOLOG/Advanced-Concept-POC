const express = require('express');
const axios = require('axios');
const amqplib = require('amqplib');
const app = express();
app.use(express.json());



const RABBITMQ_URL  = 'amqp://guest:guest@localhost:5672';
const EXCHANGE_NAME = 'order_exchange';
const EXCHANGE_TYPE = 'topic';
const QUEUE_NAME    = 'delivery_queue';

const PORT = 3006;
const SERVICE_NAME = 'delivery-service';
const REGISTRY_URL = 'http://localhost:3000';

// Fake delivery agents data
const deliveryAgents = [
  {
    id: 1,
    name: 'Rahul Kumar',
    phone: '+91-9876543210',
    vehicle: 'Bike',
    status: 'available',
    currentLocation: 'Connaught Place, Delhi'
  },
  {
    id: 2,
    name: 'Amit Singh',
    phone: '+91-9876543211',
    vehicle: 'Bike',
    status: 'available',
    currentLocation: 'Lajpat Nagar, Delhi'
  },
  {
    id: 3,
    name: 'Priya Sharma',
    phone: '+91-9876543212',
    vehicle: 'Scooter',
    status: 'busy',              // already on delivery
    currentLocation: 'Saket, Delhi'
  },
  {
    id: 4,
    name: 'Ravi Verma',
    phone: '+91-9876543213',
    vehicle: 'Bike',
    status: 'available',
    currentLocation: 'Dwarka, Delhi'
  }
];

// Why activeDeliveries array?

// When agent is assigned to order:
// → agent status changes to 'busy'
// → delivery record created in activeDeliveries
// → Order Service gets agent details back

// This simulates real delivery tracking:
// activeDeliveries = [
//   {
//     deliveryId: 1,
//     orderId: 3,
//     agentId: 1,
//     agentName: 'Rahul Kumar',
//     status: 'picking up'
//   }
// ]



// Track active deliveries
const activeDeliveries = [];
let nextDeliveryId = 1;


// GET /delivery/agents → returns all delivery agents
app.get('/delivery/agents', (req, res) => {
  res.json({ success: true, data: deliveryAgents });
});



// GET /delivery/agents/available → returns only available agents
app.get('/delivery/agents/available', (req, res) => {
  const available = deliveryAgents.filter(a => a.status === 'available');

  if (available.length === 0) {
    return res.status(503).json({
      success: false,
      message: 'No delivery agents available right now'
    });
  }

  res.json({ success: true, data: available });
});



// POST /delivery/assign → assign available agent to an order
app.post('/delivery/assign', (req, res) => {
  const { orderId, restaurantId } = req.body;

  // Step 1 — validate input
  if (!orderId || !restaurantId) {
    return res.status(400).json({
      success: false,
      message: 'orderId and restaurantId are required'
    });
  }


  // Step 2 — find available agent
  const availableAgent = deliveryAgents.find(a => a.status === 'available');

  if (!availableAgent) {
    return res.status(503).json({
      success: false,
      message: 'No delivery agents available right now'
    });
  }

  // Step 3 — mark agent as busy
  availableAgent.status = 'busy';

  // Step 4 — create delivery record
  const delivery = {
    deliveryId: nextDeliveryId++,
    orderId,
    restaurantId,
    agent: {
      id: availableAgent.id,
      name: availableAgent.name,
      phone: availableAgent.phone,
      vehicle: availableAgent.vehicle,
      currentLocation: availableAgent.currentLocation
    },
    status: 'assigned',
    estimatedTime: '30-45 minutes',
    assignedAt: new Date().toLocaleString('en-IN')
  };

  activeDeliveries.push(delivery);

  console.log(`🚗 Agent ${availableAgent.name} assigned to order #${orderId}`);

  // Step 5 — return delivery details to Order Service
  res.status(201).json({ success: true, data: delivery });
});  


// GET /delivery/:deliveryId → track a delivery
app.get('/delivery/:deliveryId', (req, res) => {
  const delivery = activeDeliveries.find(
    d => d.deliveryId === parseInt(req.params.deliveryId)
  );

  if (!delivery) {
    return res.status(404).json({
      success: false,
      message: 'Delivery not found'
    });
  }

  res.json({ success: true, data: delivery });
});


// ─── Choreography Listener ────────────────────────────
const startChoreographyListener = async () => {
  try {
    // Step 1 — connect
    const connection = await amqplib.connect(RABBITMQ_URL);
    const channel = await connection.createChannel();
    console.log('✅ Delivery Service connected to RabbitMQ');

    // Step 2 — declare exchange
    await channel.assertExchange(EXCHANGE_NAME, EXCHANGE_TYPE, {
      durable: true
    });

    // Step 3 — declare queue
    await channel.assertQueue(QUEUE_NAME, { durable: true });

    // Step 4 — bind to payment.processed event
    await channel.bindQueue(QUEUE_NAME, EXCHANGE_NAME, 'payment.processed');
    console.log(`👂 Delivery Service listening for: payment.processed`);

    // Step 5 — consume
    channel.prefetch(1);
    channel.consume(QUEUE_NAME, async (message) => {
      if (!message) return;

      try {
        const content = JSON.parse(message.content.toString());
        const { data } = content;

        console.log(`\n📩 Received payment.processed for order #${data.orderId}`);

        // Step 6 — find available agent
        const availableAgent = deliveryAgents.find(a => a.status === 'available');

        if (!availableAgent) {
          // No agent available → publish failure event
          console.log(`❌ No delivery agents available for order #${data.orderId}`);

          const failEvent = JSON.stringify({
            eventType: 'delivery.failed',
            data: {
              orderId: data.orderId,
              customerId: data.customerId,
              transactionId: data.transactionId,
              reason: 'No delivery agents available'
            },
            timestamp: new Date().toISOString()
          });

          channel.publish(
            EXCHANGE_NAME,
            'delivery.failed',
            Buffer.from(failEvent),
            { persistent: true }
          );

          console.log(`📤 Published: delivery.failed`);

        } else {
          // Agent found → assign + publish success
          availableAgent.status = 'busy';

          const delivery = {
            deliveryId: nextDeliveryId++,
            orderId: data.orderId,
            restaurantId: data.restaurantId,
            agent: {
              id: availableAgent.id,
              name: availableAgent.name,
              phone: availableAgent.phone,
              vehicle: availableAgent.vehicle,
              currentLocation: availableAgent.currentLocation
            },
            status: 'assigned',
            estimatedTime: '30-45 minutes',
            assignedAt: new Date().toLocaleString('en-IN')
          };

          activeDeliveries.push(delivery);
          console.log(`✅ Agent ${availableAgent.name} assigned to order #${data.orderId}`);

          // Publish success event
          const successEvent = JSON.stringify({
            eventType: 'delivery.assigned',
            data: {
              orderId: data.orderId,
              customerId: data.customerId,
              restaurantId: data.restaurantId,
              totalAmount: data.totalAmount,
              transactionId: data.transactionId,
              delivery: {
                deliveryId: delivery.deliveryId,
                agent: delivery.agent,
                estimatedTime: delivery.estimatedTime
              }
            },
            timestamp: new Date().toISOString()
          });

          channel.publish(
            EXCHANGE_NAME,
            'delivery.assigned',
            Buffer.from(successEvent),
            { persistent: true }
          );

          console.log(`📤 Published: delivery.assigned`);
        }

        channel.ack(message);

      } catch (error) {
        console.error('❌ Error processing message:', error.message);
        channel.nack(message, false, true);
      }
    });

    // Handle errors
    connection.on('error', (err) => {
      console.error('❌ RabbitMQ error:', err.message);
      setTimeout(startChoreographyListener, 5000);
    });

    connection.on('close', () => {
      console.error('❌ RabbitMQ closed. Retrying...');
      setTimeout(startChoreographyListener, 5000);
    });

  } catch (error) {
    console.error('❌ RabbitMQ connection failed:', error.message);
    setTimeout(startChoreographyListener, 5000);
  }
};


// GET /health → registry/gateway checks this
app.get('/health', (req, res) => {
  res.json({
    status: 'UP',
    service: SERVICE_NAME,
    availableAgents: deliveryAgents.filter(a => a.status === 'available').length
  });
});


// Order Service calls POST /delivery/assign
// → { orderId: 3, restaurantId: 1 }
//         ↓
// Delivery Service finds available agent
// → Rahul Kumar (status: available)
//         ↓
// Marks Rahul as busy
// → status: 'busy'
//         ↓
// Creates delivery record
// → { deliveryId: 1, orderId: 3, agent: Rahul... }
//         ↓
// Returns delivery details to Order Service (SYNC)
// → Order Service RECEIVES this and continues
//         ↓
// Order Service adds delivery info to order ✅



// Called once when service starts
const registerService = async () => {
  try {
    await axios.post(`${REGISTRY_URL}/register`, {
      name: SERVICE_NAME,
      host: 'localhost',
      port: PORT
    });
    console.log(`✅ Registered with Service Registry`);
  } catch (error) {
    console.error(`❌ Could not register with Registry:`, error.message);
  }
};



// Called every 30 seconds to stay alive in registry
const startHeartbeat = () => {
  setInterval(async () => {
    try {
      await axios.put(`${REGISTRY_URL}/heartbeat/${SERVICE_NAME}`);
      console.log(`💓 Heartbeat sent`);
    } catch (error) {
      console.error(`❌ Heartbeat failed:`, error.message);
    }
  }, 30000);
};



app.listen(PORT, async () => {
  console.log(`🚗 Delivery Service running on port ${PORT}`);
  await registerService();
  startHeartbeat();
  startChoreographyListener();
});




// Order Service  → publishes → order.created
//                                   ↓
// Restaurant Service listens → verifies → publishes → restaurant.verified
//                                                            ↓
//                               Payment Service listens → processes → publishes → payment.processed
//                                                                                        ↓
//                                               Delivery Service listens → assigns → publishes → delivery.assigned