import { ENV, validateEnv } from "./config/env.js";
import { connectDB, disconnectDB } from "./config/database.js";
import { seedMonitorOnly } from "./config/db.js";
import { startQrExpiryJob, stopQrExpiryJob } from "./jobs/qrExpiryJob.js";
import app from "./app.js";

// Validate environment
validateEnv();

// Ensure Class Monitor account exists without seeding sample data
seedMonitorOnly();

let server;

// Connect to MongoDB and wait for hydration before listening
connectDB()
  .catch((err) => {
    console.warn("[Server] DB connection warning:", err.message);
  })
  .finally(() => {
    // Start background cron jobs
    startQrExpiryJob();

    const PORT = ENV.PORT;
    server = app.listen(PORT, "0.0.0.0", () => {
      console.log(`[Backend Server] Operational on http://0.0.0.0:${PORT}`);
      console.log(`[Backend Server] API root: http://0.0.0.0:${PORT}/api`);
      console.log(
        `[Backend Server] Health probe: http://0.0.0.0:${PORT}/api/health`,
      );
    });
  });

// Graceful Server Shutdown Handler
function handleGracefulShutdown(signal) {
  console.log(
    `\n[Server] Received ${signal}. Initiating graceful shutdown sequence...`,
  );

  stopQrExpiryJob();

  if (server) {
    server.close(async () => {
      console.log("[Server] HTTP connections closed.");
      try {
        await disconnectDB();
        console.log("[Server] Database disconnected cleanly.");
        process.exit(0);
      } catch (err) {
        console.error("[Server] Error during database disconnect:", err);
        process.exit(1);
      }
    });
  } else {
    process.exit(0);
  }

  // Force exit after 10 seconds if hanging
  setTimeout(() => {
    console.error("[Server] Forced shutdown due to timeout.");
    process.exit(1);
  }, 10000);
}

process.on("SIGTERM", () => handleGracefulShutdown("SIGTERM"));
process.on("SIGINT", () => handleGracefulShutdown("SIGINT"));

export default server;
