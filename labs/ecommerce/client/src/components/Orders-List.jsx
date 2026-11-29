import { useState } from "react";
import { Link } from "react-router-dom";
import { fetchOrderDetail } from "../apis/orders";
import { Spinner } from "./Spinner";
import { ChevronUp, ChevronDown } from "lucide-react";

function OrderList({ orders }) {
    const [expandedOrder, setExpandedOrder] = useState(null);
    const [orderDetails, setOrderDetails] = useState({});
    const [loading, setLoading] = useState(false);

    const toggleOrderDetails = async (orderId) => {
        if (expandedOrder === orderId) {
            setExpandedOrder(null);
            return;
        }

        setLoading(true);
        const res = await fetchOrderDetail(orderId);
        setLoading(false);

        if (res.success) {
            setOrderDetails((prevDetails) => ({
                ...prevDetails,
                [orderId]: res.order,
            }));
            setExpandedOrder(orderId);
        }
    };

    return (
        <div className="space-y-4">
            {orders.length === 0 ? (
                <p>ยังไม่มีรายการคำสั่งซื้อ! <Link to="/products" className="text-mainTeal hover:underline">เลือกดูสินค้า</Link></p>
            ) : (
                orders.map((order) => (
                    <div
                        key={order.id}
                        className="p-4 border border-gray-200 shadow-sm"
                    >
                        <div className="flex justify-between items-center text-sm">
                            <div className="space-y-1">
                                <p><span className="font-medium">รหัสคำสั่งซื้อ:</span> #{order.id}</p>
                                <p><span className="font-medium">ยอดรวม:</span> {order.total_amount} บาท</p>
                                <p><span className="font-medium">สถานะ:</span> {order.status}</p>
                                {order.shipping_note && <p><span className="font-medium">หมายเหตุจัดส่ง:</span> {order.shipping_note}</p>}
                            </div>
                            <button
                                onClick={() => toggleOrderDetails(order.id)}
                                className="bg-neutral-900/10 p-2 rounded-full text-mainTeal transition-all duration-200 border border-mainTeal/25 hover:text-mainOrange"
                            >
                                {expandedOrder === order.id ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                            </button>
                        </div>

                        {expandedOrder === order.id && (
                            <div className="mt-4 space-y-2">
                                {loading ? (
                                    <Spinner />
                                ) : (
                                    orderDetails[order.id]?.map((item) => (
                                        <div key={item.product_id} className="text-sm pl-4 border-l-2 border-mainOrange">
                                            <p>Product: {item.name}</p>
                                            <p>Quantity: {item.quantity}</p>
                                            <p>Unit Price: ${item.unit_price}</p>
                                            <p>Total Price: ${item.total_price}</p>
                                        </div>
                                    ))
                                )}
                            </div>
                        )}
                    </div>
                ))
            )}
        </div>
    );
}

export default OrderList;