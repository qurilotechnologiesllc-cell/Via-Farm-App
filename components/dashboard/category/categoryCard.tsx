import { useRefreshSection } from "@/hooks/use-screen-refresh";
import Card from "@/components/common/card";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { moderateScale, normalizeFont, scale } from "@/app/Responsive";

const API_BASE = "https://api.viafarm.in";

const CategoryCard = () => {
  const [categories, setCategories] = useState<
    { id: string; name: string; image: string }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const router = useRouter();

  const fetchCategories = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(
        `${API_BASE}/api/admin/manage-app/categories`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        },
      );

      if (!response.ok) {
        throw new Error(`Failed to fetch categories: ${response.status}`);
      }
      const json = await response.json();
      let items: any[] = [];
      if (Array.isArray(json)) {
        items = json;
      } else if (Array.isArray(json.data)) {
        items = json.data;
      } else if (Array.isArray(json.categories)) {
        items = json.categories;
      } else if (json.success && Array.isArray(json.payload)) {
        items = json.payload;
      } else {
        const firstArray = Object.values(json).find((v) => Array.isArray(v));
        if (Array.isArray(firstArray)) items = firstArray as any[];
      }
      if (
        items.length === 0 &&
        typeof json === "object" &&
        (json._id || json.id)
      ) {
        items = [json];
      }

      const transformedData = items.map((category: any, idx: number) => ({
        id: String(category._id ?? category.id ?? category._id ?? `cat-${idx}`),
        name: String(category.name ?? category.title ?? "Unnamed Category"),
        image:
          String(
            category.image?.url ??
              category.image ??
              category.imageUrl ??
              category.img ??
              "",
          ) || "https://via.placeholder.com/150",
      }));

      setCategories(transformedData);
    } catch (err: any) {
      console.error("Error fetching categories:", err);
      setError(err?.message ?? "Unknown error");
      Alert.alert("Error", "Failed to load categories. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useRefreshSection(fetchCategories);

  useEffect(() => {
    fetchCategories();
  }, []);

  // Handle Category Card Press
  const handleCategoryPress = (categoryId: string, categoryName: string) => {
    try {
      router.push({
        pathname: "/CategoryVIewAllProduct",
        params: {
          categoryId: String(categoryId),
          categoryName: categoryName,
        },
      });
    } catch (err) {
      console.error("❌ Navigation error:", err);
      Alert.alert("Error", "Unable to navigate to category products.");
    }
  };

  const gotoAllCategory = () => {
    try {
      router.push({ pathname: "/category" });
    } catch (err) {
      console.error("Navigation error:", err);
      Alert.alert("Error", "Unable to navigate to all categories.");
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <Text allowFontScaling={false} style={styles.heading}>
          Categories
        </Text>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
          <Text allowFontScaling={false} style={styles.loadingText}>
            Loading categories...
          </Text>
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.container}>
        <Text allowFontScaling={false} style={styles.heading}>
          Categories
        </Text>
        <View style={styles.errorContainer}>
          <Text allowFontScaling={false} style={styles.errorText}>
            Failed to load categories
          </Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={fetchCategories}
          >
            <Text allowFontScaling={false} style={styles.retryButtonText}>
              Retry
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (categories.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={styles.heading}>Categories</Text>
        <View style={styles.emptyContainer}>
          <Text allowFontScaling={false} style={styles.emptyText}>
            No categories found
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.Categoryheader}>
        <Text allowFontScaling={false} style={styles.heading}>
          Categories
        </Text>
      </View>
      <FlatList
        data={categories}
        keyExtractor={(item) => item.id}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.flatListContent}
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => handleCategoryPress(item.id, item.name)}
            activeOpacity={0.7}
          >
            <Card
              name={item.name}
              image={item.image}
              imageStyle={styles.categoryImage}
              cardStyle={styles.categoryCard}
              stylek={styles.categoryName}
            />
          </TouchableOpacity>
        )}
      />
    </View>
  );
};

export default CategoryCard;

const styles = StyleSheet.create({
  container: {
    // marginVertical: moderateScale(10),
  },
  categoryCard: {
    width: moderateScale(130),
    height: "auto",
    marginHorizontal: moderateScale(9),
    backgroundColor: "transparent",
  },
  categoryImage: {
    width: "100%",
    height: moderateScale(130),
    borderRadius: moderateScale(11),
  },
  categoryName: {
    fontSize: normalizeFont(12),
    fontWeight: "600",
    color: "#333",
    marginTop: moderateScale(8),
    paddingHorizontal: moderateScale(4),
  },
  heading: {
    fontSize: normalizeFont(15),
    marginLeft: moderateScale(18),
    fontWeight: "600",
    color: "#333",
  },
  Categoryheader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  seeAll: {
    color: "blue",
    flexDirection: "row",
    alignItems: "center",
    gap: "7",
    marginRight: moderateScale(20),
  },
  text: {
    color: "blue",
  },
  flatListContent: {
    paddingHorizontal: moderateScale(10),
  },
  loadingContainer: {
    height: scale(100),
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: moderateScale(10),
    fontSize: normalizeFont(16),
    color: "#666",
  },
  errorContainer: {
    height: scale(100),
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: moderateScale(20),
  },
  errorText: {
    fontSize: normalizeFont(12),
    color: "#FF3B30",
    marginBottom: moderateScale(10),
    textAlign: "center",
  },
  retryButton: {
    backgroundColor: "#007AFF",
    paddingHorizontal: moderateScale(20),
    paddingVertical: moderateScale(10),
    borderRadius: moderateScale(8),
  },
  retryButtonText: {
    color: "white",
    fontSize: normalizeFont(12),
    fontWeight: "600",
  },
  emptyContainer: {
    height: scale(100),
    justifyContent: "center",
    alignItems: "center",
  },
  emptyText: {
    fontSize: normalizeFont(12),
    color: "#666",
  },
});
