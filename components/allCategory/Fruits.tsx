import { moderateScale, normalizeFont, scale } from "@/app/Responsive";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from 'expo-router';
import axios from "axios";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const API_BASE = "https://vi-farm-backend.onrender.com";

// ✅ Touchable Product Card
const ProductCard = ({ id, name, image, onPress }) => {
  return (
    <TouchableOpacity
      style={cardStyles.container}
      activeOpacity={0.85}
      onPress={() => onPress && onPress(id)}
    >
      <View style={cardStyles.card}>
        <Image
          source={{
            uri:
              image ||
              "https://via.placeholder.com/150/FFA500/FFFFFF?text=No+Image",
          }}
          style={cardStyles.image}
          resizeMode="cover"
        />
      </View>
      <Text style={cardStyles.name} numberOfLines={1}>
        {name}
      </Text>
    </TouchableOpacity>
  );
};

const Fruits = () => {
  const router = useRouter();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchFruits = async () => {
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
        `${API_BASE}/api/buyer/products/by-category?category=Fruits`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          timeout: 10000,
        },
      );

      // console.log("🍎 Fruits API Response:", response.data);

      if (
        response.data &&
        response.data.success &&
        Array.isArray(response.data.data)
      ) {
        const formattedData = response.data.data.map((item, index) => ({
          id: item._id || `fruit-${index}`,
          name: item.name || "Unnamed",
          image:
            item.images && item.images.length > 0
              ? item.images[0]
              : "https://via.placeholder.com/150/FFA500/FFFFFF?text=No+Image",
          raw: item,
        }));
        setData(formattedData);
      } else {
        setData([]);
        setError("No fruits found in your area");
      }
    } catch (err) {
      console.error("❌ Error fetching fruits:", err);

      if (err.response?.status === 401) {
        setError("Please login to view fruits");
      } else if (err.code === "ECONNABORTED") {
        setError("Request timeout. Please try again.");
      } else if (err.response?.status === 404) {
        setError("Fruits not found");
      } else if (!err.response) {
        setError("Network error. Please check your connection.");
      } else {
        setError("Failed to load fruits. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFruits();
  }, []);

  const handleRetry = () => {
    setError(null);
    fetchFruits();
  };

  const handleLogin = () => {
    router.replace("/(auth)/login");
  };

  const openProductDetails = (productId) => {
    if (!productId) {
      console.warn("openProductDetails: missing productId");
      Alert.alert("Error", "Product id missing");
      return;
    }

    try {
      router.push({ pathname: '/ViewProduct', params: { productId } });
    } catch (e1) {
      try {
        router.push({ pathname: '/ViewOrderProduct', params: { productId } });
      } catch (e2) {
        console.error("Navigation error:", e1, e2);
        Alert.alert(
          "Navigation Error",
          "Could not open product detail screen. Check route names.",
        );
      }
    }
  };

  // ⏳ Loading
  if (loading) {
    return (
      <View style={{ marginVertical: 20 }}>
        <View style={styles.headerRow}>
          <Text style={styles.heading}>Fruits</Text>
          <TouchableOpacity
            onPress={() => router.push({ pathname: '/ViewAllFruits' })}
          >
            <Text style={styles.link}>View All</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#FFA500" />
          <Text style={styles.loadingText}>Fetching fresh fruits...</Text>
        </View>
      </View>
    );
  }

  // ⚠️ Error
  if (error) {
    return (
      <View>
        <View style={styles.headerRow}>
          <Text style={styles.heading}>Fruits</Text>
          <TouchableOpacity
            onPress={() => router.push({ pathname: '/ViewAllFruits' })}
          >
            <Text style={styles.link}>View All</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error}</Text>

          <View style={styles.buttonContainer}>
            {error.toLowerCase().includes("login") && (
              <TouchableOpacity
                style={styles.loginButton}
                onPress={handleLogin}
              >
                <Text style={styles.buttonText}>Go to Login</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    );
  }

  // ✅ Success
  return (
    <View>
      <View style={styles.headerRow}>
        <Text style={styles.heading}>Fruits</Text>
        <TouchableOpacity
          style={{ flexDirection: "row", alignItems: "center", gap: 5 }}
          onPress={() => router.push({ pathname: '/ViewAllFruits' })}
        >
          <Text style={styles.link}>See All</Text>
          <Image source={require("../../assets/via-farm-img/icons/see.png")} />
        </TouchableOpacity>
      </View>

      {data.length > 0 ? (
        <FlatList
          data={data}
          keyExtractor={(item) => String(item.id)}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 10 }}
          renderItem={({ item }) => (
            <ProductCard
              id={item.id}
              name={item.name}
              image={item.image}
              onPress={openProductDetails}
            />
          )}
        />
      ) : (
        <View style={styles.noDataContainer}>
          <Text style={styles.noDataText}>No fruits available right now</Text>
        </View>
      )}
    </View>
  );
};

export default Fruits;

const styles = StyleSheet.create({
  heading: {
    fontSize: normalizeFont(16),
    marginLeft: moderateScale(20),
    fontWeight: "600",
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: moderateScale(15),
    paddingRight: moderateScale(20),
  },
  link: {
    color: "rgba(1, 151, 218, 1)",
    fontWeight: "600",
    fontSize: normalizeFont(12),
  },
  loadingContainer: {
    alignItems: "center",
    padding: moderateScale(20),
  },
  loadingText: {
    marginTop: moderateScale(10),
    color: "#777",
  },
  errorContainer: {
    alignItems: "center",
    padding: moderateScale(20),
    backgroundColor: "#ffebee",
    borderRadius: moderateScale(8),
    marginHorizontal: moderateScale(20),
  },
  errorText: {
    color: "#d32f2f",
    textAlign: "center",
    marginBottom: moderateScale(15),
    fontSize: normalizeFont(13),
  },
  buttonContainer: {
    flexDirection: "row",
    gap: scale(10),
  },
  retryButton: {
    backgroundColor: "#1976d2",
    paddingVertical: moderateScale(10),
    paddingHorizontal: moderateScale(20),
    borderRadius: 5,
  },
  loginButton: {
    backgroundColor: "#388e3c",
    paddingVertical: moderateScale(10),
    paddingHorizontal: moderateScale(20),
    borderRadius: moderateScale(5),
  },
  buttonText: {
    color: "white",
    fontWeight: "600",
  },
  noDataContainer: {
    alignItems: "center",
    padding: moderateScale(20),
  },
  noDataText: {
    color: "#666",
    fontSize: normalizeFont(13),
  },
});

// ✅ Same card design as NewSeason
const cardStyles = StyleSheet.create({
  container: {
    alignItems: "center",
    marginHorizontal: moderateScale(8),
    width: scale(120),
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: moderateScale(12),
    borderWidth: 1,
    borderColor: "#e0e0e0",
    width: scale(120),
    height: scale(120),
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  image: {
    width: "100%",
    height: "100%",
    borderRadius: 8,
  },
  name: {
    fontSize: normalizeFont(12),
    fontWeight: "500",
    color: "#333",
    textAlign: "center",
    marginTop: moderateScale(4),
    flexWrap: "wrap",
    width: scale(100),
  },
});
