import { AuthContext } from "@/app/context/AuthContext";
import {
  createLocationPayload,
  normalizeReverseGeocodeAddress,
} from "@/app/utils/locationAddress";
import LocationPickerFields from "@/components/common/LocationPickerFields";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useContext, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  FlatList,
  Image,
  Modal,
  PanResponder,
  PixelRatio,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");
const guidelineBaseWidth = 375;
const guidelineBaseHeight = 812;
const scale = (size) => (SCREEN_WIDTH / guidelineBaseWidth) * size;
const verticalScale = (size) => (SCREEN_HEIGHT / guidelineBaseHeight) * size;
const moderateScale = (size, factor = 0.5) =>
  size + (scale(size) - size) * factor;
const normalizeFont = (size) => {
  const newSize = moderateScale(size);
  if (Platform.OS === "ios") {
    return Math.round(PixelRatio.roundToNearestPixel(newSize));
  } else {
    return Math.round(PixelRatio.roundToNearestPixel(newSize)) - 1;
  }
};

const { width } = Dimensions.get("window");
const API_BASE_URL = "https://vi-farm-backend.onrender.com";

export default function HeaderDesign({ autoOpenLocationModal = false }) {
  const [searchText, setSearchText] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showFilterPopup, setShowFilterPopup] = useState(false);
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [filteredSuggestions, setFilteredSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);

  const slideAnim = useState(new Animated.Value(width))[0];
  const slideUpAnim = useState(new Animated.Value(SCREEN_HEIGHT))[0];
  const router = useRouter();

  // Address Form States
  const [formData, setFormData] = useState({
    pinCode: "",
    houseNumber: "",
    locality: "",
    city: "",
    district: "",
    state: "",
    country: "",
    latitude: 0,
    longitude: 0,
  });

  const [addressLoading, setAddressLoading] = useState(false);
  const [locating, setLocating] = useState(false);

  // Filter states
  const [filters, setFilters] = useState({
    sortBy: "relevance",
    priceMin: 0,
    priceMax: 3000,
    distanceMin: 0,
    distanceMax: 100,
    ratingMin: 0,
  });

  const [tempFilters, setTempFilters] = useState({ ...filters });

  const [expandedFilters, setExpandedFilters] = useState({
    sortBy: false,
    price: false,
    distance: false,
    rating: false,
  });

  const priceMinResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (e, { dx }) => {
        const newValue = Math.max(
          50,
          Math.min(
            tempFilters.priceMax - 100,
            tempFilters.priceMin + Math.round(dx / 2),
          ),
        );
        setTempFilters((prev) => ({ ...prev, priceMin: newValue }));
      },
    }),
  ).current;

  const priceMaxResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (e, { dx }) => {
        const newValue = Math.min(
          3000,
          Math.max(
            tempFilters.priceMin + 100,
            tempFilters.priceMax + Math.round(dx / 2),
          ),
        );
        setTempFilters((prev) => ({ ...prev, priceMax: newValue }));
      },
    }),
  ).current;

  const distanceMinResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (e, { dx }) => {
        const newValue = Math.max(
          0,
          Math.min(
            tempFilters.distanceMax - 5,
            tempFilters.distanceMin + Math.round(dx / 3),
          ),
        );
        setTempFilters((prev) => ({ ...prev, distanceMin: newValue }));
      },
    }),
  ).current;

  const distanceMaxResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (e, { dx }) => {
        const newValue = Math.min(
          100,
          Math.max(
            tempFilters.distanceMin + 5,
            tempFilters.distanceMax + Math.round(dx / 3),
          ),
        );
        setTempFilters((prev) => ({ ...prev, distanceMax: newValue }));
      },
    }),
  ).current;

  const placeholders = [
    "Search by Products Name",
    "Search by Name",
    "Search by Category Name",
  ];
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setIndex((prev) => (prev + 1) % placeholders.length);
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  // Apply filters to suggestions
  const applyFiltersToSuggestions = (products = [], activeFilters = null) => {
    const f = activeFilters || filters || {};

    if (!Array.isArray(products) || products.length === 0) {
      setFilteredSuggestions([]);
      return;
    }

    const filtered = products.filter((product) => {
      const price = Number(product.price ?? product.mrp ?? 0);
      const rating = Number(product.rating ?? 0);

      const okPrice =
        price >= (f.priceMin ?? 0) &&
        price <= (f.priceMax ?? Number.MAX_SAFE_INTEGER);
      const okRating = rating >= (f.ratingMin ?? 0);

      return okPrice && okRating;
    });

    // Apply sort
    let sorted = [...filtered];
    const sortBy = f.sortBy;

    if (sortBy && sortBy !== "relevance") {
      if (sortBy === "Price - low to high") {
        sorted.sort(
          (a, b) =>
            Number(a.price ?? a.mrp ?? 0) - Number(b.price ?? b.mrp ?? 0),
        );
      } else if (sortBy === "Price - high to low") {
        sorted.sort(
          (a, b) =>
            Number(b.price ?? b.mrp ?? 0) - Number(a.price ?? a.mrp ?? 0),
        );
      } else if (sortBy === "Newest Arrivals") {
        sorted.sort((a, b) => {
          const da = new Date(a.createdAt || a.createdDate || 0).getTime();
          const db = new Date(b.createdAt || b.createdDate || 0).getTime();
          return db - da;
        });
      }
    }

    setFilteredSuggestions(sorted);
  };

  // Search handler
  const handleSearchChange = async (text) => {
    setSearchText(text);

    if (text.trim().length > 0) {
      setLoading(true);
      setShowSuggestions(true);

      try {
        const q = encodeURIComponent(text.trim());
        const token = await AsyncStorage.getItem("userToken");
        const headers = {
          "Content-Type": "application/json",
        };

        if (token) {
          headers["Authorization"] = `Bearer ${token}`;
        }

        // Single API call
        const response = await fetch(
          `${API_BASE_URL}/api/buyer/products/search?q=${q}`,
          {
            method: "GET",
            headers: headers,
          },
        );

        if (!response.ok) {
          console.warn(`API Status: ${response.status}`);
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();

        let products = [];

        // Handle different response formats
        if (Array.isArray(data)) {
          products = data;
        } else if (data && Array.isArray(data.data)) {
          products = data.data;
        } else if (data && Array.isArray(data.products)) {
          products = data.products;
        } else if (data && data.success && Array.isArray(data.data)) {
          products = data.data;
        }

        // Remove duplicates by ID
        const uniqueProducts = [];
        const seen = new Set();

        products.forEach((p) => {
          const id = p._id || p.id;
          if (id && !seen.has(id)) {
            seen.add(id);
            uniqueProducts.push(p);
          }
        });

        setSuggestions(uniqueProducts);
        applyFiltersToSuggestions(uniqueProducts, filters);
      } catch (error) {
        console.error("Search Error:", error);
        setSuggestions([]);
        setFilteredSuggestions([]);

        let errorMsg = "Failed to fetch products. Please try again.";
        if (error instanceof Error) {
          if (error.message.includes("401")) {
            errorMsg = "Session expired. Please login again.";
            await AsyncStorage.removeItem("userToken");
          } else if (error.message.includes("400")) {
            errorMsg = "Invalid search query.";
          }
        }
        Alert.alert("Error", errorMsg);
      } finally {
        setLoading(false);
      }
    } else {
      setSuggestions([]);
      setFilteredSuggestions([]);
      setShowSuggestions(false);
    }
  };

  // Navigate to Search Page
  const navigateToSearchPage = () => {
    setShowSuggestions(false);
    router.push({
      pathname: "/SearchPage",
      params: {
        searchQuery: searchText.trim(),
        currentFilters: filters,
        initialResults: suggestions,
      },
    });
  };

  const handleSearchSubmit = () => {
    navigateToSearchPage();
  };

  // Open filter popup
  const openFilterPopup = () => {
    setTempFilters({ ...filters });
    setShowFilterPopup(true);
    Animated.timing(slideAnim, {
      toValue: 0,
      duration: 300,
      useNativeDriver: true,
    }).start();
  };

  // Close filter popup
  const closeFilterPopup = () => {
    Animated.timing(slideAnim, {
      toValue: width,
      duration: 300,
      useNativeDriver: true,
    }).start(() => {
      setShowFilterPopup(false);
    });
  };

  const applyFilters = () => {
    setFilters({ ...tempFilters });
    applyFiltersToSuggestions(suggestions, tempFilters);
    closeFilterPopup();
  };

  const clearFilters = () => {
    const defaults = {
      sortBy: "relevance",
      priceMin: 50,
      priceMax: 3000,
      distanceMin: 0,
      distanceMax: 100,
      ratingMin: 0,
    };
    setTempFilters(defaults);
    setFilters(defaults);
    applyFiltersToSuggestions(suggestions, defaults);
  };

  const handleProductClick = (product) => {
    setShowSuggestions(false);
    router.push({
      pathname: "/ViewProduct",
      params: { productId: product._id || product.id },
    });
  };

  const openAddressModal = () => {
    setFormData((prev) => ({
      ...prev,
      pinCode: buyerLocation?.pinCode || prev.pinCode,
      houseNumber: buyerLocation?.houseNumber || prev.houseNumber,
      locality: buyerLocation?.locality || prev.locality,
      city: buyerLocation?.city || prev.city,
      district: buyerLocation?.district || prev.district,
      state: buyerLocation?.state || prev.state,
      country: buyerLocation?.country || prev.country || "India",
      latitude: buyerLocation?.latitude || prev.latitude,
      longitude: buyerLocation?.longitude || prev.longitude,
    }));
    setShowAddressModal(true);
    Animated.timing(slideUpAnim, {
      toValue: 0,
      duration: 400,
      useNativeDriver: true,
    }).start();
  };

  const closeAddressModal = () => {
    Animated.timing(slideUpAnim, {
      toValue: SCREEN_HEIGHT,
      duration: 300,
      useNativeDriver: true,
    }).start(() => {
      setShowAddressModal(false);
      resetAddressForm();
    });
  };

  const resetAddressForm = () => {
    setFormData({
      pinCode: "",
      houseNumber: "",
      locality: "",
      city: "",
      district: "",
      state: "",
      country: "",
      latitude: 0,
      longitude: 0,
    });
  };

  const handleAddressInputChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleUseCurrentLocation = async () => {
    try {
      setLocating(true);
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission Denied", "Location permission is required.");
        setLocating(false);
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const { latitude, longitude } = location.coords;

      const geocode = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      });

      if (geocode && geocode.length > 0) {
        const addr = normalizeReverseGeocodeAddress(
          geocode[0],
          latitude,
          longitude,
        );
        setFormData({
          houseNumber: addr.houseNumber || "",
          locality: addr.locality || "",
          city: addr.city || "",
          district: addr.district || "",
          state: addr.state || "",
          country: addr.country || "India",
          pinCode: addr.pinCode || "",
          latitude,
          longitude,
        });
        Alert.alert("Success", "Location fetched successfully!");
      } else {
        Alert.alert("Error", "Unable to fetch address from location.");
      }
    } catch (error) {
      console.error("Location Error:", error);
      Alert.alert("Error", "Failed to fetch current location.");
    } finally {
      setLocating(false);
    }
  };

  // AuthContext
  const {
    user,
    address,
    buyerLocation,
    fetchBuyerAddress,
    fetchBuyerLocation,
    updateBuyerLocationState,
  } = useContext(AuthContext);
  const profilePicture = user?.profilePicture || user?.profileImage || null;

  const getInitial = () => {
    if (user?.name && user.name.length > 0) {
      return user.name.charAt(0).toUpperCase();
    }
    return "U";
  };

  const notification = () => {
    router.push({ pathname: "/Notification" });
  };

  useEffect(() => {
    if (typeof fetchBuyerAddress === "function") fetchBuyerAddress();
    if (typeof fetchBuyerLocation === "function") fetchBuyerLocation();
  }, []);

  useEffect(() => {
    if (!autoOpenLocationModal || showAddressModal) return;
    if (String(user?.role || "").toLowerCase() === "vendor") return;

    const ensureBuyerLocation = async () => {
      const location = await fetchBuyerLocation?.();
      if (!location || location.success === false) {
        openAddressModal();
      }
    };

    ensureBuyerLocation();
    // Only check once when home navbar mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenLocationModal]);

  // Save Address
  const handleSaveAddress = async () => {
    try {
      const requiredFields = [
        "pinCode",
        "houseNumber",
        "locality",
        "city",
        "district",
        "state",
        "country",
      ];
      const missing = requiredFields.filter(
        (f) => !formData[f] || !String(formData[f]).trim(),
      );

      if (missing.length > 0) {
        Alert.alert(
          "Error",
          `Please fill all required fields: ${missing.join(", ")}`,
        );
        return;
      }

      setAddressLoading(true);

      const token = await AsyncStorage.getItem("userToken");
      if (!token) {
        Alert.alert("Error", "User not logged in. Please login again.");
        return;
      }

      const payload = createLocationPayload({
        ...formData,
        latitude: parseFloat(String(formData.latitude || 0)),
        longitude: parseFloat(String(formData.longitude || 0)),
      });

      const requestConfig = {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        timeout: 15000,
      };

      const updateBuyerLocation = () =>
        axios.put(`${API_BASE_URL}/api/buyer/location`, payload, requestConfig);

      let res;
      try {
        res = await updateBuyerLocation();
      } catch (error) {
        const isMissingAddress =
          axios.isAxiosError(error) && error.response?.status === 404;

        if (!isMissingAddress) {
          throw error;
        }

        await axios.post(
          `${API_BASE_URL}/api/buyer/addresses`,
          {
            ...payload,
            name: "Home",
            mobileNumber: user?.mobileNumber || user?.phone || "",
            isDefault: true,
          },
          requestConfig,
        );

        res = await updateBuyerLocation();
      }

      if (res.data && res.data.success) {
        if (typeof updateBuyerLocationState === "function") {
          await updateBuyerLocationState(res.data);
        }
        if (typeof fetchBuyerAddress === "function") await fetchBuyerAddress();
        closeAddressModal();
        Alert.alert("Success", "Location updated successfully!");
      } else {
        Alert.alert("Error", res.data?.message || "Failed to update location");
      }
    } catch (error) {
      console.error("Update Buyer Location Error:", error);
      let errorMessage = "Failed to update location. Please try again.";
      if (axios.isAxiosError(error)) {
        if (error.response?.data?.message) {
          errorMessage = error.response.data.message;
        } else if (error.response?.status === 401) {
          errorMessage = "Session expired. Please login again.";
          await AsyncStorage.removeItem("userToken");
        } else if (error.response?.status === 500) {
          errorMessage = "Server error. Please try again later.";
        } else if (error.response?.status === 400) {
          errorMessage = "Invalid data. Please check all fields.";
        }
      } else if (error instanceof Error) {
        errorMessage = error.message;
      }
      Alert.alert("Error", errorMessage);
    } finally {
      setAddressLoading(false);
    }
  };

  // Suggestion Card Component
  const SuggestionCard = ({ product }) => (
    <TouchableOpacity
      style={styles.suggestionCard}
      onPress={() => handleProductClick(product)}
      activeOpacity={0.7}
    >
      <View style={styles.suggestionImageContainer}>
        <Image
          source={{
            uri:
              product.images?.[0] ||
              product.image ||
              "https://via.placeholder.com/60",
          }}
          style={styles.suggestionImage}
          resizeMode="cover"
        />
      </View>
      <View style={styles.suggestionInfo}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: scale(5),
          }}
        >
          <Text
            allowFontScaling={false}
            style={styles.suggestionName}
            numberOfLines={1}
          >
            {product.name || product.title || "Product"}
          </Text>
          <View style={styles.suggestionRating}>
            <Image
              source={require("../../assets/via-farm-img/icons/satar.png")}
            />
            <Text allowFontScaling={false} style={styles.suggestionRatingText}>
              {/* {product.rating || '0'} */}
              {Number(product.rating || "0").toFixed(1)}
            </Text>
          </View>
        </View>

        <Text
          allowFontScaling={false}
          style={styles.suggestionVendor}
          numberOfLines={1}
        >
          by {product.vendor?.name || product.sellerName || "Unknown"}
        </Text>
        <View style={styles.suggestionMeta}>
          <Text allowFontScaling={false} style={styles.suggestionPrice}>
            ₹{product.price ?? product.mrp ?? "0"}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#fff" barStyle="dark-content" />
      <View style={styles.headerWrapper}>
        <View style={styles.header}>
          <View style={styles.topRow}>
            <TouchableOpacity
              style={styles.locationContainer}
              onPress={openAddressModal}
            >
              <Text allowFontScaling={false} style={styles.locationText}>
                {address?.city || buyerLocation?.city || "Select City"}
              </Text>
              <Image
                source={require("../../assets/via-farm-img/icons/downArrow.png")}
              />
            </TouchableOpacity>
            <View style={styles.rightSection}>
              <TouchableOpacity onPress={notification}>
                <Image
                  source={require("../../assets/via-farm-img/icons/notification.png")}
                  style={{
                    width: scale(23),
                    height: scale(23),
                    tintColor: "grey",
                  }}
                />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.profileContainer}
                onPress={() => router.push({ pathname: "/profile" })}
              >
                <View style={styles.profileCircle}>
                  {profilePicture ? (
                    <Image
                      source={{ uri: profilePicture }}
                      style={styles.profileImage}
                    />
                  ) : (
                    <Text allowFontScaling={false} style={styles.profileText}>
                      {getInitial()}
                    </Text>
                  )}
                </View>
              </TouchableOpacity>
            </View>
          </View>

          <Text allowFontScaling={false} style={styles.locationSubtitle}>
            {address?.locality || buyerLocation?.locality || ""}
          </Text>

          {/* Search Container */}
          <View style={styles.searchContainer}>
            <TouchableOpacity onPress={handleSearchSubmit} activeOpacity={0.7}>
              <Ionicons
                name="search"
                size={normalizeFont(22)}
                color="#999"
                style={styles.searchIcon}
              />
            </TouchableOpacity>

            <TextInput
              style={styles.searchInput}
              placeholder={placeholders[index]}
              placeholderTextColor="#999"
              value={searchText}
              onChangeText={handleSearchChange}
              returnKeyType="search"
              onSubmitEditing={handleSearchSubmit}
              allowFontScaling={false}
            />
            {searchText.length > 0 && (
              <TouchableOpacity
                onPress={() => {
                  setSearchText("");
                  setSuggestions([]);
                  setFilteredSuggestions([]);
                  setShowSuggestions(false);
                }}
              >
                <Ionicons
                  name="close-circle"
                  size={normalizeFont(18)}
                  color="#999"
                />
              </TouchableOpacity>
            )}
            {/* <TouchableOpacity
              style={styles.searchIconButton}
              onPress={handleSearchSubmit}
              activeOpacity={0.7}
            >
              <Ionicons name="search" size={normalizeFont(20)} color="#FF9800" />
            </TouchableOpacity> */}
            <TouchableOpacity
              style={styles.filterButton}
              onPress={openFilterPopup}
              activeOpacity={0.7}
            >
              <Image
                source={require("../../assets/via-farm-img/icons/filterIcon.png")}
                style={{ width: scale(22), height: scale(22) }}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* Suggestions Dropdown */}
        {showSuggestions && (
          <View style={styles.suggestionsDropdown}>
            {loading ? (
              <View style={styles.suggestionsLoadingContainer}>
                <ActivityIndicator size="large" color="#FF9800" />
              </View>
            ) : filteredSuggestions.length > 0 ? (
              <FlatList
                data={filteredSuggestions}
                renderItem={({ item }) => <SuggestionCard product={item} />}
                keyExtractor={(item, index) =>
                  `${item._id || item.id || index}`
                }
                scrollEnabled={true}
                nestedScrollEnabled={true}
                style={styles.suggestionsList}
                removeClippedSubviews={false}
                keyboardShouldPersistTaps="handled"
              />
            ) : (
              <View style={styles.noSuggestionsContainer}>
                <Ionicons name="search" size={40} color="#ccc" />
                <Text allowFontScaling={false} style={styles.noSuggestionsText}>
                  No products found
                </Text>
              </View>
            )}
          </View>
        )}
      </View>

      {/* Filter Popup Modal */}
      <Modal
        visible={showFilterPopup}
        transparent={true}
        animationType="none"
        onRequestClose={closeFilterPopup}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.overlayTouchable}
            onPress={closeFilterPopup}
            activeOpacity={1}
          />
          <Animated.View
            style={[
              styles.filterPopup,
              {
                transform: [{ translateX: slideAnim }],
              },
            ]}
          >
            <View style={styles.filterHeader}>
              <View style={styles.filterTitleContainer}>
                <Image
                  style={{ width: scale(15), height: scale(15) }}
                  source={require("../../assets/via-farm-img/icons/filterIcon.png")}
                />
                <Text allowFontScaling={false} style={styles.filterTitle}>
                  Filters
                </Text>
              </View>
              <TouchableOpacity onPress={closeFilterPopup} activeOpacity={0.7}>
                <Ionicons name="close" size={normalizeFont(20)} color="#333" />
              </TouchableOpacity>
            </View>

            <FlatList
              data={["sort", "price", "distance", "rating"]}
              renderItem={({ item }) => {
                if (item === "sort") {
                  return (
                    <View>
                      <TouchableOpacity
                        style={styles.filterOption}
                        onPress={() =>
                          setExpandedFilters({
                            ...expandedFilters,
                            sortBy: !expandedFilters.sortBy,
                          })
                        }
                        activeOpacity={0.7}
                      >
                        <Text
                          allowFontScaling={false}
                          style={styles.filterOptionText}
                        >
                          Sort by
                        </Text>
                        <Ionicons
                          name={
                            expandedFilters.sortBy
                              ? "chevron-up"
                              : "chevron-down"
                          }
                          size={normalizeFont(14)}
                          color="#666"
                        />
                      </TouchableOpacity>
                      {expandedFilters.sortBy && (
                        <View style={styles.filterDetails}>
                          {[
                            "Price - high to low",
                            "Newest Arrivals",
                            "Price - low to high",
                          ].map((option) => (
                            <TouchableOpacity
                              key={option}
                              style={styles.filterOption2}
                              onPress={() =>
                                setTempFilters({
                                  ...tempFilters,
                                  sortBy: option,
                                })
                              }
                              activeOpacity={0.7}
                            >
                              <Text
                                allowFontScaling={false}
                                style={[
                                  styles.filterOptionText2,
                                  tempFilters.sortBy === option &&
                                    styles.filterOptionText2Active,
                                ]}
                              >
                                {option}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}
                    </View>
                  );
                } else if (item === "price") {
                  return (
                    <View>
                      <TouchableOpacity
                        style={styles.filterOption}
                        onPress={() =>
                          setExpandedFilters({
                            ...expandedFilters,
                            price: !expandedFilters.price,
                          })
                        }
                        activeOpacity={0.7}
                      >
                        <Text
                          allowFontScaling={false}
                          style={styles.filterOptionText}
                        >
                          Price Range
                        </Text>
                        <Ionicons
                          name={
                            expandedFilters.price
                              ? "chevron-up"
                              : "chevron-down"
                          }
                          size={normalizeFont(14)}
                          color="#666"
                        />
                      </TouchableOpacity>
                      {expandedFilters.price && (
                        <View style={styles.filterDetails}>
                          <View style={styles.sliderContainer}>
                            <View style={styles.sliderLabelRow}>
                              <Text
                                allowFontScaling={false}
                                style={styles.sliderLabel}
                              >
                                ₹{tempFilters.priceMin}
                              </Text>
                              <Text
                                allowFontScaling={false}
                                style={styles.sliderLabel}
                              >
                                ₹{tempFilters.priceMax}
                              </Text>
                            </View>
                            <View style={styles.sliderBar}>
                              <View
                                style={[
                                  styles.sliderFill,
                                  {
                                    left: `${(tempFilters.priceMin / 3000) * 100}%`,
                                    right: `${100 - (tempFilters.priceMax / 3000) * 100}%`,
                                  },
                                ]}
                              />
                              <View
                                {...priceMinResponder.panHandlers}
                                style={[
                                  styles.sliderThumb,
                                  {
                                    left: `${(tempFilters.priceMin / 3000) * 100}%`,
                                  },
                                ]}
                              />
                              <View
                                {...priceMaxResponder.panHandlers}
                                style={[
                                  styles.sliderThumb,
                                  {
                                    right: `${100 - (tempFilters.priceMax / 3000) * 100}%`,
                                  },
                                ]}
                              />
                            </View>
                          </View>
                        </View>
                      )}
                    </View>
                  );
                } else if (item === "distance") {
                  return (
                    <View>
                      <TouchableOpacity
                        style={styles.filterOption}
                        onPress={() =>
                          setExpandedFilters({
                            ...expandedFilters,
                            distance: !expandedFilters.distance,
                          })
                        }
                        activeOpacity={0.7}
                      >
                        <Text
                          allowFontScaling={false}
                          style={styles.filterOptionText}
                        >
                          Distance
                        </Text>
                        <Ionicons
                          name={
                            expandedFilters.distance
                              ? "chevron-up"
                              : "chevron-down"
                          }
                          size={normalizeFont(14)}
                          color="#666"
                        />
                      </TouchableOpacity>
                      {expandedFilters.distance && (
                        <View style={styles.filterDetails}>
                          <View style={styles.sliderContainer}>
                            <View style={styles.sliderLabelRow}>
                              <Text
                                allowFontScaling={false}
                                style={styles.sliderLabel}
                              >
                                {tempFilters.distanceMin}km
                              </Text>
                              <Text
                                allowFontScaling={false}
                                style={styles.sliderLabel}
                              >
                                {tempFilters.distanceMax}km
                              </Text>
                            </View>
                            <View style={styles.sliderBar}>
                              <View
                                style={[
                                  styles.sliderFill,
                                  {
                                    left: `${(tempFilters.distanceMin / 100) * 100}%`,
                                    right: `${100 - (tempFilters.distanceMax / 100) * 100}%`,
                                  },
                                ]}
                              />
                              <View
                                {...distanceMinResponder.panHandlers}
                                style={[
                                  styles.sliderThumb,
                                  {
                                    left: `${(tempFilters.distanceMin / 100) * 100}%`,
                                  },
                                ]}
                              />
                              <View
                                {...distanceMaxResponder.panHandlers}
                                style={[
                                  styles.sliderThumb,
                                  {
                                    right: `${100 - (tempFilters.distanceMax / 100) * 100}%`,
                                  },
                                ]}
                              />
                            </View>
                          </View>
                        </View>
                      )}
                    </View>
                  );
                } else if (item === "rating") {
                  return (
                    <View>
                      <TouchableOpacity
                        style={styles.filterOption}
                        onPress={() =>
                          setExpandedFilters({
                            ...expandedFilters,
                            rating: !expandedFilters.rating,
                          })
                        }
                        activeOpacity={0.7}
                      >
                        <Text
                          allowFontScaling={false}
                          style={styles.filterOptionText}
                        >
                          Rating
                        </Text>
                        <Ionicons
                          name={
                            expandedFilters.rating
                              ? "chevron-up"
                              : "chevron-down"
                          }
                          size={normalizeFont(14)}
                          color="#666"
                        />
                      </TouchableOpacity>
                      {expandedFilters.rating && (
                        <View style={styles.filterDetails}>
                          {[2.0, 3.0, 4.0].map((rating) => (
                            <TouchableOpacity
                              key={rating}
                              style={styles.checkboxRow}
                              onPress={() =>
                                setTempFilters({
                                  ...tempFilters,
                                  ratingMin:
                                    tempFilters.ratingMin === rating
                                      ? 0
                                      : rating,
                                })
                              }
                              activeOpacity={0.7}
                            >
                              <View
                                style={[
                                  styles.checkbox,
                                  tempFilters.ratingMin === rating &&
                                    styles.checkboxChecked,
                                ]}
                              >
                                {tempFilters.ratingMin === rating && (
                                  <Ionicons
                                    name="checkmark"
                                    size={12}
                                    color="#fff"
                                  />
                                )}
                              </View>
                              <Text
                                allowFontScaling={false}
                                style={styles.checkboxLabel}
                              >
                                {rating} and above
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}
                    </View>
                  );
                }
              }}
              keyExtractor={(item) => item}
              scrollEnabled={false}
            />

            <View style={styles.filterFooter}>
              <TouchableOpacity
                style={[styles.applyButton, { marginBottom: moderateScale(8) }]}
                onPress={applyFilters}
                activeOpacity={0.8}
              >
                <Text allowFontScaling={false} style={styles.applyButtonText}>
                  Apply Filters
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.applyButton, { backgroundColor: "#ddd" }]}
                onPress={clearFilters}
                activeOpacity={0.8}
              >
                <Text
                  allowFontScaling={false}
                  style={[styles.applyButtonText, { color: "#333" }]}
                >
                  Clear Filters
                </Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </Modal>

      {/* Address Modal */}
      <Modal
        visible={showAddressModal}
        transparent={true}
        animationType="none"
        onRequestClose={closeAddressModal}
      >
        <View style={styles.addressModalOverlay}>
          <TouchableOpacity
            style={styles.addressOverlayTouchable}
            onPress={closeAddressModal}
            activeOpacity={1}
          />
          <Animated.View
            style={[
              styles.addressModalContent,
              {
                transform: [{ translateY: slideUpAnim }],
              },
            ]}
          >
            <View style={styles.addressModalHeader}>
              <TouchableOpacity onPress={closeAddressModal}>
                <Image
                  source={require("../../assets/via-farm-img/icons/groupArrow.png")}
                  style={{ width: scale(32), height: scale(32) }}
                />
              </TouchableOpacity>
              <Text allowFontScaling={false} style={styles.addressModalTitle}>
                Add New Address
              </Text>
              <Text></Text>
            </View>

            <ScrollView
              style={styles.addressScrollView}
              showsVerticalScrollIndicator={false}
              scrollEnabled={true}
              nestedScrollEnabled={true}
            >
              <View style={styles.locationBoxModal}>
                <TouchableOpacity
                  style={[
                    styles.locationButtonModal,
                    locating && styles.locationButtonDisabledModal,
                  ]}
                  onPress={handleUseCurrentLocation}
                  disabled={locating}
                >
                  <Ionicons name="location" size={20} color="#3b82f6" />
                  <Text
                    allowFontScaling={false}
                    style={styles.locationTextModal}
                  >
                    {locating ? "Fetching location..." : "Use Current Location"}
                  </Text>
                  {locating && (
                    <ActivityIndicator
                      size="small"
                      color="#3b82f6"
                      style={{ marginLeft: moderateScale(10) }}
                    />
                  )}
                </TouchableOpacity>
              </View>

              <View style={styles.addressSection}>
                <Text
                  allowFontScaling={false}
                  style={styles.addressSectionTitle}
                >
                  Address Details *
                </Text>

                <LocationPickerFields
                  country={formData.country}
                  state={formData.state}
                  district={formData.district}
                  city={formData.city}
                  pinCode={formData.pinCode}
                  onCountryChange={(value) =>
                    handleAddressInputChange("country", value)
                  }
                  onStateChange={(value) =>
                    handleAddressInputChange("state", value)
                  }
                  onDistrictChange={(value) =>
                    handleAddressInputChange("district", value)
                  }
                  onCityChange={(value) =>
                    handleAddressInputChange("city", value)
                  }
                  onPinCodeChange={(value) =>
                    handleAddressInputChange("pinCode", value)
                  }
                  disabled={addressLoading}
                />

                <TextInput
                  style={styles.addressTextInput}
                  placeholder="House Number / Block / Street *"
                  value={formData.houseNumber}
                  onChangeText={(value) =>
                    handleAddressInputChange("houseNumber", value)
                  }
                  placeholderTextColor="#999"
                  editable={!addressLoading}
                  allowFontScaling={false}
                />

                <TextInput
                  style={styles.addressTextInput}
                  placeholder="Locality / Town *"
                  value={formData.locality}
                  onChangeText={(value) =>
                    handleAddressInputChange("locality", value)
                  }
                  placeholderTextColor="#999"
                  editable={!addressLoading}
                  allowFontScaling={false}
                />
              </View>
            </ScrollView>

            <View style={styles.addressModalFooter}>
              <TouchableOpacity
                style={styles.addressCancelButton}
                onPress={closeAddressModal}
                disabled={addressLoading}
              >
                <Text
                  allowFontScaling={false}
                  style={styles.addressCancelButtonText}
                >
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.addressSaveButton,
                  addressLoading && styles.addressSaveButtonDisabled,
                ]}
                onPress={handleSaveAddress}
                disabled={addressLoading}
              >
                {addressLoading ? (
                  <ActivityIndicator
                    color="#fff"
                    size="small"
                    style={{ marginRight: moderateScale(8) }}
                  />
                ) : null}
                <Text
                  allowFontScaling={false}
                  style={styles.addressSaveButtonText}
                >
                  {addressLoading ? "Saving..." : "Save Address"}
                </Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#fff",
    zIndex: 1,
    height: moderateScale(135),
  },
  headerWrapper: {
    backgroundColor: "#fff",
    zIndex: 10000,
  },
  header: {
    backgroundColor: "#fff",
    paddingHorizontal: moderateScale(16),
    paddingVertical: moderateScale(8),
    borderBottomColor: "#f0f0f0",
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  locationContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  locationText: {
    fontSize: normalizeFont(11),
    fontWeight: "600",
    color: "#333",
    marginRight: moderateScale(4),
  },
  rightSection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  profileContainer: {
    marginLeft: moderateScale(8),
  },
  profileCircle: {
    width: moderateScale(32),
    height: moderateScale(32),
    borderRadius: moderateScale(16),
    backgroundColor: "#FF9800",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  profileImage: {
    width: moderateScale(32),
    height: moderateScale(32),
    borderRadius: moderateScale(16),
  },
  profileText: {
    color: "#fff",
    fontSize: normalizeFont(12),
    fontWeight: "600",
  },
  locationSubtitle: {
    fontSize: normalizeFont(11),
    color: "#666",
    marginBottom: moderateScale(10),
    marginLeft: moderateScale(2),
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: moderateScale(8),
    paddingHorizontal: moderateScale(10),
    borderWidth: 1,
    borderColor: "#e0e0e0",
  },
  searchIcon: {
    marginRight: moderateScale(8),
  },
  searchInput: {
    flex: 1,
    fontSize: normalizeFont(13),
    color: "#333",
    paddingVertical: 0,
  },
  searchIconButton: {
    padding: moderateScale(6),
    marginLeft: moderateScale(4),
  },
  filterButton: {
    padding: moderateScale(6),
    marginLeft: moderateScale(6),
  },

  // Suggestions Dropdown
  suggestionsDropdown: {
    position: "absolute",
    top: "100%",
    left: moderateScale(15),
    right: moderateScale(15),
    borderRadius: moderateScale(15),
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
    maxHeight: SCREEN_HEIGHT * 0.65,
    zIndex: 9999,
    elevation: 999,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  suggestionsLoadingContainer: {
    height: scale(150),
    justifyContent: "center",
    alignItems: "center",
  },
  suggestionsList: {
    maxHeight: SCREEN_HEIGHT * 0.55,
  },
  suggestionCard: {
    flexDirection: "row",
    padding: moderateScale(12),
    borderWidth: 2,
    borderColor: "rgba(0, 0, 0, 0.1)",
    marginHorizontal: moderateScale(15),
    borderRadius: 10,
    marginTop: moderateScale(10),
    marginBottom: moderateScale(5),
    alignItems: "center",
    backgroundColor: "#fff",
  },
  suggestionImageContainer: {
    width: moderateScale(60),
    height: moderateScale(60),
    borderRadius: moderateScale(6),
    overflow: "hidden",
    marginRight: moderateScale(12),
    backgroundColor: "#f5f5f5",
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
  },
  suggestionImage: {
    width: "100%",
    height: "100%",
  },
  suggestionInfo: {
    flex: 1,
    justifyContent: "center",
  },
  suggestionName: {
    fontSize: normalizeFont(13),
    fontWeight: "600",
    color: "#333",
    marginBottom: moderateScale(2),
  },
  suggestionVendor: {
    fontSize: normalizeFont(11),
    color: "#666",
    marginBottom: moderateScale(4),
  },
  suggestionMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: moderateScale(8),
  },
  suggestionPrice: {
    fontSize: normalizeFont(12),
    fontWeight: "600",
    color: "#FF9800",
  },
  suggestionRating: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#FFF3E0",
    paddingHorizontal: moderateScale(6),
    paddingVertical: moderateScale(2),
    borderRadius: moderateScale(8),
    gap: moderateScale(3),
    flexShrink: 0,
  },
  suggestionRatingText: {
    fontSize: normalizeFont(11),
    fontWeight: "600",
    color: "#FFB800",
  },
  noSuggestionsContainer: {
    height: 150,
    justifyContent: "center",
    alignItems: "center",
  },
  noSuggestionsText: {
    fontSize: normalizeFont(14),
    color: "#999",
    marginTop: moderateScale(10),
  },

  // Filter Popup Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  overlayTouchable: {
    flex: 1,
  },
  filterPopup: {
    position: "absolute",
    right: 0,
    top: scale(110),
    bottom: 0,
    width: "50%",
    borderBottomWidth: 0,
    backgroundColor: "#fff",
    borderTopLeftRadius: moderateScale(20),
    borderWidth: moderateScale(2),
    borderColor: "rgba(255, 202, 40, 1)",
    elevation: 10,
    shadowColor: "#000",
    shadowOffset: {
      width: -2,
      height: 0,
    },
    shadowOpacity: 0.25,
    shadowRadius: moderateScale(5),
    flexDirection: "column",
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

  // Slider Styles
  sliderContainer: {
    paddingVertical: moderateScale(8),
  },
  sliderLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: moderateScale(10),
  },
  sliderLabel: {
    fontSize: normalizeFont(12),
    fontWeight: "600",
    color: "#333",
  },
  sliderBar: {
    height: moderateScale(30),
    position: "relative",
    justifyContent: "center",
  },
  sliderFill: {
    position: "absolute",
    height: moderateScale(4),
    backgroundColor: "#4CAF50",
    borderRadius: moderateScale(2),
    top: moderateScale(13),
  },
  sliderThumb: {
    position: "absolute",
    width: moderateScale(20),
    height: moderateScale(20),
    borderRadius: moderateScale(10),
    backgroundColor: "#4CAF50",
    top: moderateScale(5),
    borderWidth: moderateScale(2),
    borderColor: "#fff",
  },

  // Checkbox Styles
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

  // Address Modal Styles
  addressModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  addressOverlayTouchable: {
    flex: 1,
  },
  addressModalContent: {
    position: "absolute",
    bottom: 0,
    left: 0,
    borderWidth: 2,
    borderColor: "rgba(255, 202, 40, 1)",
    right: 0,
    backgroundColor: "#fff",
    borderTopLeftRadius: moderateScale(20),
    borderTopRightRadius: moderateScale(20),
    maxHeight: SCREEN_HEIGHT * 0.9,
    elevation: 20,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: -2,
    },
    shadowOpacity: 0.25,
    shadowRadius: moderateScale(8),
  },
  addressModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: moderateScale(16),
    paddingVertical: moderateScale(16),
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  addressModalTitle: {
    fontSize: normalizeFont(13),
    fontWeight: "600",
    color: "#1a1a1a",
  },
  addressCloseBtn: {
    padding: moderateScale(4),
  },
  addressScrollView: {
    paddingHorizontal: moderateScale(16),
    paddingVertical: moderateScale(16),
  },
  locationBoxModal: {
    marginBottom: moderateScale(16),
    borderWidth: 1,
    borderColor: "#3b82f6",
    borderRadius: moderateScale(8),
    padding: moderateScale(12),
    backgroundColor: "#e8f0ff",
  },
  locationButtonModal: {
    flexDirection: "row",
    alignItems: "center",
  },
  locationButtonDisabledModal: {
    opacity: 0.6,
  },
  locationTextModal: {
    marginLeft: moderateScale(8),
    color: "#3b82f6",
    fontWeight: "600",
    fontSize: normalizeFont(13),
  },
  addressSection: {
    marginBottom: moderateScale(20),
  },
  addressSectionTitle: {
    fontSize: normalizeFont(14),
    fontWeight: "600",
    marginBottom: moderateScale(12),
    color: "#1a1a1a",
  },
  addressTextInput: {
    borderWidth: 1,
    borderColor: "rgba(255, 202, 40, 1)",
    borderRadius: moderateScale(8),
    padding: moderateScale(12),
    fontSize: normalizeFont(12),
    marginBottom: moderateScale(10),
    color: "#333",
  },
  addressRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: moderateScale(10),
  },
  addressHalfInput: {
    flex: 1,
    marginRight: moderateScale(8),
    marginBottom: 0,
  },
  addressSwitchContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: moderateScale(12),
    marginBottom: moderateScale(16),
  },
  addressSwitchLabel: {
    marginLeft: moderateScale(8),
    fontSize: normalizeFont(14),
    color: "#333",
  },
  addressModalFooter: {
    flexDirection: "row",
    padding: moderateScale(16),
    borderTopWidth: 1,
    borderTopColor: "#f0f0f0",
    backgroundColor: "#fff",
    gap: moderateScale(10),
  },
  addressCancelButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#ccc",
    paddingVertical: moderateScale(12),
    borderRadius: moderateScale(8),
    alignItems: "center",
  },
  addressCancelButtonText: {
    color: "#555",
    fontWeight: "500",
    fontSize: normalizeFont(14),
  },
  addressSaveButton: {
    flex: 1,
    backgroundColor: "rgba(76, 175, 80, 1)",
    paddingVertical: moderateScale(12),
    borderRadius: moderateScale(8),
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
  },
  addressSaveButtonDisabled: {
    opacity: 0.6,
  },
  addressSaveButtonText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: normalizeFont(14),
  },
});

