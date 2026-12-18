import * as WebBrowser from "expo-web-browser";
import { Alert, Linking } from "react-native";

const DELETE_ACCOUNT_URL = "https://www.viafarm.in/deleteAccount";

export const handleDeleteAccountPress = () => {
  Alert.alert(
    "Delete Account",
    "You will be taken to our website to complete your account deletion request. This will permanently remove your account and data.",
    [
      { text: "Cancel", style: "cancel" },
      {
        text: "Continue",
        style: "destructive",
        onPress: async () => {
          try {
            await WebBrowser.openBrowserAsync(DELETE_ACCOUNT_URL);
          } catch {
            try {
              await Linking.openURL(DELETE_ACCOUNT_URL);
            } catch {
              Alert.alert("Error", "Unable to open the account deletion page.");
            }
          }
        },
      },
    ],
  );
};
