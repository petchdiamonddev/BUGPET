import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import bodyParser from "body-parser";
import passport from "passport";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import path from "path";
import { fileURLToPath } from "url";
import { pool } from "./models/index.js";
import { initAndSeed } from "./lab/seed.js";
import lab from "./config/lab.js";

import { isAuthenticated } from "./controllers/auth.js";
import { authRouter } from "./routes/auth.route.js";
import { userRouter } from "./routes/user.route.js";
import { productRouter } from "./routes/product.route.js";
import { cartRouter } from "./routes/cart.route.js";
import { orderRouter } from "./routes/order.route.js";

dotenv.config();
const app = express();
const PORT = process.env.PORT || 3001;
const isProduction = process.env.NODE_ENV === "production";

if (!isProduction) {
  app.use(
    cors({
      origin: process.env.FRONT_DOMAIN || "http://localhost:3000",
      credentials: true,
    }),
  );
}

app.set("trust proxy", 1);

const pgSession = connectPgSimple(session);
app.use(
  session({
    store: new pgSession({
      pool,
      createTableIfMissing: true,
    }),
    secret: process.env.SESSION_SECRET || "dev-session-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.COOKIE_SECURE === "true",
      maxAge: 1000 * 60 * 60 * 24 * 7,
      sameSite: "lax",
    },
  }),
);

app.use(passport.initialize());
app.use(passport.session());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

app.use("/api/auth", authRouter);
app.use("/api/users", isAuthenticated, userRouter);
app.use("/api/products", productRouter);
app.use("/api/cart", isAuthenticated, cartRouter);
app.use("/api/orders", isAuthenticated, orderRouter);
app.use("/api", (req, res) => res.status(404).json({ message: "Not found" }));

if (isProduction) {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const buildDir = path.join(__dirname, "../client/build");
  app.use(express.static(buildDir));
  app.get("/*", (req, res) => {
    res.sendFile(path.join(buildDir, "index.html"));
  });
} else {
  app.get("/", (req, res) => {
    res.json({ status: "E-Commerce Lab API is running on /api" });
  });
}

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error(err.stack);
  res.status(500).json({ message: "Internal server error" });
});

(async () => {
  try {
    await initAndSeed();
    console.log(`Lab config: ${JSON.stringify(lab.active)}`);
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  } catch (error) {
    console.error("Unable to start:", error);
    process.exit(1);
  }
})();