// HeaderDesign_responsive_fonts.jsx
// import { AuthContext } from '@/app/context/AuthContext';
// import { Ionicons } from '@expo/vector-icons';
// import { useRouter } from 'expo-router';
// import React, { useContext, useEffect, useState } from 'react';
// import {
//   Dimensions,
//   Image,
//   PixelRatio,
//   Platform,
//   StatusBar,
//   StyleSheet,
//   Text,
//   TextInput,
//   TouchableOpacity,
//   View,
// } from 'react-native';
// import { SafeAreaView } from 'react-native-safe-area-context';

// // Responsive helpers
// const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
// // base dimensions (iPhone X)
// const guidelineBaseWidth = 375;
// const guidelineBaseHeight = 812;

// const scale = (size) => (SCREEN_WIDTH / guidelineBaseWidth) * size;
// const verticalScale = (size) => (SCREEN_HEIGHT / guidelineBaseHeight) * size;
// const moderateScale = (size, factor = 0.5) =>
//   size + (scale(size) - size) * factor;

// const normalizeFont = (size) => {
//   const newSize = moderateScale(size);
//   if (Platform.OS === 'ios') {
//     return Math.round(PixelRatio.roundToNearestPixel(newSize));
//   } else {
//     // android renders slightly larger, so reduce by 1 for parity
//     return Math.round(PixelRatio.roundToNearestPixel(newSize)) - 1;
//   }
// };

