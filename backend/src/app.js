import express from "express";
import cors from "cors";
import helmet from "helmet";
import { ENV } from "./config/env.js";
import { logRequest } from "./utils/logger.js";
import { generalLimiter } from "./middleware/rateLimiter.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { notFoundHandler } from "./middleware/notFound.js";
import healthRoutes from "./routes/healthRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import academicRoutes from "./routes/academicRoutes.js";
import sessionRoutes from "./routes/sessionRoutes.js";
import attendanceRoutes from "./routes/attendanceRoutes.js";
import exportRoutes from "./routes/exportRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";
import announcementRoutes from "./routes/announcementRoutes.js";
import { connectDB, isDbConnected } from "./config/database.js";
import { db } from "./config/db.js";

const app = express();

// Enable trust proxy for Cloud Run and reverse proxies
app.set("trust proxy", 1);

// 1. Security Headers via Helmet (iframe and development friendly)
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: false,
    crossOriginOpenerPolicy: false,
    frameguard: false,
  }),
);

// 2. Configurable Cross-Origin Resource Sharing (CORS)
app.use(
  cors({
    origin: [
      ENV.FRONTEND_URL,
      "http://localhost:3000",
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "http://127.0.0.1:3000",
    ],
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

// 3. Body Parsers with payload limits
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// 4. Safe Request Logging (Redacting passwords, secrets, and OTPs)
app.use(logRequest);

// 4.5. Ensure MongoDB is connected, fresh across serverless instances, and flushed before responding
app.use("/api", async (req, res, next) => {
  try {
    await connectDB();
    if (process.env.NODE_ENV !== "test" && isDbConnected()) {
      const isMutation = !["GET", "HEAD", "OPTIONS"].includes(req.method);
      const isStatusCriticalRead =
        req.path.startsWith("/students") ||
        req.path.startsWith("/auth/") ||
        req.path.startsWith("/attendance/overview") ||
        req.path.startsWith("/sessions");
      await db.ensureFreshFromMongo(isMutation || isStatusCriticalRead);
    }
  } catch (err) {
    console.warn("[Database Middleware] Connection warning:", err.message);
  }

  if (
    process.env.NODE_ENV !== "test" &&
    !["GET", "HEAD", "OPTIONS"].includes(req.method)
  ) {
    const origJson = res.json.bind(res);
    res.json = (body) => {
      db.flush()
        .catch(() => {})
        .finally(() => {
          if (!res.headersSent && !res.writableEnded) {
            origJson(body);
          }
        });
      return res;
    };
  }

  next();
});

// 5. Global Rate Limiter
app.use("/api", generalLimiter);

// 6. Mount Health Diagnostics Route
app.use("/api", healthRoutes);

// 7. Mount Feature API Routes (Sensitive auth endpoints apply authLimiter inside authRoutes)
app.use("/api/auth", authRoutes);
app.use("/api", academicRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/announcements", announcementRoutes);
app.use("/api/export", exportRoutes);
app.use("/api/reports", reportRoutes);

// 8. Unhandled Route 404 Handler
app.use(notFoundHandler);

// 9. Centralized Error Handler (No stack leaks in production)
app.use(errorHandler);

export default app;
