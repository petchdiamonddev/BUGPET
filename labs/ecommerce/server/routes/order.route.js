import express from "express";
import { getOrderDetails, getOrders } from "../controllers/order.js";
import { checkout } from "../controllers/checkout.js";

export const orderRouter = express.Router();

orderRouter.get("/", getOrders);
orderRouter.post("/checkout", checkout);
orderRouter.get("/:order_id", getOrderDetails);