// export default function HeaderDesign() {
//   const [searchText, setSearchText] = useState('');
//   const router = useRouter();

//   const placeholders = ['Search by Products', 'Search by Name', 'Search by ID'];
//   const [index, setIndex] = useState(0);

//   useEffect(() => {
//     const interval = setInterval(() => {
//       setIndex((p) => (p + 1) % placeholders.length);
//     }, 2000);
//     return () => clearInterval(interval);
//   }, []);

//   // AuthContext se user data (defensive fallback)
//   const { user, address, fetchBuyerAddress } = useContext(AuthContext ?? {});
//   const profilePicture = user?.profilePicture || user?.profileImage || null;
//   const getInitial = () =>
//     user?.name && user.name.length > 0 ? user.name.charAt(0).toUpperCase() : 'U';

//   useEffect(() => {
//     if (typeof fetchBuyerAddress === 'function') {
//       fetchBuyerAddress();
//     }
//   }, [fetchBuyerAddress]);

//   const goNotification = () => navigation.navigate?.('Notification');
//   const goProfile = () => navigation.navigate?.('profile');
//   const onSubmitSearch = () => {
//     if (!searchText?.trim()) return;
//     navigation.navigate?.('SearchResults', { q: searchText.trim() });
//   };

//   const cityText = address?.city || 'Select City';
//   const localityText = address?.locality || '';
//   const districtText = address?.district ? `, ${address.district}` : '';

