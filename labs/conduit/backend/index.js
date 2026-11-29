require("dotenv").config();
const env = process.env.NODE_ENV || "development";
const PORT = process.env.PORT || 3001;
const express = require("express");
const cors = require("cors");
const { sequelize } = require("./models");
const errorHandler = require("./middleware/errorHandler");

const usersRoutes = require("./routes/users");
const userRoutes = require("./routes/user");
const articlesRoutes = require("./routes/articles");
const profilesRoutes = require("./routes/profiles");
const tagsRoutes = require("./routes/tags");

const path = require("path");
const { seed } = require("./lab/seed");
const lab = require("./config/lab");
const adminRoutes = require("./routes/admin");

const app = express();
if (env !== "production") app.use(cors());
app.use(express.json());

const distDir = path.resolve(__dirname, "../frontend/dist");
if (env === "production") {
  app.use(express.static(distDir));
} else {
  app.get("/", (req, res) => res.json({ status: "API is running on /api" }));
}
app.use("/api/users", usersRoutes);
app.use("/api/user", userRoutes);
app.use("/api/articles", articlesRoutes);
app.use("/api/profiles", profilesRoutes);
app.use("/api/tags", tagsRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api", (req, res) =>
  res.status(404).json({ errors: { body: ["Not found"] } }),
);
if (env === "production") {
  // SPA fallback ให้ react-router เปิดหน้าตรงๆ ได้
  app.get("/*any", (req, res) => res.sendFile(path.join(distDir, "index.html")));
}
app.use(errorHandler);

(async () => {
  try {
    await sequelize.sync({ alter: true });
    await seed();
    console.log(`Lab config: ${JSON.stringify(lab.active)}`);
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  } catch (error) {
    console.error("Unable to start:", error);
    process.exit(1);
  }
})();
