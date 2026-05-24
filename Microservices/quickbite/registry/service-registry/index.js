// Service Registry is like a phonebook — every service registers here when it starts. 
// So we build this first because all other services will talk to it.


// What our Registry will do:

// Service comes online → registers itself (name, host, port)
// Every 30 seconds → service sends heartbeat ("I'm still alive")
// No heartbeat → registry removes that service
// Anyone can ask → "where is restaurant-service?" → registry gives back the address



// Registry needs to do 3 things:
// 1. Register → save service details when it joins
// 2. Heartbeat → service says "I'm alive" every 30 sec
// 3. Lookup → someone asks "where is restaurant-service?"
// 4. Cleanup → if no heartbeat for 35 sec → remove that service




const express = require('express');
const app = express();
app.use(express.json());


// This is our "database" — just an object in memory for now
const registry = {};


// Any service calls this when it starts
app.post('/register', (req, res) => {
  const { name, host, port } = req.body;

  registry[name] = {
    host,
    port,
    lastHeartbeat: Date.now()  // record when it registered
  };

  console.log(`✅ Registered: ${name} at ${host}:${port}`);
  res.json({ message: `${name} registered successfully` });
});



// Service calls this every 30 sec to say "still alive"
app.put('/heartbeat/:name', (req, res) => {
  const { name } = req.params;

  if (registry[name]) {
    registry[name].lastHeartbeat = Date.now();
    console.log(`💓 Heartbeat from: ${name}`);
    res.json({ message: `Heartbeat received from ${name}` });
  } else {
    res.status(404).json({ message: `${name} not found in registry` });
  }
});



// Anyone calls this to find a service
app.get('/lookup/:name', (req, res) => {
  const { name } = req.params;
  const service = registry[name];

  if (service) {
    res.json({ host: service.host, port: service.port });
  } else {
    res.status(404).json({ message: `${name} not found` });
  }
});



// Runs every 35 seconds — removes services with no heartbeat
setInterval(() => {
  const now = Date.now();

  Object.keys(registry).forEach((name) => {
    const timeSinceLastHeartbeat = now - registry[name].lastHeartbeat;

    if (timeSinceLastHeartbeat > 35000) {
      console.log(`❌ Removing dead service: ${name}`);
      delete registry[name];
    }
  });
}, 35000);



app.listen(3000, () => {
  console.log('📋 Service Registry running on port 3000');
});





// How a Service will USE this Registry:

// 1 — Register itself on startup:
// Restaurant Service starts on port 3001
// → immediately calls POST localhost:3000/register
// → sends { name: "restaurant-service", host: "localhost", port: 3001 }
// → Registry saves it ✅


// 2 — Send heartbeat every 30 seconds:
// Every 30 sec → calls PUT localhost:3000/heartbeat/restaurant-service
// → Registry updates lastHeartbeat timestamp
// → Service stays alive in registry ✅


// When Order Service wants to talk to Restaurant Service:
// Order Service → GET localhost:3000/lookup/restaurant-service
// → Registry returns { host: "localhost", port: 3001 }
// → Order Service now calls localhost:3001 directly ✅



// How in REAL LIFE Service Registry is used:

//  Consul (Language agnostic — most popular in Node.js world)
// Made by HashiCorp
// Services register via HTTP or config file
// Has built-in health checks (not just heartbeat — actually hits your /health endpoint)
// Has a beautiful UI dashboard
// Used by: most production Node.js microservices




//  Kubernetes (Modern cloud world)
// You don't even register manually
// K8s automatically registers/deregisters pods (containers)
// Services find each other by service name — K8s handles the rest
// This is Third Party Registration Pattern — the platform does it for you
// Used by: almost every big tech company today

