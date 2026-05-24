const express = require('express');
const axios = require('axios');
const amqplib = require('amqplib');
const app = express();
app.use(express.json());

const PORT = 3008;
const SERVICE_NAME = 'payment-service';
const REGISTRY_URL = 'http://localhost:3000';

const RABBITMQ_URL  = 'amqp://guest:guest@localhost:5672';
const EXCHANGE_NAME = 'order_exchange';
const EXCHANGE_TYPE = 'topic';
const QUEUE_NAME    = 'payment_queue';


// In-memory payments storage
const payments = [
  {
    id: 1,
    orderId: 1,
    customerId: 101,
    amount: 697,
    status: 'completed',
    method: 'UPI',
    transactionId: 'TXN001',
    createdAt: '2026-01-01 10:00:00'
  },
  {
    id: 2,
    orderId: 2,
    customerId: 102,
    amount: 448,
    status: 'completed',
    method: 'Card',
    transactionId: 'TXN002',
    createdAt: '2026-01-01 11:00:00'
  }
];

let nextPaymentId = 3;

// Payment methods we support
const PAYMENT_METHODS = ['UPI', 'Card', 'NetBanking', 'Wallet'];



// POST /payments/process → process payment for an order
app.post('/payments/process', (req, res) => {
  const { orderId, customerId, amount, method, shouldFail } = req.body;

  // Step 1 — validate input
  if (!orderId || !customerId || !amount) {
    return res.status(400).json({
      success: false,
      message: 'orderId, customerId and amount are required'
    });
  }

  // Step 2 — check if payment already exists for this order
  const existingPayment = payments.find(p => p.orderId === orderId);
  if (existingPayment) {
    return res.status(409).json({
      success: false,
      message: `Payment already exists for order #${orderId}`
    });
  }


  // Step 3 — simulate payment failure if shouldFail is true
  if (shouldFail) {
    console.log(`❌ Payment FAILED for order #${orderId} (simulated failure)`);
    return res.status(402).json({
      success: false,
      message: 'Payment failed — insufficient funds',
      orderId,
      amount
    });
  }

  // Step 4 — process payment successfully
  const payment = {
    id: nextPaymentId++,
    orderId,
    customerId,
    amount,
    status: 'completed',
    method: method || PAYMENT_METHODS[0],
    transactionId: `TXN${Date.now()}`,
    createdAt: new Date().toLocaleString('en-IN')
  };

  payments.push(payment);
  console.log(`✅ Payment processed for order #${orderId} — ₹${amount}`);

  res.status(201).json({ success: true, data: payment });
});





// POST /payments/refund → refund payment (Saga compensation)
app.post('/payments/refund', (req, res) => {
  const { orderId } = req.body;

  if (!orderId) {
    return res.status(400).json({
      success: false,
      message: 'orderId is required'
    });
  }

  // Find existing payment
  const payment = payments.find(p => p.orderId === orderId);

  if (!payment) {
    return res.status(404).json({
      success: false,
      message: `No payment found for order #${orderId}`
    });
  }

  if (payment.status === 'refunded') {
    return res.status(409).json({
      success: false,
      message: `Payment already refunded for order #${orderId}`
    });
  }

  // Process refund
  payment.status = 'refunded';
  payment.refundedAt = new Date().toLocaleString('en-IN');

  console.log(`💸 Payment refunded for order #${orderId} — ₹${payment.amount}`);

  res.json({
    success: true,
    message: `Refund processed for order #${orderId}`,
    data: payment
  });
});



// GET /payments/:orderId → check payment status
app.get('/payments/:orderId', (req, res) => {
  const payment = payments.find(
    p => p.orderId === parseInt(req.params.orderId)
  );

  if (!payment) {
    return res.status(404).json({
      success: false,
      message: `No payment found for order #${req.params.orderId}`
    });
  }

  res.json({ success: true, data: payment });
});



// ─── Choreography Listener ────────────────────────────
const startChoreographyListener = async () => {
  try {
    // Step 1 — connect
    const connection = await amqplib.connect(RABBITMQ_URL);
    const channel = await connection.createChannel();
    console.log('✅ Payment Service connected to RabbitMQ');

    // Step 2 — declare exchange
    await channel.assertExchange(EXCHANGE_NAME, EXCHANGE_TYPE, {
      durable: true
    });

    // Step 3 — declare queue
    await channel.assertQueue(QUEUE_NAME, { durable: true });

    // Step 4 — bind to restaurant.verified event
    await channel.bindQueue(QUEUE_NAME, EXCHANGE_NAME, 'restaurant.verified');
    console.log(`👂 Payment Service listening for: restaurant.verified`);

    // Step 5 — consume
    channel.prefetch(1);
    channel.consume(QUEUE_NAME, async (message) => {
      if (!message) return;

      try {
        const content = JSON.parse(message.content.toString());
        const { data } = content;

        console.log(`\n📩 Received restaurant.verified for order #${data.orderId}`);

        // Step 6 — check if payment already exists
        const existingPayment = payments.find(p => p.orderId === data.orderId);
        if (existingPayment) {
          console.log(`⚠️ Payment already exists for order #${data.orderId}`);
          channel.ack(message);
          return;
        }

        // Step 7 — simulate payment success or failure
        if (data.shouldFail) {
          // Payment failed → publish failure event
          console.log(`❌ Payment FAILED for order #${data.orderId} (simulated)`);

          const failEvent = JSON.stringify({
            eventType: 'payment.failed',
            data: {
              orderId: data.orderId,
              customerId: data.customerId,
              reason: 'Payment failed — insufficient funds'
            },
            timestamp: new Date().toISOString()
          });

          channel.publish(
            EXCHANGE_NAME,
            'payment.failed',
            Buffer.from(failEvent),
            { persistent: true }
          );

          console.log(`📤 Published: payment.failed`);

        } else {
          // Payment success → create payment record
          const payment = {
            id: nextPaymentId++,
            orderId: data.orderId,
            customerId: data.customerId,
            amount: data.totalAmount,
            status: 'completed',
            method: 'UPI',
            transactionId: `TXN${Date.now()}`,
            createdAt: new Date().toLocaleString('en-IN')
          };

          payments.push(payment);
          console.log(`✅ Payment processed — txn: ${payment.transactionId}`);

          // Publish success event
          const successEvent = JSON.stringify({
            eventType: 'payment.processed',
            data: {
              orderId: data.orderId,
              customerId: data.customerId,
              restaurantId: data.restaurantId,
              items: data.items,
              totalAmount: data.totalAmount,
              transactionId: payment.transactionId,
              paymentId: payment.id
            },
            timestamp: new Date().toISOString()
          });

          channel.publish(
            EXCHANGE_NAME,
            'payment.processed',
            Buffer.from(successEvent),
            { persistent: true }
          );

          console.log(`📤 Published: payment.processed`);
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



// GET /health
app.get('/health', (req, res) => {
  res.json({
    status: 'UP',
    service: SERVICE_NAME,
    totalPayments: payments.length
  });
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


// In Orchestration approach:
// → Orchestrator (inside Order Service) calls Payment Service
// → looks up registry → "where is payment-service?"
// → calls POST /payments/process ✅
// → if fails → calls POST /payments/refund (compensation) ✅

// In Choreography approach
// → Payment Service listens to RabbitMQ event
// → nobody calls it directly
// → but still registered for health check purposes ✅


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



//start server
app.listen(PORT, async () => {
  console.log(`💳 Payment Service running on port ${PORT}`);
  await registerService();
  startHeartbeat();
  startChoreographyListener();
});