//   return (
//     <SafeAreaView style={styles.container}>
//       <StatusBar backgroundColor="#fff" barStyle="dark-content" />
//       <View style={styles.header}>
//         <View style={styles.topRow}>
//           <TouchableOpacity
//             style={styles.locationContainer}
//             onPress={() => navigation.navigate?.('SelectCity')}
//             activeOpacity={0.8}
//           >
//             <Text style={styles.locationText}>{cityText}</Text>
//             <Image
//               source={require('../../assets/via-farm-img/icons/downArrow.png')}
//               style={styles.downIcon}
//             />
//           </TouchableOpacity>

//           <View style={styles.rightSection}>
//             <TouchableOpacity
//               onPress={goNotification}
//               activeOpacity={0.8}
//               style={styles.bellButton}
//             >
//               <View style={styles.bellWrap}>
//                 <Image
//                   source={require('../../assets/via-farm-img/icons/notification.png')}
//                   style={styles.bellIcon}
//                 />
//               </View>
//             </TouchableOpacity>

//             <TouchableOpacity
//               style={styles.profileContainer}
//               onPress={goProfile}
//               activeOpacity={0.8}
//             >
//               <View style={styles.profileCircle}>
//                 {profilePicture ? (
//                   <Image
//                     source={{ uri: profilePicture }}
//                     style={styles.profileImage}
//                     resizeMode="cover"
//                   />
//                 ) : (
//                   <Text style={styles.profileText}>{getInitial()}</Text>
//                 )}
//               </View>
//             </TouchableOpacity>
//           </View>
//         </View>

