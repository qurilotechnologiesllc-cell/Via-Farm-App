// app/context/AuthContext.tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import axios, { isAxiosError } from "axios";
import { createContext, useContext, useEffect, useState } from "react";
import { Platform } from "react-native";
import { registerForPushNotificationsAsync } from "@/utility/notifications";
import { handleAuthAxiosError } from "@/utility/authApiError";
import { normalizeApiLocation } from "@/utils/locationAddress";

const NO_BUYER_LOCATION = "No address found for this buyer.";

export const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

function AuthProviderComponent({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [address, setAddress] = useState(null); // keep single default address or null
  const [buyerLocation, setBuyerLocation] = useState(null);
  const [vendorAddress, setVendorAddress] = useState(null);

  const API_BASE = "https://api.viafarm.in/api/auth";
  const API_BUYER_BASE = "https://api.viafarm.in/api/buyer";
  const API_ROOT = "https://api.viafarm.in/api";

  // LOAD USER ON APP START
  useEffect(() => {
    const loadUser = async () => {
      try {
        const token = await AsyncStorage.getItem("userToken");
        const userData = await AsyncStorage.getItem("userData");

        if (token && userData) {
          try {
            setUser(JSON.parse(userData));
          } catch (e) {
            console.warn("Failed to parse userData from storage", e);
            // cleanup corrupted data
            await AsyncStorage.removeItem("userData");
            setUser(null);
          }

          // REGISTER PUSH TOKEN SAFELY (best-effort)
          try {
            const expoPushToken = await registerForPushNotificationsAsync();
            if (expoPushToken) {
              await AsyncStorage.setItem("expoPushToken", expoPushToken);
              // best-effort send to server; ignore failure
              try {
                await axios.post(
                  `${API_ROOT}/push-tokens`,
                  { token: expoPushToken, platform: Platform.OS },
                  { headers: { Authorization: `Bearer ${token}` } },
                );
              } catch (err) {
                console.warn(
                  "Failed to send push-token to server on load:",
                  err?.message || err,
                );
              }
            }
          } catch (err) {
            console.warn(
              "Push token register on load failed:",
              err?.message || err,
            );
          }
        }
      } catch (err) {
        console.warn("loadUser error:", err);
      } finally {
        setLoading(false);
      }
    };

    loadUser();
  }, []);

  // Read the persisted session so calls made immediately after login do not
  // depend on the previous render's user state.
  const getBuyerToken = async () => {
    const entries = await AsyncStorage.multiGet(["userToken", "userData"]);
    const token = entries[0][1];
    const userData = entries[1][1];
    if (!token || !userData) return null;
    try {
      const sessionUser = JSON.parse(userData);
      return String(sessionUser?.role || "").trim().toLowerCase() === "buyer"
        ? token
        : null;
    } catch {
      return null;
    }
  };

  // FETCH BUYER PROFILE (graceful - returns profile or null / structured error)
  const fetchBuyerProfile = async () => {
    try {
      const token = await getBuyerToken();
      if (!token) return null;

      const res = await axios.get(`${API_BUYER_BASE}/profile`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res?.data?.success || res?.data?.status === "success") {
        const profileData = res.data.user || res.data.data;
        setUser(profileData);
        await AsyncStorage.setItem("userData", JSON.stringify(profileData));
        return profileData;
      }

      // API replied but not success
      console.warn(
        "fetchBuyerProfile: API responded with non-success",
        res.data,
      );
      return res.data || null;
    } catch (err) {
      console.error(
        "fetchBuyerProfile error:",
        err?.response?.data || err.message || err,
      );
      // don't throw to avoid uncaught in callers — return a structured failure
      return {
        success: false,
        message:
          err?.response?.data?.message || err.message || "Profile fetch failed",
      };
    }
  };

  // SIGNUP
  const signup = async (mobileNumber) => {
    try {
      const res = await axios.post(`${API_BASE}/signup`, { mobileNumber });
      return res.data;
    } catch (err) {
      return handleAuthAxiosError(err, "Failed to send OTP");
    }
  };

  // VERIFY OTP
  const verifyOtp = async (mobileNumber, otp) => {
    try {
      const res = await axios.post(`${API_BASE}/verify-otp`, {
        mobileNumber,
        otp,
      });
      return res.data;
    } catch (err) {
      return handleAuthAxiosError(err, "Invalid OTP");
    }
  };

  // COMPLETE PROFILE
  const completeProfile = async (profileData) => {
    try {
      const { mobileNumber, name, role } = profileData;

      if (!name?.trim()) throw new Error("Name is required");
      if (!mobileNumber) throw new Error("Mobile number is required");

      const res = await axios.post(`${API_BASE}/complete-profile`, {
        mobileNumber: mobileNumber.toString().trim(),
        name: name.trim(),
        role: role || "buyer",
      });

      if (res?.data?.status === "success") {
        const { token, user: returnedUser } = res.data.data;
        if (token && returnedUser) {
          await AsyncStorage.setItem("userToken", token);
          await AsyncStorage.setItem("userData", JSON.stringify(returnedUser));
          setUser(returnedUser);

          // REGISTER PUSH TOKEN (best-effort)
          try {
            const expoPushToken = await registerForPushNotificationsAsync();
            if (expoPushToken) {
              await AsyncStorage.setItem("expoPushToken", expoPushToken);
              try {
                await axios.post(
                  `${API_ROOT}/push-tokens`,
                  { token: expoPushToken, platform: Platform.OS },
                  { headers: { Authorization: `Bearer ${token}` } },
                );
              } catch (err) {
                console.warn(
                  "Failed to send push-token to server after completeProfile:",
                  err?.message || err,
                );
              }
            }
          } catch (err) {
            console.warn(
              "registerForPushNotificationsAsync failed after completeProfile:",
              err?.message || err,
            );
          }
        }
      }

      return res.data;
    } catch (err) {
      return handleAuthAxiosError(err, "Failed to complete profile");
    }
  };

  // CREATE PROFILE
  const createProfile = async (profileData) => {
    try {
      const { mobileNumber, name, password, role } = profileData;

      const res = await axios.post(`${API_BASE}/complete-profile`, {
        mobileNumber,
        name,
        password,
        role,
      });

      if (res?.data?.status === "success") {
        const { token, user: returnedUser } = res.data.data;
        if (token && returnedUser) {
          await AsyncStorage.setItem("userToken", token);
          await AsyncStorage.setItem("userData", JSON.stringify(returnedUser));
          setUser(returnedUser);

          // REGISTER PUSH TOKEN (best-effort)
          try {
            const expoPushToken = await registerForPushNotificationsAsync();
            if (expoPushToken) {
              await AsyncStorage.setItem("expoPushToken", expoPushToken);
              try {
                await axios.post(
                  `${API_ROOT}/push-tokens`,
                  { token: expoPushToken, platform: Platform.OS },
                  { headers: { Authorization: `Bearer ${token}` } },
                );
              } catch (err) {
                console.warn(
                  "Failed to send push-token to server after createProfile:",
                  err?.message || err,
                );
              }
            }
          } catch (err) {
            console.warn(
              "registerForPushNotificationsAsync failed after createProfile:",
              err?.message || err,
            );
          }
        }
      }

      return res.data;
    } catch (err) {
      return handleAuthAxiosError(err, "Failed to create profile");
    }
  };

  // LOGIN
  const login = async (mobileNumber, password) => {
    try {
      const res = await axios.post(`${API_BASE}/login`, {
        mobileNumber,
        password,
      });

      if (res?.data?.status === "success") {
        const { token, user: returnedUser } = res.data.data;

        if (token && returnedUser) {
          await AsyncStorage.setItem("userToken", token);
          await AsyncStorage.setItem("userData", JSON.stringify(returnedUser));
          setUser(returnedUser);

          // REGISTER PUSH TOKEN (best-effort)
          // try {
          //   const expoPushToken = await registerForPushNotificationsAsync();
          //   if (expoPushToken) {
          //     await AsyncStorage.setItem("expoPushToken", expoPushToken);
          //     try {
          //       await axios.post(
          //         `${API_ROOT}/push-tokens`,
          //         { token: expoPushToken, platform: Platform.OS },
          //         { headers: { Authorization: `Bearer ${token}` } },
          //       );
          //     } catch (err) {
          //       console.warn(
          //         "Failed to send push-token to server after login:",
          //         err?.message || err,
          //       );
          //     }
          //   }
          // } catch (err) {
          //   console.warn(
          //     "registerForPushNotificationsAsync failed after login:",
          //     err?.message || err,
          //   );
          // }

          // If buyer, fetch profile & address safely (no uncaught rejections)
          if (String(returnedUser.role || "").trim().toLowerCase() === "buyer") {
            try {
              await fetchBuyerProfile();
            } catch (err) {
              console.warn("fetchBuyerProfile failed after login:", err);
            }
            try {
              await fetchBuyerAddress();
            } catch (err) {
              console.warn("fetchBuyerAddress failed after login:", err);
            }
            try {
              await fetchBuyerLocation();
            } catch (err) {
              console.warn("fetchBuyerLocation failed after login:", err);
            }
          }
        }
      }

      return res.data;
    } catch (err) {
      return handleAuthAxiosError(err, "Invalid credentials");
    }
  };

  // NEW PASSWORD
  const newPassword = async (mobileNumber, password, confirmPassword) => {
    console.log(mobileNumber, password, confirmPassword);

    try {
      const res = await axios.post(`${API_BASE}/set-password`, {
        mobileNumber,
        password,
        confirmPassword,
      });

      const token = res.data?.data?.token;
      const returnedUser = res.data?.data?.user;

      if (res?.data?.status === "success" && token && returnedUser) {
        await AsyncStorage.setItem("userToken", token);
        await AsyncStorage.setItem("userData", JSON.stringify(returnedUser));
        setUser(returnedUser);

        try {
          const expoPushToken = await registerForPushNotificationsAsync();
          if (expoPushToken) {
            await AsyncStorage.setItem("expoPushToken", expoPushToken);
            try {
              await axios.post(
                `${API_ROOT}/push-tokens`,
                { token: expoPushToken, platform: Platform.OS },
                { headers: { Authorization: `Bearer ${token}` } },
              );
            } catch (err) {
              console.warn(
                "Failed to send push-token to server after newPassword:",
                err?.message || err,
              );
            }
          }
        } catch (err) {
          console.warn(
            "registerForPushNotificationsAsync failed after newPassword:",
            err?.message || err,
          );
        }
      }

      return res.data;
    } catch (err) {
      return handleAuthAxiosError(err, "Failed to set password");
    }
  };

  // LOGOUT
  const logout = async () => {
    const token = await AsyncStorage.getItem("userToken");
    const expoPushToken = await AsyncStorage.getItem("expoPushToken");

    try {
      if (token) {
        const role = String(user?.role || "").toLowerCase();
        const logoutPath =
          role === "vendor" ? "/vendor/logout" : "/auth/logout";

        const res = await axios.post(
          `${API_ROOT}${logoutPath}`,
          expoPushToken ? { token: expoPushToken, expoPushToken } : {},
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );

        if (res?.data?.success === false || res?.data?.status === "error") {
          throw new Error(res?.data?.message || "Logout failed");
        }
      }

      await AsyncStorage.removeItem("userToken");
      await AsyncStorage.removeItem("userData");
      await AsyncStorage.removeItem("expoPushToken");

      setUser(null);
      setAddress(null);
      setBuyerLocation(null);
      setVendorAddress(null);
    } catch (err) {
      console.warn("logout error:", err);
      throw err;
    }
  };

  // FETCH ADDRESS (graceful)
  const fetchBuyerAddress = async () => {
    try {
      const token = await getBuyerToken();
      if (!token) return null;

      const res = await axios.get(`${API_BUYER_BASE}/addresses`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res?.data?.success || res?.data?.status === "success") {
        const all = res.data.addresses || [];
        const def = all.find((a) => a.isDefault) || all[0] || null;

        setAddress(def || null);
        await AsyncStorage.setItem("buyerAddress", JSON.stringify(def || null));

        return def;
      }

      console.warn("fetchBuyerAddress: API responded non-success", res.data);
      return res.data || null;
    } catch (err) {
      console.error(
        "fetchBuyerAddress error:",
        err?.response?.data || err.message || err,
      );
      // return a structured error instead of throwing to avoid uncaught promise
      return {
        success: false,
        message:
          err?.response?.data?.message || err.message || "Address fetch failed",
      };
    }
  };

  const fetchBuyerLocation = async () => {
    try {
      const token = await getBuyerToken();
      if (!token) return null;

      const res = await axios.get(`${API_BUYER_BASE}/location`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res?.data?.success || res?.data?.status === "success") {
        const nextBuyerLocation = normalizeApiLocation(res.data);
        setBuyerLocation(nextBuyerLocation);
        await AsyncStorage.setItem(
          "buyerLocation",
          JSON.stringify(nextBuyerLocation),
        );
        return nextBuyerLocation;
      }

      if (res.data?.message === NO_BUYER_LOCATION) return null;

      console.warn("fetchBuyerLocation: API responded non-success", res.data);
      return res.data || null;
    } catch (err) {
      if (err?.response?.data?.message === NO_BUYER_LOCATION) return null;

      console.error(
        "fetchBuyerLocation error:",
        err?.response?.data || err.message || err,
      );
      return {
        success: false,
        message:
          err?.response?.data?.message ||
          err.message ||
          "Buyer location fetch failed",
      };
    }
  };

  const updateBuyerLocationState = async (payload, fallback = {}) => {
    const nextBuyerLocation = normalizeApiLocation(payload, fallback);
    setBuyerLocation(nextBuyerLocation);
    await AsyncStorage.setItem(
      "buyerLocation",
      JSON.stringify(nextBuyerLocation),
    );
    return nextBuyerLocation;
  };

  const updateBuyerLocation = async (payload) => {
    const token = await getBuyerToken();
    if (!token) throw new Error("Please log in with a buyer account to update your location.");

    const config = {
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      timeout: 15000,
    };
    const save = () => axios.put(`${API_BUYER_BASE}/location`, payload, config);
    let response;
    try {
      response = await save();
    } catch (error) {
      if (!isAxiosError(error) || error.response?.status !== 404) throw error;

      // Preserve the home form's first-address setup for the profile form too.
      const storedUser = JSON.parse((await AsyncStorage.getItem("userData")) || "{}");
      const created = await axios.post(`${API_BUYER_BASE}/addresses`, {
        ...payload,
        name: "Home",
        mobileNumber: storedUser.mobileNumber || storedUser.phone || "",
        isDefault: true,
      }, config);
      if (created.data?.success === false || created.data?.status === "error") {
        throw new Error(created.data.message || "Failed to create your address.");
      }
      response = await save();
    }

    if (!response.data?.success && response.data?.status !== "success") {
      throw new Error(response.data?.message || "Failed to update location.");
    }
    const nextLocation = await updateBuyerLocationState(response.data, payload);
    await fetchBuyerAddress();
    return nextLocation;
  };

  const fetchVendorAddress = async () => {
    try {
      const token = await AsyncStorage.getItem("userToken");
      if (!token) {
        console.warn(
          "fetchVendorAddress: No token present. Skipping address fetch.",
        );
        return null;
      }

      const res = await axios.get(`${API_ROOT}/vendor/update-location`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res?.data?.success || res?.data?.status === "success") {
        const nextVendorAddress = normalizeApiLocation(res.data);
        setVendorAddress(nextVendorAddress);
        await AsyncStorage.setItem(
          "vendorAddress",
          JSON.stringify(nextVendorAddress),
        );
        return nextVendorAddress;
      }

      console.warn("fetchVendorAddress: API responded non-success", res.data);
      return res.data || null;
    } catch (err) {
      console.error(
        "fetchVendorAddress error:",
        err?.response?.data || err.message || err,
      );
      return {
        success: false,
        message:
          err?.response?.data?.message ||
          err.message ||
          "Vendor address fetch failed",
      };
    }
  };

  const updateVendorAddressState = async (payload) => {
    const nextVendorAddress = normalizeApiLocation(payload);
    setVendorAddress(nextVendorAddress);
    await AsyncStorage.setItem(
      "vendorAddress",
      JSON.stringify(nextVendorAddress),
    );
    return nextVendorAddress;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signup,
        verifyOtp,
        completeProfile,
        createProfile,
        login,
        logout,
        newPassword,
        fetchBuyerProfile,
        fetchBuyerAddress,
        fetchBuyerLocation,
        updateBuyerLocationState,
        updateBuyerLocation,
        fetchVendorAddress,
        updateVendorAddressState,
        address,
        buyerLocation,
        vendorAddress,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export default AuthProviderComponent;
