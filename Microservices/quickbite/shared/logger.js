const winston = require('winston');
const net = require('net');

// ─── Custom TCP Transport ─────────────────────────────
// Sends logs directly to Logstash via TCP
class TCPTransport extends winston.Transport {
  constructor(opts) {
    super(opts);
    this.host = opts.host || 'localhost';
    this.port = opts.port || 5000;
    this.client = null;
    this.connect();
  }

  connect() {
    this.client = new net.Socket();

    this.client.connect(this.port, this.host, () => {
      console.log(`📡 Logger connected to Logstash at ${this.host}:${this.port}`);
    });

    this.client.on('error', (err) => {
      // Logstash not available — silently fail, don't crash service
    });

    this.client.on('close', () => {
      // Reconnect after 5 seconds
      setTimeout(() => this.connect(), 5000);
    });
  }

  log(info, callback) {
    setImmediate(() => this.emit('logged', info));

    if (this.client && !this.client.destroyed) {
      // Send log as JSON line to Logstash
      this.client.write(JSON.stringify(info) + '\n');
    }

    callback();
  }
}

// ─── Create Logger Factory ────────────────────────────
const createLogger = (serviceName) => {
  const logger = winston.createLogger({
    // Default metadata added to every log
    defaultMeta: {
      service: serviceName
    },

    // Log format
    format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.errors({ stack: true }),
      winston.format.json()  // output as JSON
    ),

    // Where to send logs
    transports: [

      // Transport 1 — Console (so we still see logs in terminal)
      new winston.transports.Console({
        format: winston.format.combine(
          winston.format.colorize(),
          winston.format.printf(({ level, message, service, timestamp, ...meta }) => {
            const metaStr = Object.keys(meta).length
              ? '\n  ' + JSON.stringify(meta, null, 2).replace(/\n/g, '\n  ')
              : '';
            return `${timestamp} [${service}] ${level}: ${message}${metaStr}`;
          })
        )
      }),

      // Transport 2 — Logstash via TCP (sends to ELK)
      new TCPTransport({
        host: 'localhost',
        port: 5000
      })
    ]
  });

  return logger;
};

module.exports = { createLogger };