//         <Text
//           style={styles.locationSubtitle}
//           numberOfLines={1}
//           ellipsizeMode="tail"
//         >
//           {localityText}
//           {districtText}
//         </Text>

//         <View style={styles.searchContainer}>
//           <Ionicons
//             name="search"
//             size={normalizeFont(18)}
//             color="#999"
//             style={styles.searchIcon}
//           />
//           <TextInput
//             style={styles.searchInput}
//             placeholder={placeholders[index]}
//             placeholderTextColor="#999"
//             value={searchText}
//             onChangeText={setSearchText}
//             returnKeyType="search"
//             onSubmitEditing={onSubmitSearch}
//             selectionColor="#333"
//           />
//         </View>
//       </View>
//     </SafeAreaView>
//   );
// }

// const styles = StyleSheet.create({
//   container: {
//     backgroundColor: '#fff',

//   },
//   header: {
//     backgroundColor: '#fff',
//     paddingHorizontal: moderateScale(16),
//     paddingTop: verticalScale(12),
//     paddingBottom: verticalScale(10),
//   },
//   topRow: {
//     flexDirection: 'row',
//     justifyContent: 'space-between',
//     alignItems: 'center',
//   },

//   locationContainer: {
//     flexDirection: 'row',
//     alignItems: 'center',
//     maxWidth: '75%',
//   },
//   locationText: {
//     fontSize: normalizeFont(12),
//     fontWeight: '600',
//     color: '#333',
//     marginRight: moderateScale(6),
//   },
//   downIcon: {
//     width: moderateScale(14),
//     height: moderateScale(14),
//     tintColor: '#333',
//   },

