Backend for Frontend (BFF) — What It Actually Means
Common Misconception

A very common misunderstanding is:

“We need separate BFFs for mobile and desktop users of the same website.”

That is incorrect.

Same Website ≠ Different BFFs

If users open the same website on different devices:

abc.com on mobile browser
abc.com on desktop browser
abc.com on tablet browser

they still use the same BFF.
What BFF Is Actually For

BFF (Backend for Frontend) is meant for:

Completely different client applications
Different frontend codebases
Different frontend teams
Different release cycles
Correct Use Cases for BFF
Scenario 1 — Different Applications
Swiggy Website (React)      → BFF Web    → Gateway → Services
Swiggy Mobile App (Flutter) → BFF Mobile → Gateway → Services

Why separate BFFs here?

Because these are:

Two different codebases
Two different frontend teams
Two different deployment/release cycles
Different UX requirements
Different payload requirements
Scenario 2 — Same Website on Different Devices
User opens abc.com on mobile browser  ┐
User opens abc.com on desktop browser ├→ SAME BFF → Gateway → Services
User opens abc.com on tablet          ┘

This is still:

One website
One frontend codebase
One deployment
One BFF

The UI differences are handled using:

Responsive CSS
Media queries
Adaptive layouts

NOT by creating separate BFFs.

Responsive Design Handles Device Differences
Example
/* Mobile view */
@media (max-width: 768px) {
  .restaurant-card {
    display: compact;
  }
}

/* Desktop view */
@media (min-width: 769px) {
  .restaurant-card {
    display: detailed;
  }
}

Frontend responsiveness solves:

Layout differences
Visibility differences
Styling differences
Component arrangement

A BFF is not needed for this.

Real-Life Example
Mobile App
Swiggy Mobile App (Flutter / React Native)
// This code lives inside the mobile app
// Hardcoded by mobile developers

const API_BASE = 'https://bff-mobile.swiggy.com'

// When user clicks order button:
onClick() {
  fetch(`${API_BASE}/restaurants`)
}

This app always talks to:

bff-mobile.swiggy.com
Web App
Swiggy Website (React)
// This code lives inside the web app
// Hardcoded by web developers

const API_BASE = 'https://bff-web.swiggy.com'

// When user clicks order button:
onClick() {
  fetch(`${API_BASE}/restaurants`)
}

This app always talks to:

bff-web.swiggy.com
Key Point

The client application itself decides which BFF to call.

That decision is:

Hardcoded into the application
Based on the application's codebase
NOT based on screen size
Real Data Flow Example
📱 Mobile App Flow
Mobile App (Flutter)
↓
User clicks "View Restaurants"
↓
Calls:
https://bff-mobile.swiggy.com/restaurants
↓
BFF Mobile calls Gateway
↓
Gateway routes to Restaurant Service
↓
Restaurant Service returns full data
↓
BFF Mobile shapes response:
{id, name, rating}
↓
Lightweight response for mobile
↓
Mobile UI renders
💻 Web App Flow
Web App (React)
↓
User clicks "View Restaurants"
↓
Calls:
https://bff-web.swiggy.com/restaurants
↓
BFF Web calls Gateway
↓
Gateway routes to Restaurant Service
↓
Restaurant Service returns full data
↓
BFF Web shapes response:
{id, name, rating, cuisine, priceRange, totalItems}
↓
Rich response for web UI
↓
Desktop UI renders
Why BFF Is Useful
Without BFF
Mobile Team:
"Please give us smaller payloads"

Web Team:
"Please give us richer payloads"

Backend Team:
Tries to satisfy both clients
↓
Messy APIs
↓
Tight coupling
↓
Everyone unhappy
With BFF
Mobile Team:
Owns BFF Mobile
Shapes data themselves

Web Team:
Owns BFF Web
Shapes data themselves

Backend Team:
Returns complete canonical data
Keeps APIs clean

Benefits:

Better frontend autonomy
Cleaner backend APIs
Faster frontend iteration
Reduced coordination overhead
Client-specific optimizations
When Should You Use a BFF?
Situation	Use BFF?
Same website, different screen sizes	❌ No
Website + Mobile App	✅ Yes
Website + Smart TV App	✅ Yes
Website + Third-party API consumers	✅ Yes
Internal dashboard + Customer-facing app	✅ Yes
Different frontend teams/codebases	✅ Yes
Final Summary

BFF is not about mobile vs desktop screens.

BFF is about:

Different client applications
Different frontend teams
Different frontend requirements
Different response shapes

If it is the same website, responsive design handles the UI differences.

If it is a different application (mobile app, TV app, partner app, dashboard, etc.), then separate BFFs make sense.










Without BFF:
Mobile team → begs backend team for lighter response
Web team    → begs backend team for richer response
Backend     → messy API trying to satisfy everyone 😤

With BFF:
Each frontend team OWNS their BFF
They shape data themselves
Backend stays clean ✅









📱 Mobile user places order:

Mobile App
  ↓ POST /orders (no token needed from app)
BFF Mobile :3004
  ↓ POST /orders (adds mobile-token-123 automatically)
API Gateway :3003
  ↓ auth check ✅ rate limit check ✅
  ↓ asks Registry :3000 → "where is order-service?"
  ↓ gets { host: localhost, port: 3002 }
Order Service :3002
  ↓ asks Registry :3000 → "where is restaurant-service?"
  ↓ gets { host: localhost, port: 3001 }
Restaurant Service :3001
  ↓ confirms restaurant exists ✅
Order Service :3002
  ↓ creates order → returns full order data
API Gateway :3003
  ↓ pipes response back
BFF Mobile :3004
  ↓ shapes to mobile format { orderId, status, total, message }
Mobile App
  ↓ shows "🎉 Order placed successfully!"