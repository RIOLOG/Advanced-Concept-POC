// Mobile App  → BFF Mobile → gets LESS data (battery/bandwidth saving)
// Web App     → BFF Web    → gets MORE data (rich UI needs more info)

// Mobile App → BFF Mobile :3004 → API Gateway :3003 → Services
// Web App    → BFF Web    :3005 → API Gateway :3003 → Services


// {
//   "id": 1,
//   "name": "Pizza Palace",
//   "cuisine": "Italian",
//   "rating": 4.5,
//   "totalItems": 3,
//   "priceRange": "₹99 - ₹349"
// }






// User opens Web Browser
// → Web app has bff-web.quickbite.com hardcoded
// → calls /restaurants
// → hits BFF Web
// → BFF Web calls Gateway with web-token
// → Gateway forwards to Restaurant Service
// → Response shaped for web (rich) 💻






const express = require('express');
const axios = require('axios');

const app = express();
app.use(express.json());

const PORT = 3005;
const GATEWAY_URL = 'http://localhost:3003';

const WEB_TOKEN = 'web-token-456';

// Axios instance — pre-configured with web token
const gatewayClient = axios.create({
  baseURL: GATEWAY_URL,
  headers: {
    'authorization': WEB_TOKEN
  }
});



// GET /restaurants → rich version for web
app.get('/restaurants', async (req, res) => {
  try {
    const response = await gatewayClient.get('/restaurants');
    const restaurants = response.data.data;

    // Web gets RICHER data than mobile
    const webData = restaurants.map(r => ({
      id: r.id,
      name: r.name,
      cuisine: r.cuisine,           // extra vs mobile
      rating: r.rating,
      ratingLabel: r.rating >= 4.5  // extra vs mobile
        ? '⭐ Top Rated'
        : r.rating >= 4.0
        ? '👍 Popular'
        : '🆕 New',
    }));

    res.json({ success: true, source: 'bff-web', data: webData });

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});




// GET /restaurants/:id → web gets restaurant + menu in ONE call
// Mobile makes two separate calls to save bandwidth
// Web makes one combined call for richer UI
app.get('/restaurants/:id', async (req, res) => {
  try {
    // Call both endpoints simultaneously
    const [restaurantRes, menuRes] = await Promise.all([
      gatewayClient.get(`/restaurants/${req.params.id}`),
      gatewayClient.get(`/restaurants/${req.params.id}/menu`)
    ]);

    const restaurant = restaurantRes.data.data;
    const menu = menuRes.data.data;

    // Web gets everything in one response
    const webData = {
      id: restaurant.id,
      name: restaurant.name,
      cuisine: restaurant.cuisine,
      rating: restaurant.rating,
      totalItems: menu.length,
      priceRange: `₹${Math.min(...menu.map(m => m.price))} - ₹${Math.max(...menu.map(m => m.price))}`,
      menu: menu.map(item => ({
        id: item.id,
        item: item.item,
        price: item.price,
        formattedPrice: `₹${item.price}`
      }))
    };

    res.json({ success: true, source: 'bff-web', data: webData });

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});





// POST /orders → richer confirmation for web
app.post('/orders', async (req, res) => {
  try {
    const response = await gatewayClient.post('/orders', req.body);
    const order = response.data.data;

    // Web gets full order details in confirmation
    const webResponse = {
      orderId: order.id,
      customerId: order.customerId,
      restaurantId: order.restaurantId,
      items: order.items,
      totalAmount: order.totalAmount,
      formattedTotal: `₹${order.totalAmount}`,
      status: order.status,
      placedAt: new Date().toLocaleString('en-IN'),
      message: '🎉 Your order has been placed successfully!'
    };

    res.status(201).json({ success: true, source: 'bff-web', data: webResponse });

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});




app.listen(PORT, () => {
  console.log(`🖥️  BFF Web running on port ${PORT}`);
  console.log(`🔗 Connected to Gateway: ${GATEWAY_URL}`);
});


