const axios = require('axios');

const REGISTRY_URL = 'http://localhost:3000';


// ─── Helper — lookup service from registry ────────────
const lookupService = async (serviceName) => {
  try {
    const response = await axios.get(`${REGISTRY_URL}/lookup/${serviceName}`);
    return response.data; // { host, port }
  } catch (error) {
    console.error(`❌ Could not find ${serviceName} in registry:`, error.message);
    return null;
  }
};



// ─── Helper — build service URL ───────────────────────
const buildUrl = (service, path) => {
  return `http://${service.host}:${service.port}${path}`;
};


// Why buildUrl helper?
// Without it — every step repeats same string building:
//  Without helper — repeated everywhere ❌
// `http://${restaurantService.host}:${restaurantService.port}/restaurants/${id}`
// `http://${paymentService.host}:${paymentService.port}/payments/process`
// `http://${deliveryService.host}:${deliveryService.port}/delivery/assign`


// // With helper — clean ✅
// buildUrl(restaurantService, `/restaurants/${id}`)
// buildUrl(paymentService, '/payments/process')
// buildUrl(deliveryService, '/delivery/assign')



// STEP 1 — Create order locally (no service call needed)
const createOrder = (orders, nextOrderId, orderData) => {
  const { customerId, restaurantId, items } = orderData;

  const totalAmount = items.reduce((sum, item) => {
    return sum + (item.price * item.quantity);
  }, 0);

  const newOrder = {
    id: nextOrderId,
    customerId,
    restaurantId,
    items,
    totalAmount,
    status: 'created',
    sagaStatus: 'in-progress',
    steps: []  // track each saga step result
  };

  orders.push(newOrder);
  console.log(`\n🎬 SAGA STARTED — Order #${newOrder.id}`);
  console.log(`✅ Step 1: Order created — ₹${totalAmount}`);

  return newOrder;
};



// STEP 2 — Verify restaurant exists
const verifyRestaurant = async (order) => {
  const service = await lookupService('restaurant-service');
  if (!service) throw new Error('restaurant-service not found in registry');

  const url = buildUrl(service, `/restaurants/${order.restaurantId}`);
  await axios.get(url);

  order.steps.push({ step: 2, name: 'verifyRestaurant', status: 'success' });
  console.log(`✅ Step 2: Restaurant ${order.restaurantId} verified`);
};



// STEP 3 — Process payment
const processPayment = async (order, shouldFail = false) => {
  try {
    const service = await lookupService('payment-service');
    if (!service) throw new Error('payment-service not found in registry');

    const url = buildUrl(service, '/payments/process');

    const response = await axios.post(url, {
      orderId: order.id,
      customerId: order.customerId,
      amount: order.totalAmount,
      method: 'UPI',
      shouldFail
    });

    order.paymentId = response.data.data.id;
    order.transactionId = response.data.data.transactionId;
    order.steps.push({ step: 3, name: 'processPayment', status: 'success' });
    console.log(`✅ Step 3: Payment processed — txn: ${order.transactionId}`);

  } catch (error) {
    // Extract actual message from payment service response ← THIS IS THE FIX
    const message = error.response?.data?.message || error.message;
    throw new Error(message);
  }
};



// STEP 4 — Assign delivery agent
const assignDelivery = async (order) => {
  const service = await lookupService('delivery-service');
  if (!service) throw new Error('delivery-service not found in registry');

  const url = buildUrl(service, '/delivery/assign');

  const response = await axios.post(url, {
    orderId: order.id,
    restaurantId: order.restaurantId
  });

  order.delivery = response.data.data;
  order.steps.push({ step: 4, name: 'assignDelivery', status: 'success' });
  console.log(`✅ Step 4: Delivery agent assigned — ${order.delivery.agent.name}`);
};


// STEP 5 — Notify customer via RabbitMQ (async)
const notifyCustomer = (order, rabbitChannel, EXCHANGE_NAME) => {
  try {
    if (!rabbitChannel) {
      console.log(`⚠️  Step 5: RabbitMQ not available — skipping notification`);
      return;
    }

    const message = JSON.stringify({
      eventType: 'order.placed',
      data: {
        orderId: order.id,
        customerId: order.customerId,
        restaurantId: order.restaurantId,
        totalAmount: order.totalAmount,
        status: order.status,
        delivery: order.delivery
      },
      timestamp: new Date().toISOString()
    });

    rabbitChannel.publish(
      EXCHANGE_NAME,
      'order.placed',
      Buffer.from(message),
      { persistent: true }
    );

    order.steps.push({ step: 5, name: 'notifyCustomer', status: 'success' });
    console.log(`✅ Step 5: Customer notified via RabbitMQ`);

  } catch (error) {
    console.error(`⚠️  Step 5: Notification failed:`, error.message);
  }
};


// Why only 3 compensations and not 5?
// Step 1 → createOrder
// → compensation = cancelOrder ✅ (mark as cancelled)

// Step 2 → verifyRestaurant
// → NO compensation needed
// → we only READ restaurant data, didn't change anything
// → nothing to undo ✅

// Step 3 → processPayment
// → compensation = refundPayment ✅ (money was taken, must return)

// Step 4 → assignDelivery
// → in real world = unassign agent
// → for our POC we skip this (agent auto-freed when order cancelled)
// → keeping it simple ✅

// Step 5 → notifyCustomer
// → compensation = notifyFailure ✅ (tell customer what went wrong)


// COMPENSATE Step 1 — cancel order
const cancelOrder = (order, reason) => {
  order.status = 'cancelled';
  order.sagaStatus = 'compensated';
  order.cancellationReason = reason;
  order.cancelledAt = new Date().toLocaleString('en-IN');

  console.log(`🔴 COMPENSATION: Order #${order.id} cancelled — ${reason}`);
};


