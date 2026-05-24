const express = require('express');
const axios = require('axios');
const amqplib = require('amqplib');

const app = express();
app.use(express.json());

const PORT = 3001;
const SERVICE_NAME = 'restaurant-service';
const REGISTRY_URL = 'http://localhost:3000';

const RABBITMQ_URL  = 'amqp://guest:guest@localhost:5672';
const EXCHANGE_NAME = 'order_exchange';
const EXCHANGE_TYPE = 'topic';
const QUEUE_NAME    = 'restaurant_queue';


// Fake data — our "database" for now
const restaurants = [
  {
    id: 1,
    name: "Pizza Palace",
    cuisine: "Italian",
    rating: 4.5,
    menu: [
      { id: 101, item: "Margherita Pizza", price: 299 },
      { id: 102, item: "Pepperoni Pizza", price: 349 },
      { id: 103, item: "Garlic Bread", price: 99 }
    ]
  },
  {
    id: 2,
    name: "Burger Barn",
    cuisine: "American",
    rating: 4.2,
    menu: [
      { id: 201, item: "Classic Burger", price: 199 },
      { id: 202, item: "Cheese Burger", price: 249 },
      { id: 203, item: "French Fries", price: 99 }
    ]
  },
  {
    id: 3,
    name: "Dosa Delight",
    cuisine: "South Indian",
    rating: 4.7,
    menu: [
      { id: 301, item: "Masala Dosa", price: 129 },
      { id: 302, item: "Idli Sambar", price: 99 },
      { id: 303, item: "Vada", price: 79 }
    ]
  }
];




// GET /restaurants → returns all restaurants (without menu)
app.get('/restaurants', (req, res) => {
  const list = restaurants.map(({ menu, ...rest }) => rest);
  res.json({ success: true, data: list });
});




// GET /restaurants/:id → returns one restaurant
app.get('/restaurants/:id', (req, res) => {
  const restaurant = restaurants.find(r => r.id === parseInt(req.params.id));

  if (!restaurant) {
    return res.status(404).json({ success: false, message: 'Restaurant not found' });
  }

  const { menu, ...rest } = restaurant;
  res.json({ success: true, data: rest });
});



// GET /restaurants/:id/menu → returns menu of that restaurant
app.get('/restaurants/:id/menu', (req, res) => {
  const restaurant = restaurants.find(r => r.id === parseInt(req.params.id));

  if (!restaurant) {
    return res.status(404).json({ success: false, message: 'Restaurant not found' });
  }

  res.json({ success: true, data: restaurant.menu });
});




// GET /health → registry/gateway checks this
app.get('/health', (req, res) => {
  res.json({ status: 'UP', service: SERVICE_NAME });
});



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



// ─── Choreography Listener ────────────────────────────
const startChoreographyListener = async () => {
  try {
    // Step 1 — connect to RabbitMQ
    const connection = await amqplib.connect(RABBITMQ_URL);
    const channel = await connection.createChannel();
    console.log('✅ Restaurant Service connected to RabbitMQ');

    // Step 2 — declare exchange
    await channel.assertExchange(EXCHANGE_NAME, EXCHANGE_TYPE, {
      durable: true
    });


    // Step 3 — declare queue
    await channel.assertQueue(QUEUE_NAME, { durable: true });

    // Step 4 — bind queue to order.created event
    await channel.bindQueue(QUEUE_NAME, EXCHANGE_NAME, 'order.created');
    console.log(`👂 Restaurant Service listening for: order.created`);

    // Step 5 — consume messages
    channel.prefetch(1);
    channel.consume(QUEUE_NAME, async (message) => {
      if (!message) return;

      try {
        // Step 6 — parse message
        const content = JSON.parse(message.content.toString());
        const { data } = content;

        console.log(`\n📩 Received order.created for order #${data.orderId}`);

        // Step 7 — verify restaurant exists
        const restaurant = restaurants.find(r => r.id === data.restaurantId);

        if (restaurant) {
          // Step 8a — restaurant found → publish success event
          console.log(`✅ Restaurant ${data.restaurantId} verified`);

          const successEvent = JSON.stringify({
            eventType: 'restaurant.verified',
            data: {
              orderId: data.orderId,
              customerId: data.customerId,
              restaurantId: data.restaurantId,
              items: data.items,
              totalAmount: data.totalAmount,
              shouldFail: data.shouldFail  // pass through for payment simulation
            },
            timestamp: new Date().toISOString()
          });

          channel.publish(
            EXCHANGE_NAME,
            'restaurant.verified',
            Buffer.from(successEvent),
            { persistent: true }
          );

          console.log(`📤 Published: restaurant.verified`);

        } else {
          // Step 8b — restaurant not found → publish failure event
          console.log(`❌ Restaurant ${data.restaurantId} not found`);

          const failEvent = JSON.stringify({
            eventType: 'restaurant.failed',
            data: {
              orderId: data.orderId,
              customerId: data.customerId,
              reason: `Restaurant ${data.restaurantId} not found`
            },
            timestamp: new Date().toISOString()
          });

          channel.publish(
            EXCHANGE_NAME,
            'restaurant.failed',
            Buffer.from(failEvent),
            { persistent: true }
          );

          console.log(`📤 Published: restaurant.failed`);
        }

        // Step 9 — acknowledge message
        channel.ack(message);

      } catch (error) {
        console.error('❌ Error processing message:', error.message);
        channel.nack(message, false, true);
      }
    });

    // Handle connection errors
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


// Start server → then register → then start heartbeat
app.listen(PORT, async () => {
  console.log(`🍕 Restaurant Service running on port ${PORT}`);
  await registerService();
  startHeartbeat();
  startChoreographyListener();
});



// 1. Server starts first       → service is ready to accept requests
// 2. Then registers            → tells registry "I'm alive at port 3001"
// 3. Then starts heartbeat     → keeps itself alive in registry