import dns from "dns";
import mongoose from "mongoose";
import { ENV } from "./env.js";

let isConnected = false;
let listenersAttached = false;

async function isSrvReachable(mongoUri) {
  if (!mongoUri || !mongoUri.startsWith("mongodb+srv://")) return true;
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) return true;
  try {
    const withoutScheme = mongoUri.slice("mongodb+srv://".length);
    const afterAuth = withoutScheme.includes("@")
      ? withoutScheme.split("@").slice(1).join("@")
      : withoutScheme;
    const host = afterAuth.split("/")[0].split("?")[0].trim();
    if (!host) return false;
    await dns.promises.resolveSrv(`_mongodb._tcp.${host}`);
    return true;
  } catch {
    return false;
  }
}

let connectionPromise = null;

export async function connectDB() {
  if (mongoose.connection.readyState === 1 || isConnected) return;
  if (connectionPromise) return connectionPromise;

  connectionPromise = (async () => {
    if (ENV.NODE_ENV === "test" || process.env.NODE_ENV === "test") {
      return;
    }

    const mongoUri = ENV.MONGODB_URI;
    if (!mongoUri) {
      console.log(
        "[Database] No MongoDB URI configured; running in Persistent Store Mode.",
      );
      return;
    }

    const reachable = await isSrvReachable(mongoUri);
    if (!reachable) {
      console.log(
        "[Database] MongoDB SRV host is unreachable; running in Persistent Store Mode.",
      );
      return;
    }

    try {
      mongoose.set("strictQuery", true);

      if (!listenersAttached) {
        listenersAttached = true;

        mongoose.connection.on("connected", () => {
          isConnected = true;
          console.log(
            `[Database] MongoDB connected successfully to ${mongoose.connection.name}`,
          );
        });

        mongoose.connection.on("error", (err) => {
          isConnected = false;
          console.log(
            "[Database] MongoDB unavailable; using Persistent Store Mode:",
            err.message,
          );
        });

        mongoose.connection.on("disconnected", () => {
          isConnected = false;
          console.log(
            "[Database] MongoDB disconnected; using Persistent Store Mode",
          );
        });
      }

      // Connect to MongoDB Atlas or local MongoDB
      await mongoose.connect(mongoUri, {
        serverSelectionTimeoutMS: 8000,
        connectTimeoutMS: 8000,
      });
      isConnected = true;

      const { db } = await import("./db.js");
      await db.hydrateFromMongo();
    } catch (err) {
      isConnected = false;
      console.log(
        `[Database] MongoDB unavailable (${err.message}); running in Persistent Store Mode.`,
      );
    } finally {
      connectionPromise = null;
    }
  })();

  return connectionPromise;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    isConnected = false;
    console.log("[Database] MongoDB connection closed");
  }
}

export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}
