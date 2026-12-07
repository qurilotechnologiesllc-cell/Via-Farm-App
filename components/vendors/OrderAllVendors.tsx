import { useRefreshSection } from "@/hooks/use-screen-refresh";
// screens/AllOrders.js
import { moderateScale, normalizeFont, scale } from "@/app/Responsive";
import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  StyleSheet,
  Text,
  View,
} from "react-native";
import OrderCard from "../vendors/OrderCard";
import OrderFilter from "../vendors/filter/OrderFilter";

const API_BASE = "https://api.viafarm.in";
const { width, height } = Dimensions.get("window");

export default function AllOrders() {
  const [orders, setOrders] = useState([]);
  const [filteredOrders, setFilteredOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState("");
  const [filters, setFilters] = useState({
    sortBy: "",
    priceRange: 5000,
    statusFilter: "",
    dateFilter: "",
  });

  const fetchOrders = async () => {
    try {
      setLoading(true);
      const token = await AsyncStorage.getItem("userToken");
      if (!token) {
        console.log("No token found!");
        setOrders([]);
        setFilteredOrders([]);
        setLoading(false);
        return;
      }

      const res = await axios.get(`${API_BASE}/api/vendor/orders`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 10000,
      });

      // Decide source array in a defensive way
      const sourceArray =
        (res?.data?.data && Array.isArray(res.data.data) && res.data.data) ||
        (res?.data?.orders &&
          Array.isArray(res.data.orders) &&
          res.data.orders) ||
        (Array.isArray(res?.data) && res.data) ||
        [];

      const formattedOrders = (sourceArray || []).map((o) => {
        const products = Array.isArray(o.products)
          ? o.products
          : Array.isArray(o.items)
            ? o.items
            : [];

        const itemNames = products.length
          ? products
              .map((p, idx) => {
                const prod = p.product || {};
                const name = prod.name || `Product-${idx + 1}`;
                const unit = prod.unit || "N/A";
                const qty = p.quantity ?? 0;
                return `${name} | ${qty} ${unit}`;
              })
              .join(", ")
          : "N/A";

        const uniqueUnits =
          Array.from(
            new Set(
              products.map((p) => p.product?.unit || p.unit).filter(Boolean),
            ),
          ).join(", ") || "N/A";

        const totalQty = products.reduce(
          (sum, p) => sum + (Number(p.quantity) || 0),
          0,
        );

        const orderTypeVal = (o.orderType || o.deliveryType || o.type || "").toString();

        // remove comments if orderType is pickup (case-insensitive)
        const rawComments = o.comments || o.comment || "";
        const commentsForUI =
          orderTypeVal.toLowerCase() === "pickup"
            ? ""
            : String(rawComments || "");

        return {
          // primary id used for API calls should be DB _id
          id: o._id || o.id || o.orderId || "N/A",
          orderId: o.orderId || o._id || o.id,
          buyer: (o.buyer && (o.buyer.name || o.buyer)) || o.buyerName || "N/A",
          contact:
            (o.buyer && o.buyer.mobileNumber) ||
            o.shippingAddress?.mobileNumber ||
            o.contact ||
            "N/A",
          item: itemNames,
          quantity: totalQty.toString(),
          units: uniqueUnits,
          price: o.totalPrice
            ? `₹${o.totalPrice}`
            : o.totalPrice === 0
              ? "₹0"
              : "₹0",
          orderType: orderTypeVal || "N/A",
          shippingAddress: o.shippingAddress ?? o.deliveryAddress,
          paymentMethod: o.paymentMethod || "N/A",
          comments: commentsForUI,
          totalPrice: Number(o.totalPrice ?? o.total ?? 0),
          deliveredAt: o.createdAt
            ? new Date(o.createdAt).toLocaleString()
            : "N/A",
          status: o.orderStatus || o.status || "In-process",
          productsRaw: products,
          originalDate: o.createdAt || o.updatedAt || null,
          __updating: false,
        };
      });

      setOrders(formattedOrders);
      setFilteredOrders(formattedOrders);
    } catch (error) {
      console.log("Error fetching orders:", error);
      Alert.alert(
        "Error",
        "Failed to fetch orders. Check console for details.",
      );
      setOrders([]);
      setFilteredOrders([]);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (orderId, newStatus) => {
    if (!orderId) {
      console.warn("Missing orderId for status update");
      return;
    }
    const previousOrder = orders.find((order) => order.id === orderId);
    if (!previousOrder || previousOrder.__updating) return;
    const optimistic = (list) =>
      list.map((o) =>
        o.id === orderId ? { ...o, status: newStatus, __updating: true } : o,
      );

    setOrders((prev) => optimistic(prev));
    setFilteredOrders((prev) => optimistic(prev));

    try {
      const token = await AsyncStorage.getItem("userToken");
      if (!token) throw new Error("User token missing");

      const url = `${API_BASE}/api/vendor/orders/${orderId}/update-status`;
      const payload = { status: newStatus };
      const resp = await axios.put(url, payload, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        timeout: 10000,
      });

      if (
        !(
          resp &&
          resp.status >= 200 &&
          resp.status < 300 &&
          resp.data &&
          resp.data.success !== false
        )
      ) {
        throw new Error(resp?.data?.message || "Unexpected server response");
      }

      const updated = resp.data?.data ?? resp.data ?? {};
      const serverStatus = updated.orderStatus ?? updated.status ?? newStatus;

      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? { ...o, status: serverStatus, __updating: false }
            : o,
        ),
      );
      setFilteredOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? { ...o, status: serverStatus, __updating: false }
            : o,
        ),
      );
    } catch (err) {
      console.error("Status update error:", err);

      // revert to previous state
      const restoreOrder = (list) =>
        list.map((order) => (order.id === orderId ? previousOrder : order));
      setOrders(restoreOrder);
      setFilteredOrders(restoreOrder);

      const rejection = err?.response?.data;
      if (rejection?.success === false && rejection.message) {
        Alert.alert("Update failed", rejection.message);
        return;
      }

      // error messaging
      if (err?.response) {
        const status = err.response.status;
        const msg =
          err.response.data?.message || JSON.stringify(err.response.data);
        console.warn("Axios response status:", status, "data:", msg);
        if (status === 401) {
          Alert.alert(
            "Authentication",
            "Session expired or unauthorized. Please login again.",
          );
        } else if (status === 403) {
          Alert.alert(
            "Forbidden",
            "You don't have permission to update this order.",
          );
        } else if (status === 404) {
          Alert.alert("Not Found", "Order endpoint not found. Check server.");
        } else {
          Alert.alert("Update failed", `Server returned ${status}: ${msg}`);
        }
      } else if (err.code === "ECONNABORTED") {
        Alert.alert("Timeout", "Request timed out. Try again.");
      } else {
        Alert.alert(
          "Update failed",
          err.message || "Could not update order status",
        );
      }
    }
  };

  useEffect(() => {
    applyFiltersAndSearch();
  }, [searchText, filters, orders]);

  const applyFiltersAndSearch = () => {
    let result = [...orders];

    if (searchText.trim()) {
      const searchTerm = searchText.toLowerCase().trim();
      result = result.filter(
        (order) =>
          (order.buyer || "").toLowerCase().includes(searchTerm) ||
          (order.contact || "").includes(searchTerm) ||
          (order.item || "").toLowerCase().includes(searchTerm),
      );
    }

    if (filters.statusFilter) {
      result = result.filter((order) =>
        (order.status || "")
          .toLowerCase()
          .includes(filters.statusFilter.toLowerCase()),
      );
    }

    if (typeof filters.priceRange === "number" && filters.priceRange < 5000) {
      result = result.filter(
        (order) => Number(order.totalPrice || 0) <= filters.priceRange,
      );
    }

    if (filters.dateFilter) {
      const now = new Date();
      let startDate = new Date();

      switch (filters.dateFilter) {
        case "Today":
          startDate.setHours(0, 0, 0, 0);
          break;
        case "Last 7 days":
          startDate.setDate(now.getDate() - 7);
          break;
        case "Last 30 days":
          startDate.setDate(now.getDate() - 30);
          break;
        case "Last 3 months":
          startDate.setMonth(now.getMonth() - 3);
          break;
        case "Last 6 months":
          startDate.setMonth(now.getMonth() - 6);
          break;
        default:
          startDate = null;
      }

      if (startDate) {
        result = result.filter((order) => {
          const orderDate = new Date(order.originalDate);
          if (!orderDate || Number.isNaN(orderDate.getTime())) return false;
          return orderDate >= startDate;
        });
      }
    }

    if (filters.sortBy) {
      switch (filters.sortBy) {
        case "Price - high to low":
          result.sort((a, b) => b.totalPrice - a.totalPrice);
          break;
        case "Price - low to high":
          result.sort((a, b) => a.totalPrice - b.totalPrice);
          break;
        case "Newest Arrivals":
        case "Freshness":
          result.sort(
            (a, b) => new Date(b.originalDate) - new Date(a.originalDate),
          );
          break;
        default:
          break;
      }
    }

    setFilteredOrders(result);
  };

  const handleSearchChange = (text) => setSearchText(text);
  const handleFilterApply = (newFilters) =>
    setFilters((prev) => ({ ...prev, ...newFilters }));

  useRefreshSection(fetchOrders);

  useEffect(() => {
    fetchOrders();
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerContainer}>
        <OrderFilter
          onSearchChange={handleSearchChange}
          onFilterApply={handleFilterApply}
          searchText={searchText}
        />
      </View>

      {filteredOrders.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.noOrdersText}>
            {searchText || Object.values(filters).some((f) => Boolean(f))
              ? "No orders found"
              : "No orders match your search/filters."}
          </Text>
        </View>
      ) : (
        <View style={[styles.scrollView, styles.ordersContainer]}>
          {filteredOrders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              onStatusChange={handleStatusChange}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    marginBottom: moderateScale(20),
    paddingBottom: moderateScale(8),
  },

  headerContainer: {
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
    zIndex: 10,
    elevation: 5,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: moderateScale(2) },
    shadowOpacity: 0.1,
    shadowRadius: 0,
    paddingHorizontal: scale(12),
    paddingVertical: moderateScale(8),
  },

  scrollView: {
    flex: 1,
  },

  ordersContainer: {
    paddingHorizontal: scale(12),
    paddingBottom: moderateScale(20),
    paddingTop: moderateScale(8),
  },

  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#fff",
    paddingHorizontal: scale(12),
  },

  noOrdersText: {
    fontSize: normalizeFont(14),
    color: "#666",
    textAlign: "center",
    lineHeight: normalizeFont(20),
    paddingHorizontal: scale(8),
  },

  listItemFullWidth: {
    width: Math.min(width - scale(24), scale(1100)),
    alignSelf: "center",
  },
});
