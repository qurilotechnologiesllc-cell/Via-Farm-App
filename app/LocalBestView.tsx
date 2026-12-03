// ViewAllLocalBest.tsx
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import { useRouter } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import LocalVendorr from "../components/common/LocalVendor";
import { moderateScale, normalizeFont, scale } from "./Responsive";

const API_BASE = "https://api.viafarm.in";

// ==================== ProductCard (with qty edit modal) ====================
const ProductCard = React.memo(
  ({
    item,
    isFavorite,
    onToggleFavorite,
    cartQuantity,
    onAddToCart,
    onUpdateQuantity,
    onPress,
    cardWidth,
  }) => {
    const inCart = (cartQuantity || 0) > 0;

    const imageUri =
      item?.image ||
      (Array.isArray(item?.images) &&
        item.images.length > 0 &&
        item.images[0]) ||
      "https://via.placeholder.com/300x300.png?text=No+Image";

    const distance =
      item?.distanceFromVendor ??
      item?.distance ??
      item?.vendor?.distanceFromVendor ??
      null;

    const status =
      item?.status ?? (item?.stock === 0 ? "Out of Stock" : "In Stock");

    const rating =
      typeof item?.rating === "number"
        ? item.rating
        : item?.rating
          ? Number(item.rating)
          : 0;

    // modal state for editing exact quantity
    const [qtyModalVisible, setQtyModalVisible] = useState(false);
    const [editQuantity, setEditQuantity] = useState(String(cartQuantity || 0));

    useEffect(() => {
      setEditQuantity(String(cartQuantity || 0));
    }, [cartQuantity]);

    const openQtyModal = (e) => {
      e?.stopPropagation?.();
      setEditQuantity(String(cartQuantity || 0));
      setQtyModalVisible(true);
    };
    const closeQtyModal = () => setQtyModalVisible(false);

    const applyQuantityChange = () => {
      const parsed = parseFloat(String(editQuantity).replace(/[^0-9.]/g, ""));

      const newQty = Number.isNaN(parsed)
        ? 0
        : Math.max(0, Math.round(parsed * 10) / 10);

      const currentQty = Number(cartQuantity || 0);
      const delta = Math.round((newQty - currentQty) * 10) / 10;

      if (delta === 0) {
        closeQtyModal();
        return;
      }

      try {
        onUpdateQuantity && onUpdateQuantity(item, delta);
      } catch (err) {
        console.error("applyQuantityChange error:", err);
      } finally {
        closeQtyModal();
      }
    };

    const incrementEdit = () => {
      const v = Number(editQuantity);
      const safe = isNaN(v) ? 0 : v;
      const newVal = Math.round((safe + 1) * 10) / 10;
      setEditQuantity(String(newVal));
    };
    const decrementEdit = () => {
      const v = Number(editQuantity);
      const safe = isNaN(v) ? 0 : v;
      const newVal = Math.max(0, Math.round((safe - 1) * 10) / 10);
      setEditQuantity(String(newVal));
    };

    return (
      <View style={[cardStyles.container, { width: cardWidth }]}>
        <TouchableOpacity
          style={cardStyles.card}
          activeOpacity={0.85}
          onPress={() => onPress && onPress(item)}
        >
          <View
            style={[
              cardStyles.imageContainer,
              { height: cardStyles.imageHeight },
            ]}
          >
            <Image
              source={{ uri: imageUri }}
              style={cardStyles.productImage}
              resizeMode="stretch"
            />

            <TouchableOpacity
              style={cardStyles.favoriteButton}
              activeOpacity={0.7}
              onPress={(e) => {
                e.stopPropagation?.();
                onToggleFavorite && onToggleFavorite(item);
              }}
            >
              {isFavorite ? (
                <Ionicons
                  name={isFavorite ? "heart" : "heart-outline"}
                  size={scale(24)}
                  color={isFavorite ? "#ff4444" : "#fff"}
                />
              ) : (
                <Image
                  source={require("../assets/via-farm-img/icons/mainHeartIcon.png")}
                  style={{ width: scale(22), height: scale(25) }}
                />
              )}
            </TouchableOpacity>

            <View style={cardStyles.ratingContainer}>
              <Ionicons name="star" size={scale(12)} color="#FFD700" />
              <Text allowFontScaling={false} style={cardStyles.ratingText}>
                {rating ? Number(rating).toFixed(1) : "0.0"}
              </Text>
            </View>
          </View>

          <View style={cardStyles.cardContent}>
            <Text
              allowFontScaling={false}
              style={cardStyles.productTitle}
              numberOfLines={1}
            >
              {item?.name ?? "Unnamed product"}
            </Text>

            <View>
              <Text
                allowFontScaling={false}
                numberOfLines={1}
                style={{ color: "#444", fontSize: normalizeFont(12) }}
              >
                By {item?.vendor?.name ?? item?.vendorName ?? "Local Vendor"}
              </Text>
            </View>

            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: moderateScale(1),
              }}
            >
              <Image
                style={{
                  width: moderateScale(20),
                  height: moderateScale(28),
                  resizeMode: "stretch",
                }}
                source={require("../assets/via-farm-img/icons/mainLocationIcon.png")}
              />
              <Text
                allowFontScaling={false}
                style={{ fontSize: normalizeFont(12), color: "#444" }}
              >
                {distance ?? "0.0 km"}
              </Text>
            </View>

            <View style={cardStyles.priceContainer}>
              <Text allowFontScaling={false} style={cardStyles.productPrice}>
                ₹{item?.price ?? "0"}
              </Text>
              <Text allowFontScaling={false} style={cardStyles.productUnit}>
                /{item?.unit ?? "unit"}
              </Text>
              {item?.weightPerPiece ? (
                <Text allowFontScaling={false} style={cardStyles.productUnit}>
                  /{item.weightPerPiece}
                </Text>
              ) : null}
            </View>

            <View style={cardStyles.buttonContainer}>
              {!inCart ? (
                <TouchableOpacity
                  style={[
                    cardStyles.addToCartButton,
                    status !== "In Stock" && cardStyles.disabledButton,
                  ]}
                  activeOpacity={0.8}
                  disabled={status !== "In Stock"}
                  onPress={(e) => {
                    e.stopPropagation?.();
                    onAddToCart && onAddToCart(item);
                  }}
                >
                  <Text
                    allowFontScaling={false}
                    style={cardStyles.addToCartText}
                  >
                    {status === "In Stock" ? "Add to Cart" : status}
                  </Text>
                </TouchableOpacity>
              ) : (
                <>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={openQtyModal}
                    onLongPress={(e) => {
                      e.stopPropagation?.();
                      openQtyModal(e);
                    }}
                  >
                    <View style={cardStyles.quantityContainer}>
                      <TouchableOpacity
                        style={cardStyles.quantityButton}
                        onPress={(e) => {
                          e.stopPropagation?.();
                          onUpdateQuantity && onUpdateQuantity(item, -1);
                        }}
                      >
                        <Ionicons
                          name="remove"
                          size={scale(20)}
                          color="rgba(76, 175, 80, 1)"
                        />
                      </TouchableOpacity>
                      <View style={cardStyles.quantityValueContainer}>
                        <Text
                          allowFontScaling={false}
                          style={cardStyles.quantityText}
                        >
                          {cartQuantity}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={cardStyles.quantityButton}
                        onPress={(e) => {
                          e.stopPropagation?.();
                          onUpdateQuantity && onUpdateQuantity(item, 1);
                        }}
                      >
                        <Ionicons
                          name="add"
                          size={scale(20)}
                          color="rgba(76, 175, 80, 1)"
                        />
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>

                  {/* Quantity edit modal */}
                  <Modal
                    visible={qtyModalVisible}
                    animationType="fade"
                    transparent
                    onRequestClose={closeQtyModal}
                  >
                    <TouchableOpacity
                      style={modalStyles.backdrop}
                      activeOpacity={1}
                      onPress={closeQtyModal}
                    >
                      <View
                        style={[
                          modalStyles.modalWrap,
                          {
                            maxWidth: Math.min(
                              420,
                              Dimensions.get("window").width -
                                moderateScale(40),
                            ),
                          },
                        ]}
                      >
                        <Text
                          allowFontScaling={false}
                          style={modalStyles.modalTitle}
                        >
                          Add Quantity
                        </Text>

                        <View style={modalStyles.editRow}>
                          <TouchableOpacity
                            style={modalStyles.pickerBtn}
                            onPress={decrementEdit}
                          >
                            <Ionicons
                              name="remove"
                              size={scale(18)}
                              color="#111"
                            />
                          </TouchableOpacity>

                          <TextInput
                            style={modalStyles.qtyInput}
                            keyboardType="decimal-pad"
                            value={String(editQuantity)}
                            onChangeText={(t) => {
                              let cleaned = t.replace(/[^0-9.]/g, "");
                              const parts = cleaned.split(".");
                              if (parts.length > 2) {
                                cleaned = parts[0] + "." + parts[1];
                              }
                              if (parts[1]?.length > 1) {
                                cleaned = parts[0] + "." + parts[1].slice(0, 1);
                              }

                              setEditQuantity(cleaned);
                            }}
                            maxLength={5}
                            placeholder="0.0"
                            placeholderTextColor="#999"
                            allowFontScaling={false}
                          />

                          <TouchableOpacity
                            style={modalStyles.pickerBtn}
                            onPress={incrementEdit}
                          >
                            <Ionicons
                              name="add"
                              size={scale(18)}
                              color="#111"
                            />
                          </TouchableOpacity>
                        </View>

                        <View style={modalStyles.modalActions}>
                          <TouchableOpacity
                            style={modalStyles.cancelBtn}
                            onPress={closeQtyModal}
                          >
                            <Text
                              allowFontScaling={false}
                              style={modalStyles.cancelText}
                            >
                              Cancel
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={modalStyles.okBtn}
                            onPress={applyQuantityChange}
                          >
                            <Text
                              allowFontScaling={false}
                              style={modalStyles.okText}
                            >
                              OK
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </TouchableOpacity>
                  </Modal>
                </>
              )}
            </View>
          </View>
        </TouchableOpacity>
      </View>
    );
  },
);

