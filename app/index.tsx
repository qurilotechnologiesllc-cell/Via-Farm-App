import { router } from "expo-router";
import React, { useContext, useEffect } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { AuthContext } from "./context/AuthContext";
import { getAuthenticatedRoute } from "@/utility/authRouting";

export default function HomeScreen() {
  const auth = useContext(AuthContext);

  useEffect(() => {
    if (!auth || auth.loading) return;
    if (!auth.user) {
      router.replace("/(auth)/login");
    } else {
      router.replace(getAuthenticatedRoute(auth.user) as any);
    }
  }, [auth?.loading, auth?.user]);

  return (
    <View style={styles.loader}>
      <ActivityIndicator size="large" color="#4CAF50" />
    </View>
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
});
