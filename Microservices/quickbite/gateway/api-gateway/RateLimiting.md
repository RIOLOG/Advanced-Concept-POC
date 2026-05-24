 Rate Limiting Algorithms
Yes you are absolutely right! There are multiple algorithms for rate limiting. Let me explain all of them clearly.

The Algorithms:
1. Fixed Window Counter
Window: 0sec -------- 60sec | 0sec -------- 60sec
        [1,2,3,4,5,6,7,8,9,10] | [1,2,3,4...]

Divide time into fixed windows (every 1 min)
Count requests in each window
Exceed limit → reject

Problem:
Window 1: 59sec → 10 requests sent ✅
Window 2: 01sec → 10 requests sent ✅
→ 20 requests in 2 seconds! 💥 (boundary exploit)
This is what express-rate-limit uses by default — including our code right now.

2. Sliding Window Counter
Current time: 1:00:45
Window looks BACK 60 seconds → from 12:59:45 to 1:00:45
Counts requests in that rolling window

No fixed boundary
Window slides with every request
Fixes the boundary exploit of Fixed Window

More accurate but uses more memory — needs to store timestamp of every request.

3. Token Bucket 🪣
Bucket capacity: 10 tokens
Refill rate: 1 token per 6 seconds

Request comes in → take 1 token → process ✅
No tokens left  → reject ❌
Tokens refill continuously over time

Allows bursting — if bucket is full, can handle 10 requests at once
Smooth refill rate
Most flexible and natural feeling for users

Example: AWS API Gateway uses Token Bucket
User was idle for 1 min → bucket is full (10 tokens)
User sends 10 requests at once → all allowed ✅ (burst)
User sends 11th request immediately → rejected ❌
Wait 6 sec → 1 token refills → 1 more request allowed

4. Leaky Bucket 🚿
Requests come in at ANY rate → go into bucket
Bucket processes at FIXED rate → like a leak
Bucket overflows → reject

Opposite of Token Bucket
No bursting allowed — always processes at fixed rate
Good for smoothing out traffic spikes
Used in network traffic shaping

10 requests arrive at once
→ bucket accepts them
→ processes 1 every 6 seconds (steady drip)
→ client gets responses slowly but steadily

5. Sliding Window Log
Store timestamp of every single request
When new request comes → count requests in last 60sec
Exceed limit → reject

Most accurate of all
Most memory expensive — stores every request timestamp
Used when precision is critical


Comparison Table:
AlgorithmAccuracyMemoryBurst AllowedUsed InFixed WindowLowLowYes (boundary exploit)express-rate-limit defaultSliding WindowHighMediumControlledNginx, RedisToken BucketHighLowYes (intentional)AWS, Stripe APILeaky BucketHighLowNoNetwork routersSliding Window LogHighestHighControlledCloudflare