// ==================== ViewAllLocalBest ====================
const ViewAllLocalBest = () => {
  const router = useRouter();
  const [localBestProducts, setLocalBestProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [favorites, setFavorites] = useState(new Set());
  const [cartItems, setCartItems] = useState({});

  // Search & Filter
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState({
    sortBy: "relevance",
    priceMin: 0,
    priceMax: Number.MAX_SAFE_INTEGER,
    ratingMin: 0,
  });
  const [tempFilters, setTempFilters] = useState({ ...filters });
  const [showFilterPopup, setShowFilterPopup] = useState(false);
  const slideAnim = useRef(
    new Animated.Value(Dimensions.get("window").width),
  ).current;
  const [expanded, setExpanded] = useState({
    sort: false,
    price: false,
    rating: false,
  });

  const window = useWindowDimensions();
  const horizontalPadding = moderateScale(10) * 2;
  const gap = moderateScale(10);
  const cardWidth = Math.max(
    120,
    Math.floor((window.width - horizontalPadding - gap) / 2),
  );

  // Fetch Local Best Products
  const fetchLocalBest = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const token = await AsyncStorage.getItem("userToken");
      if (!token) {
        setError("Please login first");
        setLoading(false);
        return;
      }

      const response = await axios.get(
        `${API_BASE}/api/buyer/local-best?lat=28.6139&lng=77.2090`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          timeout: 10000,
        },
      );

      if (response.data && response.data.success) {
        const dataArray = response.data.data || [];
        setLocalBestProducts(Array.isArray(dataArray) ? dataArray : []);
      } else {
        setLocalBestProducts([]);
        setError("No local best products found");
      }
    } catch (err) {
      console.error("Error fetching local best:", err);
      if (err.response?.status === 401) {
        setError("Please login to view products");
      } else if (err.code === "ECONNABORTED") {
        setError("Request timeout. Please try again.");
      } else if (!err.response) {
        setError("Network error. Please check your connection.");
      } else {
        setError("Failed to load products. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch Wishlist
  const fetchWishlist = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem("userToken");
      if (!token) return;

      const response = await axios.get(`${API_BASE}/api/buyer/wishlist`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data?.success) {
        const wishlistItems = response.data.data?.items || [];
        const favoriteIds = new Set(
          wishlistItems.map((item) => item.productId || item._id || item.id),
        );
        setFavorites(favoriteIds);
      }
    } catch (error) {
      console.error("Error fetching wishlist:", error);
    }
  }, []);

  // Fetch Cart
  const fetchCart = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem("userToken");
      if (!token) return;

      const response = await axios.get(`${API_BASE}/api/buyer/cart`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data?.success) {
        const items = response.data.data?.items || [];
        const cartMap = {};
        items.forEach((item) => {
          const productId = item.productId || item._id || item.id;
          cartMap[productId] = {
            quantity: item.quantity || item.qty || 1,
            cartItemId: item._id || item.id || item.cartItemId,
          };
        });
        setCartItems(cartMap);
      }
    } catch (error) {
      console.error("Error fetching cart:", error);
    }
  }, []);

  useEffect(() => {
    fetchLocalBest();
    fetchWishlist();
    fetchCart();
  }, [fetchLocalBest, fetchWishlist, fetchCart]);

  // Add to Wishlist (optimistic & silent)
  const addToWishlist = useCallback(async (product) => {
    const productId = product._id || product.id;
    const token = await AsyncStorage.getItem("userToken");
    if (!token) {
      Alert.alert("Login Required", "Please login to add items to wishlist");
      return;
    }

    setFavorites((prev) => {
      if (prev.has(productId)) return prev;
      const next = new Set(prev);
      next.add(productId);
      return next;
    });

    try {
      const wishlistData = {
        productId,
        name: product.name,
        image: product.images?.[0] || product.image || "",
        price: product.price,
        category: product.category || "Local Best",
        variety: product.variety || "Standard",
        unit: product.unit || "kg",
      };
      await axios.post(`${API_BASE}/api/buyer/wishlist/add`, wishlistData, {
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch (error) {
      console.error("Error adding to wishlist:", error);
      // rollback if failed
      setFavorites((prev) => {
        const next = new Set(prev);
        next.delete(productId);
        return next;
      });
      if (!error.response)
        Alert.alert("Network Error", "Failed to add to wishlist");
    }
  }, []);

  // Remove from Wishlist (optimistic & silent)
  const removeFromWishlist = useCallback(async (product) => {
    const productId = product._id || product.id;
    const token = await AsyncStorage.getItem("userToken");
    if (!token) {
      return;
    }

    setFavorites((prev) => {
      if (!prev.has(productId)) return prev;
      const next = new Set(prev);
      next.delete(productId);
      return next;
    });

    try {
      await axios.delete(`${API_BASE}/api/buyer/wishlist/${productId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch (error) {
      console.error("Error removing from wishlist:", error);
      setFavorites((prev) => new Set(prev).add(productId));
      if (!error.response)
        Alert.alert("Network Error", "Failed to remove from wishlist");
    }
  }, []);

  // Toggle Favorite
  const handleToggleFavorite = useCallback(
    (product) => {
      const productId = product._id || product.id;
      if (favorites.has(productId)) {
        removeFromWishlist(product);
      } else {
        addToWishlist(product);
      }
    },
    [favorites, addToWishlist, removeFromWishlist],
  );

  // Add to Cart (optimistic & silent)
  const handleAddToCart = useCallback(
    async (product) => {
      const productId = product._id || product.id;
      const token = await AsyncStorage.getItem("userToken");
      if (!token) {
        Alert.alert("Login Required", "Please login to add items to cart");
        return;
      }

      setCartItems((prev) => {
        if (prev[productId]) return prev;
        return {
          ...prev,
          [productId]: {
            quantity: 1,
            cartItemId: prev[productId]?.cartItemId || productId,
          },
        };
      });

      try {
        const cartData = {
          productId,
          name: product.name,
          image: product.images?.[0] || product.image || "",
          price: product.price,
          quantity: 1,
          category: product.category || "Local Best",
          variety: product.variety || "Standard",
          unit: product.unit || "kg",
        };

        const response = await axios.post(
          `${API_BASE}/api/buyer/cart/add`,
          cartData,
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );

        if (response.data?.success) {
          const serverId = response.data.data?._id || productId;
          setCartItems((prev) => ({
            ...prev,
            [productId]: {
              quantity: prev[productId]?.quantity || 1,
              cartItemId: serverId,
            },
          }));
        } else {
          setCartItems((prev) => {
            const next = { ...prev };
            delete next[productId];
            return next;
          });
        }
      } catch (error) {
        console.error("Error adding to cart:", error);
        setCartItems((prev) => {
          const next = { ...prev };
          delete next[productId];
          return next;
        });
        if (error.response?.status === 400) {
          await fetchCart();
        } else if (!error.response) {
          Alert.alert("Network Error", "Failed to add to cart");
        }
      }
    },
    [fetchCart],
  );
  0;
  // Update Quantity (optimistic)
  const handleUpdateQuantity = useCallback(
    async (product, change) => {
      const productId = product._id || product.id;
      const token = await AsyncStorage.getItem("userToken");
      if (!token) {
        Alert.alert("Login Required", "Please login to update cart");
        return;
      }

      const currentItem = cartItems[productId];
      if (!currentItem) return;

      const newQuantity = (currentItem.quantity || 0) + change;

      if (newQuantity < 1) {
        setCartItems((prev) => {
          const next = { ...prev };
          delete next[productId];
          return next;
        });

        try {
          const res = await axios.delete(
            `${API_BASE}/api/buyer/cart/${currentItem.cartItemId}`,
            {
              headers: { Authorization: `Bearer ${token}` },
            },
          );
          if (!res.data?.success) {
            await fetchCart();
          }
        } catch (err) {
          console.error("Error removing from cart:", err);
          await fetchCart();
          if (!err.response)
            Alert.alert("Network Error", "Failed to update cart");
        }
      } else {
        setCartItems((prev) => ({
          ...prev,
          [productId]: { ...currentItem, quantity: newQuantity },
        }));

        try {
          const res = await axios.put(
            `${API_BASE}/api/buyer/cart/${currentItem.cartItemId}/quantity`,
            { quantity: newQuantity },
            {
              headers: { Authorization: `Bearer ${token}` },
            },
          );

          if (!res.data?.success) {
            await fetchCart();
          }
        } catch (err) {
          console.error("Error updating quantity:", err);
          await fetchCart();
          if (!err.response)
            Alert.alert("Network Error", "Failed to update cart");
        }
      }
    },
    [cartItems, fetchCart],
  );

  // Open Product Details
  const openProductDetails = useCallback(
    (product) => {
      try {
        const productId = product?._id || product?.id;
        if (!productId) {
          Alert.alert("Error", "Product id missing");
          return;
        }
        router.push({
          pathname: "/ViewProduct",
          params: { productId, product },
        });
      } catch (err) {
        console.error("openProductDetails error:", err);
        Alert.alert(
          "Navigation Error",
          "Could not open product details. See console.",
        );
      }
    },
    [router],
  );

  // parse price helper
  const parsePrice = (p) => {
    if (p == null) return 0;
    const asString = String(p);
    const cleaned = asString.replace(/[^0-9.]/g, "");
    const v = parseFloat(cleaned);
    return Number.isNaN(v) ? 0 : v;
  };

  // Combined filtered products (query + applied filters)
  const filteredProducts = useMemo(() => {
    let res = Array.isArray(localBestProducts) ? [...localBestProducts] : [];

    const q = (query || "").trim().toLowerCase();
    if (q) {
      res = res.filter((p) =>
        (p?.name ?? "").toString().toLowerCase().includes(q),
      );
    }

    res = res.filter((p) => {
      const price = parsePrice(p?.price);
      return (
        price >= (filters.priceMin || 0) &&
        price <= (filters.priceMax || Number.MAX_SAFE_INTEGER)
      );
    });

    res = res.filter((p) => {
      const rating =
        typeof p?.rating === "number"
          ? p.rating
          : p?.rating
            ? Number(p.rating)
            : 0;
      return rating >= (filters.ratingMin || 0);
    });

    if (filters.sortBy === "Price - high to low") {
      res.sort((a, b) => parsePrice(b?.price) - parsePrice(a?.price));
    } else if (filters.sortBy === "Price - low to high") {
      res.sort((a, b) => parsePrice(a?.price) - parsePrice(b?.price));
    } else if (filters.sortBy === "Newest Arrivals") {
      res.sort((a, b) => {
        const at = Date.parse(a?.createdAt || a?.postedAt || "") || 0;
        const bt = Date.parse(b?.createdAt || b?.postedAt || "") || 0;
        return bt - at;
      });
    }

    return res;
  }, [localBestProducts, query, filters]);

  // ListHeader (memoized)
  const ListHeader = useMemo(() => {
    return (
      <View>
        <View style={styles.header}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: moderateScale(8),
            }}
          >
            <TouchableOpacity
              onPress={() => router.back()}
              style={styles.backButtonContainer}
            >
              <Ionicons name="arrow-back" size={24} color="#333" />
            </TouchableOpacity>

            <View style={[styles.searchWrapper, { flex: 1 }]}>
              <Ionicons
                name="search"
                size={scale(20)}
                color="#888"
                style={{ marginRight: moderateScale(8) }}
              />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={`Search Local Best...`}
                placeholderTextColor="#999"
                style={styles.searchInput}
                returnKeyType="search"
                autoCorrect={false}
                allowFontScaling={false}
              />
              {query.length > 0 && (
                <TouchableOpacity
                  onPress={() => setQuery("")}
                  style={styles.clearButton}
                >
                  <Ionicons name="close-circle" size={scale(18)} color="#888" />
                </TouchableOpacity>
              )}

              <TouchableOpacity
                onPress={() => {
                  setTempFilters({ ...filters });
                  setShowFilterPopup(true);
                  slideAnim.setValue(Dimensions.get("window").width);
                  Animated.timing(slideAnim, {
                    toValue: 0,
                    duration: 250,
                    useNativeDriver: true,
                  }).start();
                }}
                style={{
                  marginLeft: moderateScale(5),
                  paddingVertical: moderateScale(3),
                }}
              >
                <Image
                  style={{ width: scale(22), height: scale(22) }}
                  source={require("../assets/via-farm-img/icons/filterIcon.png")}
                />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View>
          <LocalVendorr />
        </View>

        <View style={{ paddingHorizontal: moderateScale(10) }}>
          <Text
            allowFontScaling={false}
            style={{
              fontSize: normalizeFont(13),
              color: "#333",
              fontWeight: "500",
              marginLeft: moderateScale(-6),
              paddingBottom: moderateScale(5),
            }}
          >
            Local Best Products
          </Text>
        </View>
      </View>
    );
  }, [router, query, filters, slideAnim, tempFilters]);

  const handleRetry = useCallback(() => {
    setError(null);
    fetchLocalBest();
    fetchWishlist();
    fetchCart();
  }, [fetchLocalBest, fetchWishlist, fetchCart]);

  // Filter popup control
  const openFilterPopup = () => {
    setTempFilters({ ...filters });
    setShowFilterPopup(true);
    slideAnim.setValue(Dimensions.get("window").width);
    Animated.timing(slideAnim, {
      toValue: 0,
      duration: 250,
      useNativeDriver: true,
    }).start();
  };
  const closeFilterPopup = () => {
    Animated.timing(slideAnim, {
      toValue: Dimensions.get("window").width,
      duration: 200,
      useNativeDriver: true,
    }).start(() => setShowFilterPopup(false));
  };

  const applyFilters = () => {
    const pf = {
      ...tempFilters,
      priceMin: Number.isFinite(Number(tempFilters.priceMin))
        ? Number(tempFilters.priceMin)
        : 0,
      priceMax: Number.isFinite(Number(tempFilters.priceMax))
        ? Number(tempFilters.priceMax)
        : Number.MAX_SAFE_INTEGER,
      ratingMin: Number.isFinite(Number(tempFilters.ratingMin))
        ? Number(tempFilters.ratingMin)
        : 0,
    };
    setFilters(pf);
    closeFilterPopup();
  };

  const clearTempFilters = () => {
    setTempFilters({
      sortBy: "relevance",
      priceMin: 0,
      priceMax: Number.MAX_SAFE_INTEGER,
      ratingMin: 0,
    });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#FFA500" />
          <Text allowFontScaling={false} style={styles.loadingText}>
            Fetching...
          </Text>
        </View>
      ) : error ? (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={handleRetry}>
            <Text allowFontScaling={false} style={styles.buttonText}>
              Try Again
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredProducts}
          keyExtractor={(item, index) =>
            item._id || item.id || String(item?.name) || String(index)
          }
          numColumns={2}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: moderateScale(10),
            paddingBottom: moderateScale(20),
          }}
          renderItem={({ item }) => {
            const productId = item._id || item.id;
            const isFavorite = favorites.has(productId);
            const cartQuantity = cartItems[productId]?.quantity || 0;

            return (
              <ProductCard
                item={item}
                isFavorite={isFavorite}
                onToggleFavorite={handleToggleFavorite}
                cartQuantity={cartQuantity}
                onAddToCart={handleAddToCart}
                onUpdateQuantity={handleUpdateQuantity}
                onPress={openProductDetails}
                cardWidth={cardWidth}
              />
            );
          }}
          columnWrapperStyle={{
            justifyContent: "space-between",
            gap: moderateScale(10),
          }}
          ListHeaderComponent={ListHeader}
          removeClippedSubviews={true}
          initialNumToRender={8}
          ListEmptyComponent={() =>
            !loading && (
              <View
                style={{ padding: moderateScale(20), alignItems: "center" }}
              >
                <Text allowFontScaling={false} style={{ color: "#444" }}>
                  No items found
                </Text>
              </View>
            )
          }
        />
      )}

      {/* Filter Modal */}
      <Modal
        visible={showFilterPopup}
        transparent
        animationType="none"
        onRequestClose={closeFilterPopup}
      >
        <View style={filterStyles.modalOverlay}>
          <TouchableOpacity
            style={filterStyles.overlayTouchable}
            activeOpacity={1}
            onPress={closeFilterPopup}
          />
          <Animated.View
            style={[
              filterStyles.filterPopup,
              { transform: [{ translateX: slideAnim }] },
            ]}
          >
            <View style={filterStyles.filterHeader}>
              <View style={filterStyles.filterTitleContainer}>
                <Ionicons
                  name="options"
                  size={normalizeFont(18)}
                  color="#333"
                />
                <Text allowFontScaling={false} style={filterStyles.filterTitle}>
                  Filters
                </Text>
              </View>
              <TouchableOpacity onPress={closeFilterPopup}>
                <Ionicons name="close" size={normalizeFont(20)} color="#333" />
              </TouchableOpacity>
            </View>

            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : undefined}
              style={{ flex: 1 }}
            >
              <ScrollView
                contentContainerStyle={{ paddingBottom: moderateScale(20) }}
              >
                {/* Sort */}
                <TouchableOpacity
                  style={filterStyles.filterOption}
                  onPress={() => setExpanded((s) => ({ ...s, sort: !s.sort }))}
                >
                  <Text
                    allowFontScaling={false}
                    style={filterStyles.filterOptionText}
                  >
                    Sort by
                  </Text>
                  <Ionicons
                    name={expanded.sort ? "chevron-up" : "chevron-down"}
                    size={normalizeFont(14)}
                    color="#666"
                  />
                </TouchableOpacity>
                {expanded.sort && (
                  <View style={filterStyles.filterDetails}>
                    {[
                      "relevance",
                      "Price - low to high",
                      "Price - high to low",
                      "Newest Arrivals",
                    ].map((opt) => (
                      <TouchableOpacity
                        key={opt}
                        style={filterStyles.filterOption2}
                        onPress={() =>
                          setTempFilters((tf) => ({ ...tf, sortBy: opt }))
                        }
                      >
                        <Text
                          allowFontScaling={false}
                          style={[
                            filterStyles.filterOptionText2,
                            tempFilters.sortBy === opt &&
                              filterStyles.filterOptionText2Active,
                          ]}
                        >
                          {opt}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* Price */}
                <TouchableOpacity
                  style={filterStyles.filterOption}
                  onPress={() =>
                    setExpanded((s) => ({ ...s, price: !s.price }))
                  }
                >
                  <Text
                    allowFontScaling={false}
                    style={filterStyles.filterOptionText}
                  >
                    Price Range
                  </Text>
                  <Ionicons
                    name={expanded.price ? "chevron-up" : "chevron-down"}
                    size={normalizeFont(14)}
                    color="#666"
                  />
                </TouchableOpacity>
                {expanded.price && (
                  <View style={filterStyles.filterDetails}>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: moderateScale(8),
                      }}
                    >
                      <TextInput
                        allowFontScaling={false}
                        style={[filterStyles.simpleInput, { flex: 1 }]}
                        placeholder="Min"
                        keyboardType="numeric"
                        value={
                          tempFilters.priceMin !== Number.MAX_SAFE_INTEGER
                            ? String(tempFilters.priceMin)
                            : "0"
                        }
                        onChangeText={(t) =>
                          setTempFilters((tf) => ({
                            ...tf,
                            priceMin: t.replace(/[^0-9]/g, "")
                              ? Number(t.replace(/[^0-9]/g, ""))
                              : 0,
                          }))
                        }
                      />
                      <TextInput
                        allowFontScaling={false}
                        style={[filterStyles.simpleInput, { flex: 1 }]}
                        placeholder="Max"
                        keyboardType="numeric"
                        value={
                          tempFilters.priceMax === Number.MAX_SAFE_INTEGER
                            ? ""
                            : String(tempFilters.priceMax)
                        }
                        onChangeText={(t) =>
                          setTempFilters((tf) => ({
                            ...tf,
                            priceMax: t.replace(/[^0-9]/g, "")
                              ? Number(t.replace(/[^0-9]/g, ""))
                              : Number.MAX_SAFE_INTEGER,
                          }))
                        }
                      />
                    </View>
                    <Text
                      allowFontScaling={false}
                      style={{
                        marginTop: moderateScale(8),
                        color: "#666",
                        fontSize: normalizeFont(13),
                      }}
                    >
                      Leave Max empty for any
                    </Text>
                  </View>
                )}

                {/* Rating */}
                <TouchableOpacity
                  style={filterStyles.filterOption}
                  onPress={() =>
                    setExpanded((s) => ({ ...s, rating: !s.rating }))
                  }
                >
                  <Text
                    allowFontScaling={false}
                    style={filterStyles.filterOptionText}
                  >
                    Rating
                  </Text>
                  <Ionicons
                    name={expanded.rating ? "chevron-up" : "chevron-down"}
                    size={normalizeFont(14)}
                    color="#666"
                  />
                </TouchableOpacity>
                {expanded.rating && (
                  <View style={filterStyles.filterDetails}>
                    {[0, 2, 3, 4].map((r) => (
                      <TouchableOpacity
                        key={r}
                        style={filterStyles.checkboxRow}
                        onPress={() =>
                          setTempFilters((tf) => ({
                            ...tf,
                            ratingMin: tf.ratingMin === r ? 0 : r,
                          }))
                        }
                      >
                        <View
                          style={[
                            filterStyles.checkbox,
                            tempFilters.ratingMin === r &&
                              filterStyles.checkboxChecked,
                          ]}
                        >
                          {tempFilters.ratingMin === r && (
                            <Ionicons name="checkmark" size={12} color="#fff" />
                          )}
                        </View>
                        <Text
                          allowFontScaling={false}
                          style={filterStyles.checkboxLabel}
                        >
                          {r === 0 ? "Any" : `${r} and above`}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </ScrollView>

              <View style={filterStyles.filterFooter}>
                <TouchableOpacity
                  style={[
                    filterStyles.applyButton,
                    {
                      backgroundColor: "#fff",
                      borderWidth: 1,
                      borderColor: "#ccc",
                      marginBottom: moderateScale(8),
                    },
                  ]}
                  onPress={() => {
                    clearTempFilters();
                  }}
                >
                  <Text
                    allowFontScaling={false}
                    style={[filterStyles.applyButtonText, { color: "#333" }]}
                  >
                    Clear
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={filterStyles.applyButton}
                  onPress={applyFilters}
                >
                  <Text
                    allowFontScaling={false}
                    style={filterStyles.applyButtonText}
                  >
                    Apply Filters
                  </Text>
                </TouchableOpacity>
              </View>
            </KeyboardAvoidingView>
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default ViewAllLocalBest;

/* ==================== Styles ==================== */
const styles = StyleSheet.create({
  header: {
    paddingHorizontal: moderateScale(5),
    paddingVertical: moderateScale(6),
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  searchWrapper: {
    flex: 1,
    marginHorizontal: moderateScale(8),
    flexDirection: "row",
    backgroundColor: "rgba(252, 252, 252, 1)",
    paddingVertical: moderateScale(5),
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.1)",
    paddingHorizontal: moderateScale(10),
    alignItems: "center",
    borderRadius: 5,
  },
  searchInput: {
    flex: 1,
    fontSize: normalizeFont(14),
    color: "#222",
    paddingVertical: moderateScale(5),
  },
  clearButton: {
    marginLeft: moderateScale(6),
    padding: moderateScale(4),
  },
  backButtonContainer: {
    padding: 1,
  },
  riceContainer: {
    flex: 1,
    gap: scale(5),
  },
  backIcon: {
    width: scale(24),
    height: scale(24),
  },
  headerTitle: {
    fontSize: normalizeFont(13),
    fontWeight: "600",
    color: "#333",
  },
  loadingContainer: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    alignContent: "center",
  },
  loadingText: {
    marginTop: moderateScale(10),
    color: "#777",
    fontSize: normalizeFont(11),
  },
  errorContainer: {
    alignItems: "center",
    backgroundColor: "#ffebee",
    borderRadius: 8,
    marginHorizontal: moderateScale(20),
    marginTop: moderateScale(20),
    padding: moderateScale(12),
  },
  errorText: {
    color: "#d32f2f",
    textAlign: "center",
    marginBottom: moderateScale(8),
    fontSize: normalizeFont(12),
  },
  retryButton: {
    backgroundColor: "#1976d2",
    paddingVertical: moderateScale(10),
    paddingHorizontal: moderateScale(20),
    borderRadius: 5,
  },
  buttonText: {
    color: "white",
    fontWeight: "600",
  },
});

const cardStyles = StyleSheet.create({
  container: {
    marginTop: moderateScale(7),
    marginBottom: moderateScale(8),
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: moderateScale(13),
    overflow: "hidden",
    shadowColor: "grey",
    shadowOpacity: 0.12,
    shadowRadius: moderateScale(4),
    borderWidth: moderateScale(1),
    borderColor: "grey",
    elevation: 6,
    shadowOffset: { width: 0, height: moderateScale(3) },
  },

  // image area
  imageContainer: {
    width: "100%",
    height: scale(140),
    backgroundColor: "#000",
  },
  imageHeight: scale(135),
  productImage: {
    width: "100%",
    height: "100%",
    borderTopLeftRadius: moderateScale(5),
    borderTopRightRadius: moderateScale(5),
  },

  favoriteButton: {
    position: "absolute",
    top: moderateScale(3),
    right: moderateScale(3),
    borderRadius: moderateScale(16),
    width: scale(30),
    height: scale(30),
    justifyContent: "center",
    alignItems: "center",
  },

  ratingContainer: {
    position: "absolute",
    bottom: moderateScale(10),
    left: moderateScale(8),
    backgroundColor: "rgba(141, 141, 141, 0.6)",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: moderateScale(8),
    paddingVertical: moderateScale(4),
    borderRadius: moderateScale(14),
  },
  ratingText: {
    color: "#fff",
    fontSize: normalizeFont(11),
    marginLeft: moderateScale(2),
    fontWeight: "600",
  },

  cardContent: {
    paddingHorizontal: moderateScale(10),
    paddingVertical: moderateScale(10),
  },
  productTitle: {
    fontSize: normalizeFont(13),
    fontWeight: "600",
    color: "#2b2b2b",
  },

  productVeriety: {
    color: "rgba(66, 66, 66, 0.7)",
    fontSize: normalizeFont(12),
  },

  priceContainer: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: moderateScale(2),
    marginBottom: moderateScale(5),
  },
  productPrice: {
    fontSize: normalizeFont(12),
    fontWeight: "800",
    color: "#666",
    flexShrink: 0,
  },
  productUnit: {
    fontSize: normalizeFont(12),
    color: "#666",
    flexShrink: 1,
  },
  weightText: {
    fontSize: normalizeFont(12),
    color: "#777",
  },

  buttonContainer: {
    marginTop: moderateScale(6),
    alignItems: "stretch",
  },
  addToCartButton: {
    backgroundColor: "rgba(76, 175, 80, 1)",
    borderRadius: moderateScale(8),
    paddingVertical: moderateScale(10),
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: moderateScale(6),
    shadowOffset: { width: 0, height: moderateScale(3) },
    elevation: 2,
  },
  disabledButton: {
    backgroundColor: "#cccccc",
  },
  addToCartText: {
    color: "#fff",
    fontSize: normalizeFont(13),
    fontWeight: "700",
  },

  quantityContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: moderateScale(1),
    borderColor: "rgba(76, 175, 80, 1)",
    borderRadius: moderateScale(8),
    paddingHorizontal: moderateScale(4),
    height: scale(36),
    minWidth: scale(120),
    backgroundColor: "#fff",
  },
  quantityButton: {
    width: scale(36),
    height: scale(36),
    alignItems: "center",
    justifyContent: "center",
  },
  quantityValueContainer: {
    minWidth: scale(48),
    paddingHorizontal: moderateScale(6),
    height: scale(36),
    alignItems: "center",
    justifyContent: "center",
    borderLeftWidth: moderateScale(1),
    borderRightWidth: moderateScale(1),
    borderColor: "rgba(76, 175, 80, 1)",
    flexDirection: "row",
  },
  quantityText: {
    fontSize: normalizeFont(16),
    color: "rgba(76, 175, 80, 1)",
    fontWeight: "700",
    textAlign: "center",
  },
});

/* Modal styles for quantity edit */
const modalStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: moderateScale(20),
  },
  modalWrap: {
    maxWidth: moderateScale(360),
    backgroundColor: "#fff",
    borderRadius: moderateScale(10),
    padding: moderateScale(16),
    elevation: 10,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: moderateScale(8),
    shadowOffset: { width: 0, height: moderateScale(4) },
  },
  modalTitle: {
    fontSize: normalizeFont(14),
    fontWeight: "700",
    color: "#222",
    marginBottom: moderateScale(12),
    textAlign: "center",
  },
  editRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: moderateScale(12),
    marginBottom: moderateScale(14),
  },
  pickerBtn: {
    paddingVertical: moderateScale(8),
    paddingHorizontal: moderateScale(10),
    borderRadius: moderateScale(8),
    borderWidth: 1,
    borderColor: "#ddd",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fafafa",
  },
  qtyInput: {
    flex: 1,
    minHeight: moderateScale(44),
    borderWidth: 1,
    borderColor: "#eee",
    borderRadius: moderateScale(8),
    textAlign: "center",
    fontSize: normalizeFont(16),
    paddingVertical: moderateScale(8),
  },
  modalActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: moderateScale(8),
  },
  cancelBtn: {
    paddingVertical: moderateScale(10),
    paddingHorizontal: moderateScale(14),
    borderRadius: moderateScale(8),
    width: "40%",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: moderateScale(1),
    borderColor: "rgba(76, 175, 80, 1)",
  },
  cancelText: {
    color: "#666",
    fontSize: normalizeFont(13),
  },
  okBtn: {
    backgroundColor: "rgba(76, 175, 80, 1)",
    paddingVertical: moderateScale(10),
    paddingHorizontal: moderateScale(14),
    borderRadius: moderateScale(8),
    width: "40%",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  okText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: normalizeFont(13),
  },
});

/* Filter styles (slide-in panel) */
const filterStyles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  overlayTouchable: {
    flex: 1,
  },
  filterPopup: {
    position: "absolute",
    right: 0,
    bottom: 0,
    height: "92%",
    width: moderateScale(250),
    backgroundColor: "#fff",
    borderTopLeftRadius: moderateScale(20),
    borderBottomWidth: 0,
    borderWidth: moderateScale(2),
    borderColor: "rgba(255, 202, 40, 1)",
    elevation: 10,
    paddingBottom: moderateScale(8),
  },
  filterHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: moderateScale(16),
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  filterTitleContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  filterTitle: {
    fontSize: normalizeFont(13),
    fontWeight: "600",
    color: "#333",
    marginLeft: moderateScale(8),
  },
  filterOption: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: moderateScale(16),
    paddingVertical: moderateScale(14),
    borderBottomWidth: 1,
    borderBottomColor: "#f5f5f5",
  },
  filterOption2: {
    paddingHorizontal: moderateScale(16),
    paddingVertical: moderateScale(10),
    borderBottomWidth: 1,
    borderBottomColor: "#f5f5f5",
  },
  filterOptionText: {
    fontSize: normalizeFont(12),
    fontWeight: "500",
    color: "#333",
  },
  filterOptionText2: {
    fontSize: normalizeFont(13),
    color: "#666",
  },
  filterOptionText2Active: {
    fontWeight: "600",
    color: "#333",
  },
  filterDetails: {
    paddingHorizontal: moderateScale(16),
    paddingVertical: moderateScale(12),
    backgroundColor: "#fafafa",
    borderBottomWidth: 1,
    borderBottomColor: "#f5f5f5",
  },
  simpleInput: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: moderateScale(8),
    paddingHorizontal: moderateScale(10),
    paddingVertical: moderateScale(8),
    fontSize: normalizeFont(13),
    backgroundColor: "#fff",
  },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: moderateScale(10),
  },
  checkbox: {
    width: moderateScale(18),
    height: moderateScale(18),
    borderRadius: moderateScale(2),
    borderWidth: 1,
    borderColor: "#ccc",
    justifyContent: "center",
    alignItems: "center",
    marginRight: moderateScale(10),
  },
  checkboxChecked: {
    backgroundColor: "#4CAF50",
    borderColor: "#4CAF50",
  },
  checkboxLabel: {
    fontSize: normalizeFont(13),
    color: "#333",
  },
  filterFooter: {
    padding: moderateScale(16),
    borderTopWidth: 1,
    borderTopColor: "#f0f0f0",
    backgroundColor: "#fff",
  },
  applyButton: {
    backgroundColor: "#4CAF50",
    paddingVertical: moderateScale(12),
    borderRadius: moderateScale(8),
    alignItems: "center",
  },
  applyButtonText: {
    color: "#fff",
    fontSize: normalizeFont(12),
    fontWeight: "600",
  },
});