// COMPENSATE Step 3 — refund payment
const refundPayment = async (order) => {
  try {
    const service = await lookupService('payment-service');
    if (!service) {
      console.error(`❌ COMPENSATION FAILED: payment-service not found`);
      return;
    }

    const url = buildUrl(service, '/payments/refund');
    await axios.post(url, { orderId: order.id });

    order.steps.push({
      step: 3,
      name: 'refundPayment',
      status: 'compensated'
    });

    console.log(`🔴 COMPENSATION: Payment refunded for order #${order.id}`);

  } catch (error) {
    console.error(`❌ COMPENSATION FAILED: refund error — ${error.message}`);
  }
};


// COMPENSATE Step 5 — notify customer of failure
const notifyFailure = (order, reason, rabbitChannel, EXCHANGE_NAME) => {
  try {
    if (!rabbitChannel) return;

    const message = JSON.stringify({
      eventType: 'order.cancelled',
      data: {
        orderId: order.id,
        customerId: order.customerId,
        reason
      },
      timestamp: new Date().toISOString()
    });

    rabbitChannel.publish(
      EXCHANGE_NAME,
      'order.cancelled',
      Buffer.from(message),
      { persistent: true }
    );

    console.log(`🔴 COMPENSATION: Failure notification sent to customer`);

  } catch (error) {
    console.error(`❌ Failure notification error:`, error.message);
  }
};




// ─── Main Saga Orchestrator ───────────────────────────
const runSaga = async (orders, nextOrderId, orderData, rabbitChannel, EXCHANGE_NAME) => {

  const sagaLog = [];  // tracks every action taken
  let order = null;

  try {

    // ── STEP 1: Create Order ──────────────────────────
    sagaLog.push({ step: 1, action: 'createOrder', status: 'started' });
    order = createOrder(orders, nextOrderId, orderData);
    sagaLog.push({ step: 1, action: 'createOrder', status: 'success' });

    // ── STEP 2: Verify Restaurant ─────────────────────
    sagaLog.push({ step: 2, action: 'verifyRestaurant', status: 'started' });
    await verifyRestaurant(order);
    sagaLog.push({ step: 2, action: 'verifyRestaurant', status: 'success' });

    // ── STEP 3: Process Payment ───────────────────────
    sagaLog.push({ step: 3, action: 'processPayment', status: 'started' });
    await processPayment(order, orderData.shouldFail);
    sagaLog.push({ step: 3, action: 'processPayment', status: 'success' });

    // ── STEP 4: Assign Delivery ───────────────────────
    sagaLog.push({ step: 4, action: 'assignDelivery', status: 'started' });
    await assignDelivery(order);
    sagaLog.push({ step: 4, action: 'assignDelivery', status: 'success' });

    // ── STEP 5: Notify Customer ───────────────────────
    notifyCustomer(order, rabbitChannel, EXCHANGE_NAME);
    sagaLog.push({ step: 5, action: 'notifyCustomer', status: 'success' });

    // ── ALL STEPS DONE ────────────────────────────────
    order.status = 'confirmed';
    order.sagaStatus = 'completed';

    console.log(`\n🎉 SAGA COMPLETED — Order #${order.id} confirmed!`);
    console.log(`   Total: ₹${order.totalAmount}`);
    console.log(`   Agent: ${order.delivery?.agent?.name}`);
    console.log(`   Txn:   ${order.transactionId}\n`);

    return {
      success: true,
      order,
      sagaLog
    };

  } catch (error) {

    // ── SOMETHING FAILED — RUN COMPENSATIONS ─────────
    console.log(`\n🔴 SAGA FAILED at: ${error.message}`);
    console.log(`🔄 Running compensations...`);

    sagaLog.push({ action: 'compensation', reason: error.message });

    // Compensate Step 3 — refund payment if it was processed
    const paymentStep = sagaLog.find(
      l => l.step === 3 && l.status === 'success'
    );
    if (paymentStep) {
      await refundPayment(order);
      sagaLog.push({ step: 3, action: 'refundPayment', status: 'compensated' });
    }

    // Compensate Step 1 — cancel order
    if (order) {
      cancelOrder(order, error.message);
      sagaLog.push({ step: 1, action: 'cancelOrder', status: 'compensated' });
    }

    // Notify customer of failure
    if (order) {
      notifyFailure(order, error.message, rabbitChannel, EXCHANGE_NAME);
      sagaLog.push({ step: 5, action: 'notifyFailure', status: 'compensated' });
    }

    console.log(`\n🔴 SAGA COMPENSATED — Order #${order?.id} cancelled\n`);

    return {
      success: false,
      order,
      sagaLog,
      error: error.message
    };
  }
};

// ─── Export ───────────────────────────────────────────
module.exports = { runSaga };



// Before step runs:
// sagaLog.push({ step: 3, action: 'processPayment', status: 'started' })

// After step succeeds:
// sagaLog.push({ step: 3, action: 'processPayment', status: 'success' })

// If step fails — catch block checks sagaLog:
// const paymentStep = sagaLog.find(l => l.step === 3 && l.status === 'success')
// → was payment successful? → yes → compensate (refund)
// → was payment successful? → no  → skip refund (nothing to refund)



// SAGA FAILED
//     ↓
// Check sagaLog:
//     ↓
// step 3 = success? → YES → refundPayment ✅
//                   → NO  → skip refund ✅
//     ↓
// order exists?    → YES → cancelOrder ✅
//                 → NO  → skip (order never created) ✅
//     ↓
// order exists?    → YES → notifyFailure ✅
//                 → NO  → skip ✅



