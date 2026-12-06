import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, View, Text, TouchableOpacity, BackHandler, Platform } from "react-native";
import { StatusBar } from "expo-status-bar";
import { WebView } from "react-native-webview";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";

const NOVI_URL = "https://novi-social.vercel.app/";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

function getAppVersionSafe() {
  try {
    const ver = Constants?.expoConfig?.version || Constants?.manifest2?.extra?.expoClient?.version;
    if (ver) return String(ver);
  } catch (_) {}
  return "1.0.5";
}

export default function App() {
  const webViewRef = useRef(null);
  const [hasError, setHasError] = useState(false);
  const appVer = getAppVersionSafe();

  useEffect(() => {
    (async () => {
      if (Platform.OS === "android") {
        try {
          await Notifications.requestPermissionsAsync();
          await Notifications.setNotificationChannelAsync("novi-messages", {
            name: "メッセージ",
            importance: Notifications.AndroidImportance.HIGH,
            vibrationPattern: [0, 250, 150, 250],
            sound: "default",
          });
          await Notifications.setNotificationChannelAsync("novi-calls", {
            name: "通話",
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 400, 200, 400],
            sound: "default",
          });
        } catch (_) {}
      }
    })();
  }, []);

  useEffect(() => {
    const onBackPress = () => {
      if (hasError) {
        setHasError(false);
        webViewRef.current?.reload();
        return true;
      }
      if (webViewRef.current) {
        webViewRef.current.injectJavaScript(`
          (function() {
            try {
              if (typeof window.handleAppBackAction === "function") {
                window.handleAppBackAction();
              } else if (window.history && window.history.length > 1) {
                window.history.back();
              }
            } catch (_) {}
          })();
          true;
        `);
        return true;
      }
      return true;
    };

    const sub = BackHandler.addEventListener("hardwareBackPress", onBackPress);
    return () => sub.remove();
  }, [hasError]);

  const handleWebMessage = async (event) => {
    try {
      const data = JSON.parse(event?.nativeEvent?.data || "{}");
      if (data.type === "NOTIFY") {
        const isCall = data.channel === "call";
        await Notifications.scheduleNotificationAsync({
          content: {
            title: data.title || (isCall ? "通話着信" : "新着メッセージ"),
            body: data.body || "",
            sound: "default",
          },
          trigger: Platform.OS === "android"
            ? { channelId: isCall ? "novi-calls" : "novi-messages" }
            : null,
        });
      }
    } catch (_) {}
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      {hasError ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>読み込みエラーが発生しました</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => {
              setHasError(false);
              webViewRef.current?.reload();
            }}
          >
            <Text style={styles.retryText}>再読み込み</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <WebView
          ref={webViewRef}
          source={{ uri: `${NOVI_URL}?appVer=${encodeURIComponent(appVer)}` }}
          style={styles.webview}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          startInLoadingState={true}
          mediaPlaybackRequiresUserAction={false}
          allowsInlineMediaPlayback={true}
          onMessage={handleWebMessage}
          onError={() => setHasError(true)}
          onHttpError={() => setHasError(true)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#08090D" },
  webview: { flex: 1, backgroundColor: "#08090D" },
  errorBox: { flex: 1, backgroundColor: "#08090D", alignItems: "center", justifyContent: "center", padding: 24 },
  errorText: { color: "#FFFFFF", fontSize: 16, marginBottom: 16 },
  retryBtn: { backgroundColor: "#3B82F6", paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
  retryText: { color: "#FFFFFF", fontWeight: "bold" },
});
