// Mobile App  → BFF Mobile → gets LESS data (battery/bandwidth saving)
// Web App     → BFF Web    → gets MORE data (rich UI needs more info)

// Mobile App → BFF Mobile :3004 → API Gateway :3003 → Services
// Web App    → BFF Web    :3005 → API Gateway :3003 → Services


// BFF Mobile response (light):
// json{
//   "id": 1,
//   "name": "Pizza Palace",
//   "rating": 4.5
// }



// User opens Mobile App
// → App has bff-mobile.quickbite.com hardcoded
// → calls /restaurants
// → hits BFF Mobile
// → BFF Mobile calls Gateway with mobile-token
// → Gateway forwards to Restaurant Service
// → Response shaped for mobile (light) 📱




const express = require('express');
const axios = require('axios');

const app = express();
app.use(express.json());

const PORT = 3004;
const GATEWAY_URL = 'http://localhost:3003';

// BFF Mobile uses mobile token to talk to gateway
const MOBILE_TOKEN = 'mobile-token-123';

// Axios instance — pre-configured to always send mobile token
const gatewayClient = axios.create({
  baseURL: GATEWAY_URL,
  headers: {
    'authorization': MOBILE_TOKEN
  }
});



// Mobile App calls BFF Mobile :3004
//         ↓
// BFF Mobile calls Gateway :3003
// with mobile-token-123 automatically
//         ↓
// Gateway validates token ✅
//         ↓
// Gateway forwards to actual service
//         ↓
// Response comes back to BFF Mobile
//         ↓
// BFF Mobile shapes it for mobile
//         ↓
// Mobile App gets light response ✅





/// GET /restaurants → light version for mobile
app.get('/restaurants', async (req, res) => {
  try {
    // Step 1 — call gateway (token auto-added by gatewayClient)
    const response = await gatewayClient.get('/restaurants');
    const restaurants = response.data.data;

    // Step 2 — shape for mobile (only what mobile needs)
    const mobileData = restaurants.map(r => ({
      id: r.id,
      name: r.name,
      rating: r.rating
      // No cuisine — mobile doesn't show it
      // No menu — separate call for that
    }));

    res.json({ success: true, source: 'bff-mobile', data: mobileData });

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});




// GET /restaurants/:id/menu → compact menu for mobile
app.get('/restaurants/:id/menu', async (req, res) => {
  try {
    const response = await gatewayClient.get(`/restaurants/${req.params.id}/menu`);
    const menu = response.data.data;

    // Mobile only needs item name and price — nothing else
    const mobileMenu = menu.map(item => ({
      id: item.id,
      item: item.item,
      price: `₹${item.price}`  // formatted as string for mobile display
    }));

    res.json({ success: true, source: 'bff-mobile', data: mobileMenu });

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});




// POST /orders → place order from mobile
app.post('/orders', async (req, res) => {
  try {
    const response = await gatewayClient.post('/orders', req.body);
    const order = response.data.data;

    // Mobile only needs minimal confirmation
    const mobileResponse = {
      orderId: order.id,
      status: order.status,
      total: `₹${order.totalAmount}`,
      message: '🎉 Order placed successfully!'
    };

    res.status(201).json({ success: true, source: 'bff-mobile', data: mobileResponse });

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});



app.listen(PORT, () => {
  console.log(`📱 BFF Mobile running on port ${PORT}`);
  console.log(`🔗 Connected to Gateway: ${GATEWAY_URL}`);
});


