//  API Gateway 🚪
// Single entry point — client talks to only this, never directly to services
// Routing — /restaurants/** → Restaurant Service, /orders/** → Order Service
// Auth check — validates a simple token before forwarding request
// Rate limiting — only 10 requests per minute per client
// Asks registry for service addresses — never hardcodes them





const express = require('express');
const axios = require('axios');
const { createProxyMiddleware } = require('http-proxy-middleware');
const rateLimit = require('express-rate-limit');

const app = express();
// app.use(express.json());


const PORT = 3003;
const REGISTRY_URL = 'http://localhost:3000';


// Valid tokens — in real life this would be JWT validation
// For now we just check against this list
const VALID_TOKENS = ['mobile-token-123', 'web-token-456', 'test-token-789'];


// Route map — which path goes to which service
const ROUTE_MAP = {
  '/restaurants': 'restaurant-service',
  '/orders': 'order-service',
  '/delivery':    'delivery-service',
  '/payments':     'payment-service'
};




// Why ROUTE_MAP?
// This is the heart of the gateway — it defines routing rules:
// Request comes in for /restaurants/1
// → Gateway checks ROUTE_MAP
// → finds '/restaurants' → 'restaurant-service'
// → asks registry where restaurant-service is
// → forwards request there ✅

// Request comes in for /orders
// → Gateway checks ROUTE_MAP
// → finds '/orders' → 'order-service'
// → asks registry where order-service is
// → forwards request there ✅




// Request arrives at Gateway
//         ↓
// authMiddleware runs first
//         ↓
// No header?        → 401 Unauthorized ❌
// Invalid token?    → 403 Forbidden ❌
// Valid token?      → next() → continue ✅


// Auth middleware — runs on every request before anything else
const authMiddleware = (req, res, next) => {
  // Step 1 — get token from request header
  const token = req.headers['authorization'];

  // Step 2 — no token at all?
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'No token provided. Add authorization header.'
    });
  }

  
  // Step 3 — token exists but is it valid?
  if (!VALID_TOKENS.includes(token)) {
    return res.status(403).json({
      success: false,
      message: 'Invalid token. Access denied.'
    });
  }

  // Step 4 — token is valid, move to next middleware
  console.log(`🔐 Auth passed for token: ${token}`);
  next();
};



// Rate limit middleware — max 10 requests per minute per client
const rateLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute window
    max: 10,             // max 10 requests per window
    keyGenerator: (req) => {
        // if token exists → use token as key
        // if not → use ip (normalizing IPv6 to avoid bypass)
        return req.headers['authorization'] ||
            req.ip?.replace(/^::ffff:/, '') ||
            'unknown';
    },
  handler: (req, res) => {
    console.log(`🚫 Rate limit exceeded for: ${req.headers['authorization']}`);
    res.status(429).json({
      success: false,
      message: 'Too many requests. Please wait 1 minute.'
    });
  }
});


// mobile-token-123 sends request 1  → ✅ allowed
// mobile-token-123 sends request 2  → ✅ allowed
// ...
// mobile-token-123 sends request 10 → ✅ allowed
// mobile-token-123 sends request 11 → ❌ 429 Too Many Requests

// web-token-456 sends request 1     → ✅ allowed  (separate counter!)



// Key thing — keyGenerator:

// By default rate limiter tracks by IP address. But we changed it to track by token — so each client has their own separate counter.

//What is OUR code using?
// Our code is using Fixed Window Counter algorithm (express-rate-limit default)



// Ask registry where a service is
const lookupService = async (serviceName) => {
  try {
    const response = await axios.get(`${REGISTRY_URL}/lookup/${serviceName}`);
    return response.data; // { host, port }
  } catch (error) {
    console.error(`❌ Service not found in registry: ${serviceName}`);
    return null;
  }
};



// Apply auth and rate limit to all routes
app.use(authMiddleware);
app.use(rateLimiter);



// Dynamic routing — driven by ROUTE_MAP
Object.entries(ROUTE_MAP).forEach(([path, serviceName]) => {
  app.use(path, async (req, res, next) => {

    const service = await lookupService(serviceName);

    if (!service) {
      return res.status(503).json({
        success: false,
        message: `${serviceName} is currently unavailable`
      });
    }

    console.log(`🔀 Routing ${path} → ${service.host}:${service.port}`);


    //Takes your request → forwards it to another server → brings response back
      createProxyMiddleware({
          target: `http://${service.host}:${service.port}`,                // WHERE to forward
          changeOrigin: true,                                              // HOW to forward
          pathRewrite: (path, req) => {                                    // WHAT path to use
              // req.originalUrl has the full path: /restaurants/1
              // we want to forward that as-is
              console.timeLog("!!!!Forwarding request to:", `http://${service.host}:${service.port}${req.originalUrl}`);
              console.log("write path rewite", req.originalUrl);
              return req.originalUrl;
          },
          on: {
              error: (err, req, res) => {
                  res.status(502).json({
                      success: false,
                      message: `Error forwarding to ${serviceName}`
                  });
              }
          }
      })(req, res, next);   //When you add (req, res, next) — you are calling that function with the current request:

  });
});



// GET /restaurants/1 with token: test-token-789
//         ↓
// authMiddleware → token in VALID_TOKENS? ✅
//         ↓
// rateLimiter → under 10 requests/min? ✅
//         ↓
// Object.entries(ROUTE_MAP) loop
// → finds '/restaurants' → 'restaurant-service'
//         ↓
// lookupService('restaurant-service')
// → asks Registry :3000
// → gets { host: localhost, port: 3001 }
//         ↓
// createProxyMiddleware forwards to
// → http://localhost:3001/restaurants/1
//         ↓
// Restaurant Service handles & responds
//         ↓
// Response flows back to client ✅






app.listen(PORT, () => {
  console.log(`🚪 API Gateway running on port ${PORT}`);
  console.log(`🔐 Auth enabled`);
  console.log(`⏱️  Rate limiting enabled — 10 requests/min`);

  console.log(`🗺️  Routes configured:`);

  Object.entries(ROUTE_MAP).forEach(([route, service]) => {
    console.log(`    ${route} → ${service}`);
  });
});


// Gateway is the entry point — nothing calls the gateway via registry. Clients call it directly at port 3003. So no need to register.