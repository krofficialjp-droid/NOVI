import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, View, Text, TouchableOpacity, BackHandler, Platform } from "react-native";
import { StatusBar } from "expo-status-bar";
import { WebView } from "react-native-webview";
import Constants from "expo-constants";

const NOVI_URL = "https://novi-social.vercel.app/";

function getNotificationsModule() {
  try {
    return require("expo-notifications");
  } catch (_) {
    return null;
  }
}

function getAppVersionSafe() {
  try {
    const ver = Constants?.expoConfig?.version || Constants?.manifest2?.extra?.expoClient?.version;
    if (ver) return String(ver);
  } catch (_) {}
  return "1.0.5";
}

async function ensureAndroidChannels(Notifications) {
  if (!Notifications || Platform.OS !== "android") return;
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

async function scheduleChannelNotification(Notifications, { title, body, channelId }) {
  if (!Notifications) return;
  const isCall = channelId === "novi-calls";
  const trigger = Platform.OS === "android"
    ? {
        channelId: isCall ? "novi-calls" : "novi-messages",
        seconds: 1,
        repeats: false,
      }
    : null;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: title || (isCall ? "通話着信" : "新着メッセージ"),
      body: body || "",
      sound: "default",
    },
    trigger,
  });
}

export default function App() {
  const webViewRef = useRef(null);
  const [hasError, setHasError] = useState(false);
  const appVer = getAppVersionSafe();

  useEffect(() => {
    const Notifications = getNotificationsModule();
    if (!Notifications) return;

    try {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: true,
        }),
      });
    } catch (_) {}

    ensureAndroidChannels(Notifications);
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
      const Notifications = getNotificationsModule();
      if (!Notifications) return;

      if (data.type === "REQUEST_NOTIF_PERMISSION" || data.type === "TEST_NOTIFY_CHANNELS") {
        await ensureAndroidChannels(Notifications);

        if (data.type === "TEST_NOTIFY_CHANNELS") {
          await scheduleChannelNotification(Notifications, {
            title: "NOVI メッセージ通知",
            body: "メッセージ通知テスト",
            channelId: "novi-messages",
          });
          await scheduleChannelNotification(Notifications, {
            title: "NOVI 通話通知",
            body: "通話通知テスト",
            channelId: "novi-calls",
          });
        }
      } else if (data.type === "NOTIFY") {
        await ensureAndroidChannels(Notifications);
        await scheduleChannelNotification(Notifications, {
          title: data.title,
          body: data.body,
          channelId: data.channel === "call" ? "novi-calls" : "novi-messages",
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
  container: {
    flex: 1,
    backgroundColor: "#08090D",
  },
  webview: {
    flex: 1,
    backgroundColor: "#08090D",
  },
  errorBox: {
    flex: 1,
    backgroundColor: "#08090D",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  errorText: {
    color: "#FFFFFF",
    fontSize: 16,
    marginBottom: 16,
  },
  retryBtn: {
    backgroundColor: "#3B82F6",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  retryText: {
    color: "#FFFFFF",
    fontWeight: "bold",
  },
});