//   rightSection: {
//     flexDirection: 'row',
//     alignItems: 'center',
//   },

//   bellButton: {
//     marginRight: moderateScale(10),
//   },
//   bellWrap: {
//     width: moderateScale(40),
//     height: moderateScale(40),
//     borderRadius: moderateScale(20),
//     backgroundColor: '#fff',
//     justifyContent: 'center',
//     alignItems: 'center',
//     ...Platform.select({
//       ios: {
//         shadowColor: '#000',
//         shadowOffset: { width: 0, height: 5 },
//         shadowOpacity: 0.06,
//         shadowRadius: 8,
//       },
//       android: {
//         elevation: 4,
//       },
//     }),
//   },
//   bellIcon: {
//     width: moderateScale(18),
//     height: moderateScale(18),
//     resizeMode: 'contain',
//     tintColor: '#333',
//   },

//   profileContainer: {
//     alignItems: 'center',
//     justifyContent: 'center',
//   },
//   profileCircle: {
//     width: moderateScale(40),
//     height: moderateScale(40),
//     borderRadius: moderateScale(20),
//     backgroundColor: '#FF9800',
//     justifyContent: 'center',
//     alignItems: 'center',
//     overflow: 'hidden',
//   },
//   profileImage: {
//     width: moderateScale(40),
//     height: moderateScale(40),
//     borderRadius: moderateScale(20),
//   },
//   profileText: {
//     color: '#fff',
//     fontSize: normalizeFont(12),
//     fontWeight: '600',
//   },

//   locationSubtitle: {
//     fontSize: normalizeFont(12),
//     color: '#666',
//     marginTop: verticalScale(6),
//     marginBottom: verticalScale(12),
//     maxWidth: '100%',
//   },

//   searchContainer: {
//     flexDirection: 'row',
//     alignItems: 'center',
//     backgroundColor: '#f8f8f8',
//     borderRadius: moderateScale(8),
//     paddingHorizontal: moderateScale(12),
//     paddingVertical: verticalScale(8),
//     borderWidth: 1,
//     borderColor: '#e0e0e0',
//   },
//   searchIcon: {
//     marginRight: moderateScale(8),
//   },
//   searchInput: {
//     flex: 1,
//     fontSize: normalizeFont(12),
//     color: '#333',
//     paddingVertical: 0,
//   },
// });
