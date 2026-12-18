import { useRefreshSection } from "@/hooks/use-screen-refresh";
import { moderateScale, scale } from "@/app/Responsive";
import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  useWindowDimensions,
  FlatList,
  Image,
  Linking,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";

const SCREEN_PADDING = 10;

const BASE_URL = "https://api.viafarm.in";
const ENDPOINT =
  "/api/admin/public/manage-app/banners/placement/HomePageSlider";

type Banner = { id: string; imageUrl: string; link: string | null };

async function fetchBanners(): Promise<Banner[]> {
  try {
    const token = await AsyncStorage.getItem("userToken");
    const res = await axios.get(`${BASE_URL}${ENDPOINT}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.data.success && Array.isArray(res.data.data)) {
      return res.data.data.map((item: Omit<Banner, "id"> & { _id: string }) => ({
        id: item._id,
        imageUrl: item.imageUrl,
        link: item.link || null,
      }));
    }
    console.warn("Invalid response format:", res.data);
  } catch (err) {
    console.log("Error fetching banners:", err instanceof Error ? err.message : err);
  }
  return [];
}

// Home slider artwork: 1200 × 500 px.
const HOME_ASPECT_RATIO = 1200 / 500;
const HOME_MAX_HEIGHT = 180;

const BannerCard = ({ home = false }: { home?: boolean }) => {
  const { width } = useWindowDimensions();
  const marginHorizontal = home ? moderateScale(16) : SCREEN_PADDING;
  const imageWidth = width - 2 * marginHorizontal;
  const frame = {
    width: imageWidth,
    height: home ? Math.min(imageWidth / HOME_ASPECT_RATIO, HOME_MAX_HEIGHT) : scale(155),
  };
  const [banners, setBanners] = useState<Banner[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const flatListRef = useRef<FlatList<Banner>>(null);

  const refreshBanners = async () => {
    setBanners(await fetchBanners());
    setLoading(false);
  };

  useRefreshSection(refreshBanners);

  useEffect(() => {
    let active = true;
    fetchBanners().then((items) => {
      if (active) {
        setBanners(items);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (banners.length > 1) {
      const interval = setInterval(() => {
        let nextIndex = currentIndex + 1;
        if (nextIndex >= banners.length) {
          nextIndex = 0;
        }

        flatListRef.current?.scrollToIndex({
          index: nextIndex,
          animated: true,
        });
        setCurrentIndex(nextIndex);
      }, 3000);

      return () => clearInterval(interval);
    }
  }, [banners, currentIndex]);

  const onMomentumScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.round(
      event.nativeEvent.contentOffset.x / width,
    );
    setCurrentIndex(index);
  };

  if (loading) {
    return (
      <View style={[styles.loaderContainer, home ? [frame, styles.homeLoader] : undefined]}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  if (banners.length === 0) {
    return (
      <View style={[styles.loaderContainer, home ? [frame, styles.homeLoader] : undefined]}>
        <Image
          source={require("../../assets/via-farm-img/banner.png")}
          style={{ width: "100%", height: "100%" }}
          resizeMode={home ? "cover" : "stretch"}
        />
      </View>
    );
  }

  return (
    <View style={styles.mainContainer}>
      <FlatList
        ref={flatListRef}
        data={banners}
        keyExtractor={(item) => item.id.toString()}
        horizontal
        showsHorizontalScrollIndicator={false}
        pagingEnabled
        key={frame.width}
        initialScrollIndex={Math.min(currentIndex, banners.length - 1)}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        decelerationRate="fast"
        onMomentumScrollEnd={onMomentumScrollEnd}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[styles.container, frame, { marginHorizontal }]}
            activeOpacity={0.9}
            onPress={() => {
              if (item.link)
                Linking.openURL(item.link).catch((err) =>
                  console.log("Link error:", err),
                );
            }}
          >
            <Image
              source={{ uri: item.imageUrl }}
              style={frame}
              resizeMode="cover"
            />
          </TouchableOpacity>
        )}
      />
    </View>
  );
};

export default BannerCard;

const styles = StyleSheet.create({
  mainContainer: {
    position: "relative",
    marginVertical: moderateScale(3),
    marginTop: moderateScale(10),
  },
  homeLoader: {
    borderRadius: moderateScale(15),
    overflow: "hidden",
  },
  loaderContainer: {
    alignSelf: "center",
    height: scale(180),
    justifyContent: "center",
    alignItems: "center",
  },
  container: {
    borderRadius: moderateScale(15),
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    marginBottom: moderateScale(12),
  },
});
