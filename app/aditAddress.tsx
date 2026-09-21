import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter, useNavigation } from 'expo-router';
import axios from "axios";
import React, { useEffect, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { moderateScale, normalizeFont } from "./Responsive";

const API_BASE = "https://vi-farm-backend.onrender.com";

const EditAddress = () => {
  const router = useRouter();
  const params = useLocalSearchParams();

  // Address passed from previous screen
  const { address } = route.params;

  const [formData, setFormData] = useState({
    pincode: "",
    houseNumber: "",
    locality: "",
    city: "",
    district: "",
  });

  const [isDefaultAddress, setIsDefaultAddress] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (address) {
      setFormData({
        pincode: address.pincode || "",
        houseNumber: address.houseNumber || "",
        locality: address.locality || "",
        city: address.city || "",
        district: address.district || "",
      });
      setIsDefaultAddress(address.isDefault || false);
    }
  }, [address]);

  const handleInputChange = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleSave = async () => {
    try {
      const requiredFields = [
        "pincode",
        "houseNumber",
        "locality",
        "city",
        "district",
      ];
      const missing = requiredFields.filter((f) => !formData[f]);
      if (missing.length > 0) {
        Alert.alert("Error", "Please fill all required fields");
        return;
      }

      setLoading(true);

      const token = await AsyncStorage.getItem("userToken");
      if (!token) {
        Alert.alert("Error", "User not logged in");
        return;
      }

      const payload = {
        pinCode: formData.pincode,
        houseNumber: formData.houseNumber,
        locality: formData.locality,
        city: formData.city,
        district: formData.district,
        isDefault: isDefaultAddress,
      };

      // 🔹 Dynamic endpoint using address.id
      const res = await axios.put(
        `${API_BASE}/api/buyer/addresses/${address.id}`,
        payload,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        },
      );

      if (res.data.success) {
        Alert.alert("Success", "Address updated successfully!");
        router.back();
      } else {
        Alert.alert("Error", res.data.message || "Something went wrong");
      }
    } catch (error) {
      console.error(
        "Edit Address Error:",
        error.response?.data || error.message,
      );
      Alert.alert(
        "Error",
        error.response?.data?.message || "Failed to update address",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => router.back();

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleCancel} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#000" />
        </TouchableOpacity>
        <Text allowFontScaling={false} style={styles.headerTitle}>
          Edit Address
        </Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
      >
        {/* Address Form */}
        <View style={styles.section}>
          <Text allowFontScaling={false} style={styles.sectionTitle}>
            Address Details
          </Text>

          <TextInput
            allowFontScaling={false}
            style={styles.textInput}
            placeholder="Pin Code"
            keyboardType="number-pad"
            value={formData.pincode}
            onChangeText={(value) => handleInputChange("pincode", value)}
            placeholderTextColor="#999"
            maxLength={6}
          />

          <TextInput
            allowFontScaling={false}
            style={styles.textInput}
            placeholder="House Number / Block / Street"
            value={formData.houseNumber}
            onChangeText={(value) => handleInputChange("houseNumber", value)}
            placeholderTextColor="#999"
          />

          <TextInput
            allowFontScaling={false}
            style={styles.textInput}
            placeholder="Locality / Town"
            value={formData.locality}
            onChangeText={(value) => handleInputChange("locality", value)}
            placeholderTextColor="#999"
          />

          <View style={styles.row}>
            <TextInput
              allowFontScaling={false}
              style={[styles.textInput, styles.halfInput]}
              placeholder="City"
              value={formData.city}
              onChangeText={(value) => handleInputChange("city", value)}
              placeholderTextColor="#999"
            />
            <TextInput
              allowFontScaling={false}
              style={[styles.textInput, styles.halfInput]}
              placeholder="District"
              value={formData.district}
              onChangeText={(value) => handleInputChange("district", value)}
              placeholderTextColor="#999"
            />
          </View>

          <View style={styles.switchContainer}>
            <Switch
              value={isDefaultAddress}
              onValueChange={setIsDefaultAddress}
              trackColor={{ false: "#f0f0f0", true: "#3b82f6" }}
              thumbColor="#fff"
            />
            <Text allowFontScaling={false} style={styles.switchLabel}>
              Make this my default address
            </Text>
          </View>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Footer */}
      <View style={styles.footer}>
        <TouchableOpacity style={styles.cancelButton} onPress={handleCancel}>
          <Text allowFontScaling={false} style={styles.cancelButtonText}>
            Cancel
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.saveButton}
          onPress={handleSave}
          disabled={loading}
        >
          <Text allowFontScaling={false} style={styles.saveButtonText}>
            {loading ? "Saving..." : "Update"}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

// 💅 Styles (same as AddNewAddress)
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: moderateScale(16),
    paddingVertical: moderateScale(12),
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  backButton: { padding: moderateScale(4) },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: normalizeFont(14),
    fontWeight: "600",
  },
  scrollView: { paddingHorizontal: moderateScale(16) },
  section: { marginTop: moderateScale(20) },
  sectionTitle: {
    fontSize: normalizeFont(13),
    fontWeight: "600",
    marginBottom: moderateScale(10),
  },
  textInput: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: moderateScale(8),
    padding: moderateScale(12),
    fontSize: normalizeFont(11),
    marginBottom: moderateScale(10),
  },
  row: { flexDirection: "row", justifyContent: "space-between" },
  halfInput: { flex: 1, marginRight: 8 },
  switchContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
  },
  switchLabel: { marginLeft: moderateScale(8), fontSize: normalizeFont(14) },
  footer: {
    flexDirection: "row",
    padding: moderateScale(16),
    borderTopWidth: 1,
    borderTopColor: "#eee",
    backgroundColor: "#fff",
  },
  cancelButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#ccc",
    padding: moderateScale(12),
    borderRadius: 8,
    alignItems: "center",
  },
  cancelButtonText: { color: "#555", fontWeight: "500" },
  saveButton: {
    flex: 1,
    backgroundColor: "rgba(76, 175, 80, 1)",
    marginLeft: moderateScale(10),
    padding: moderateScale(12),
    borderRadius: 8,
    alignItems: "center",
  },
  saveButtonText: { color: "#fff", fontWeight: "600" },
});

export default EditAddress;
