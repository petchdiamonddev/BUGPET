import express from "express";
import {
  getProducts,
  getProduct,
  latestProducts,
  getProductsByCategory,
  getRelatedProducts,
  getProductReviews,
  createProductReview,
  adminPreviewReviews,
} from "../controllers/product.js";

export const productRouter = express.Router();

productRouter.get("/", getProducts);
productRouter.get("/search", getProducts);
productRouter.get("/product_id/:id", getProduct);
productRouter.get("/latest", latestProducts);
productRouter.get("/related", getRelatedProducts);
productRouter.get("/category", getProductsByCategory);
productRouter.get("/:id/reviews", getProductReviews);
productRouter.post("/:id/reviews", createProductReview);
productRouter.get("/:id/reviews/admin-preview", adminPreviewReviews);
